import * as THREE from 'three';
import { createLoveGraph } from './graph.js';

const PALETTES = {
  rose: ['#ed557c', '#ffd3bd', '#ff97b2'],
  gold: ['#e9a74d', '#fff0c8', '#ffd58c'],
  violet: ['#aa6df1', '#f2d4ff', '#d6acff'],
};

// The implicit heart is genuinely volumetric: rotating it reveals its rounded sides.
function implicitHeart(x, depth, up) {
  const q = x * x + 2.25 * depth * depth + up * up - 1;
  return q * q * q - x * x * up * up * up - 0.1125 * depth * depth * up * up * up;
}
function surfacePoint(x, y, z) {
  let low = 0, high = 2.1;
  for (let i = 0; i < 25; i++) {
    const radius = (low + high) / 2;
    if (implicitHeart(x * radius, z * radius, y * radius) > 0) high = radius;
    else low = radius;
  }
  const r = (low + high) / 2;
  return [x * r * 1.5, (y * r - 0.13) * 1.5, z * r * 1.5];
}
function outlinePoint(t, scale = 1, depth = 0) {
  return [
    1.5 * Math.pow(Math.sin(t), 3) * scale,
    (1.5 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 - 0.04) * scale,
    depth,
  ];
}
function seededRandom(seed = 3917) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export function createHeartScene(container, options = {}) {
  const reducedMotion = options.reducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  } catch (error) {
    return createCanvasFallback(container, options);
  }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', 'An interactive three-dimensional heart made of glowing particles and love notes. Drag to rotate.');
  canvas.setAttribute('role', 'img');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab;';
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  camera.position.set(0, 0, 7.2);
  const heart = new THREE.Group();
  scene.add(heart);
  const random = seededRandom();
  let paletteName = 'rose';
  let intensity = 0.48;
  let paused = reducedMotion;
  let disposed = false;
  let elapsed = 0;
  let lastFrame = performance.now();
  let burstStarted = -100;
  let currentBurst = 0;
  let targetRotationX = -0.035, targetRotationY = -0.16;
  let rotationX = targetRotationX, rotationY = targetRotationY;
  let dragging = false, previousX = 0, previousY = 0;
  let lastInteraction = -100;
  let exteriorDistance = 6.7, outsideDistance = 6.7, outsideHeight = 1;
  let interiorBlend = 0, interiorTarget = false, interiorTransition = null;
  let feelingIndex = 0, feelingResponse = 0;
  let exteriorZoom = 1, transitionTimer;
  const exteriorPointers = new Map();
  let pinchDistance = 0;
  let clickStartX = 0, clickStartY = 0, clickDistance = 0, clickStarted = 0, clickTimer;
  const chamber = new THREE.Group();
  chamber.visible = false;
  scene.add(chamber);
  const graph = createLoveGraph({canvas, container, layer: options.nodeLayer, notes: options.notes, onNodeSelect: options.onNodeSelect, reducedMotion});
  options.onGraphReady?.(graph.count);



  const pointCount = (window.innerWidth < 600 ? 15500 : 22500);
  const positions = new Float32Array(pointCount * 3);
  const scatter = new Float32Array(pointCount * 3);
  const seeds = new Float32Array(pointCount);
  const sizes = new Float32Array(pointCount);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < pointCount; i++) {
    const up = 1 - 2 * ((i + 0.5) / pointCount);
    const radius = Math.sqrt(1 - up * up);
    const theta = goldenAngle * i;
    const point = surfacePoint(radius * Math.cos(theta), up, radius * Math.sin(theta));
    // A fine skin around a quieter core leaves the volume luminous and translucent.
    const inside = random() < 0.22 ? 0.48 + 0.5 * Math.cbrt(random()) : 0.97 + random() * 0.035;
    positions[i * 3] = point[0] * inside;
    positions[i * 3 + 1] = point[1] * inside;
    positions[i * 3 + 2] = point[2] * inside;
    const r = 0.7 + random() * 2.8;
    scatter[i * 3] = (point[0] * 0.8 + (random() - 0.5) * 1.5) * r;
    scatter[i * 3 + 1] = (point[1] * 0.8 + (random() - 0.5) * 1.5) * r;
    scatter[i * 3 + 2] = (point[2] + (random() - 0.5) * 1.8) * r;
    seeds[i] = random();
    sizes[i] = random() < 0.028 ? 4.0 + random() * 2.0 : 1.25 + random() * 1.9;
  }
  const particlesGeometry = new THREE.BufferGeometry();
  particlesGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particlesGeometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  particlesGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  particlesGeometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  const particleUniforms = {
    uTime: { value: 0 }, uBurst: { value: 0 }, uPulse: { value: 1 }, uOpacity: { value: 1 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uColorA: { value: new THREE.Color(PALETTES.rose[0]) },
    uColorB: { value: new THREE.Color(PALETTES.rose[1]) },
  };
  const particleMaterial = new THREE.ShaderMaterial({
    uniforms: particleUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aScatter;
      attribute float aSeed;
      attribute float aSize;
      uniform float uTime;
      uniform float uBurst;
      uniform float uPulse;
      uniform float uPixelRatio;
      varying float vSeed;
      varying float vDepth;
      varying float vShimmer;
      void main() {
        vec3 p = position * uPulse;
        float phase = aSeed * 6.28318;
        p.x += sin(uTime * 0.65 + position.y * 3.0 + phase) * 0.009;
        p.y += cos(uTime * 0.55 + position.x * 4.0 + phase) * 0.009;
        p.z += sin(uTime * 0.5 + phase) * 0.013;
        p += aScatter * uBurst;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uPixelRatio * (8.8 / -mv.z), 1.2, 14.0);
        vSeed = aSeed;
        vDepth = clamp((mv.z + 9.0) * 0.23, 0.38, 1.0);
        vShimmer = 0.7 + 0.3 * sin(uTime * (0.7 + aSeed) + phase * 6.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uOpacity;
      varying float vSeed;
      varying float vDepth;
      varying float vShimmer;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float soft = exp(-d * d * 5.0);
        float core = pow(max(0.0, 1.0 - d), 3.0);
        vec3 color = mix(uColorA, uColorB, pow(vSeed, 2.0));
        float opacity = (soft * 0.68 + core * 0.66) * vShimmer * vDepth;
        gl_FragColor = vec4(color, opacity * uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
  const particles = new THREE.Points(particlesGeometry, particleMaterial);
  particles.frustumCulled = false;
  heart.add(particles);

  // Gossamer contour lines echo the original text-drawn heart without a solid mesh.
  const contours = [];
  for (let layer = 0; layer < 7; layer++) {
    const points = [];
    const fraction = layer / 6;
    const depth = (fraction - 0.5) * 1.0;
    const scale = 0.91 - Math.abs(fraction - 0.5) * 0.37;
    for (let j = 0; j <= 300; j++) points.push(new THREE.Vector3(...outlinePoint(j / 300 * Math.PI * 2, scale, depth)));
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color: PALETTES.rose[2], transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending });
    const line = new THREE.Line(geometry, material);
    contours.push(line); heart.add(line);
  }

  // All love notes share a single instanced draw call and a locally drawn texture.
  const noteCount = 60;
  const textGeometry = new THREE.InstancedBufferGeometry();
  textGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  textGeometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5,-0.5,0, 0.5,-0.5,0, 0.5,0.5,0, -0.5,0.5,0], 3));
  textGeometry.setAttribute('uv', new THREE.Float32BufferAttribute([0,0, 1,0, 1,1, 0,1], 2));
  const centers = new Float32Array(noteCount * 3), noteSeeds = new Float32Array(noteCount), noteSizes = new Float32Array(noteCount);
  for (let i = 0; i < noteCount; i++) {
    const ring = Math.floor(i / 20), j = i % 20;
    centers.set([j / 20 * Math.PI * 2 + ring * 0.13, ring, 0], i * 3);
    noteSeeds[i] = random();
    noteSizes[i] = (0.28 + random() * 0.045);
  }
  textGeometry.setAttribute('aCenter', new THREE.InstancedBufferAttribute(centers, 3));
  textGeometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(noteSeeds, 1));
  textGeometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(noteSizes, 1));
  textGeometry.instanceCount = noteCount;
  const textUniforms = {
    uMap: { value: null }, uColor: { value: new THREE.Color(PALETTES.rose[1]) },
    uTime: { value: 0 }, uBurst: { value: 0 }, uPulse: { value: 1 }, uAspect: { value: 4.7 }, uOpacity: { value: 1 },
  };
  const textMaterial = new THREE.ShaderMaterial({
    uniforms: textUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aCenter;
      attribute float aSeed;
      attribute float aSize;
      uniform float uTime;
      uniform float uBurst;
      uniform float uPulse;
      uniform float uAspect;
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vOpacity;
      void main() {
        float ring = aCenter.y;
        float t = aCenter.x + uTime * (0.075 + ring * 0.019) * (ring < 1.5 ? 1.0 : -1.0);
        float sinT = sin(t);
        float contourY = (13.0 * cos(t) - 5.0 * cos(2.0*t) - 2.0 * cos(3.0*t) - cos(4.0*t)) / 16.0;
        float orbitScale = 1.10 + ring * 0.11;
        vec3 center = vec3(1.5 * sinT * sinT * sinT * orbitScale,
          (1.5 * contourY - 0.04) * orbitScale,
          sin(t * 2.0 + ring * 2.1) * (0.34 + ring * 0.12));
        center *= uPulse;
        center += normalize(center + vec3(0.001)) * uBurst * (1.5 + aSeed * 2.5);
        center.y += sin(uTime * 0.5 + aSeed * 50.0) * 0.018;
        vec4 mv = modelViewMatrix * vec4(center, 1.0);
        mv.xy += position.xy * vec2(aSize * uAspect, aSize) * 0.416;
        gl_Position = projectionMatrix * mv;
        vUv = uv;
        vOpacity = (0.62 + 0.26 * aSeed) * (1.0 - min(uBurst, 1.0) * 0.5) * uOpacity;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying float vOpacity;
      void main() {
        float alpha = texture2D(uMap, vUv).a;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(uColor, alpha * vOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
  const notes = new THREE.Mesh(textGeometry, textMaterial);
  notes.frustumCulled = false;
  heart.add(notes);
  function setMessage(message) {
    const text = String(message || 'I love you').trim().slice(0, 48) || 'I love you';
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const fontSize = 52;
    ctx.font = `400 ${fontSize}px Georgia, 'Times New Roman', serif`;
    const width = Math.ceil(ctx.measureText(text).width + 28);
    c.width = Math.min(width, 1536); c.height = 88;
    ctx.font = `400 ${fontSize}px Georgia, 'Times New Roman', serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, c.width / 2, 46, c.width - 16);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    if (textUniforms.uMap.value) textUniforms.uMap.value.dispose();
    textUniforms.uMap.value = texture;
    // Keep long messages small enough that neighboring notes remain separate.
    textUniforms.uAspect.value = Math.min(c.width / c.height, 8);
  }
  setMessage(options.message || 'I love you');

  const starGeometry = new THREE.BufferGeometry();
  const starPositions = new Float32Array(260 * 3);
  const starSizes = new Float32Array(260);
  for (let i = 0; i < 260; i++) {
    starPositions[i * 3] = (random() - 0.5) * 15;
    starPositions[i * 3 + 1] = (random() - 0.5) * 10;
    starPositions[i * 3 + 2] = -1 - random() * 7;
    starSizes[i] = random();
  }
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeometry.setAttribute('aSeed', new THREE.BufferAttribute(starSizes, 1));
  const starMaterial = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(PALETTES.rose[1]) }, uPixelRatio: { value: renderer.getPixelRatio() } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vOpacity;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.1 + aSeed * 12.0) * 0.1;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (0.7 + aSeed * 1.8) * uPixelRatio;
        vOpacity = (0.12 + aSeed * 0.27) * (0.65 + 0.35 * sin(uTime * 0.5 + aSeed * 45.0));
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vOpacity;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        gl_FragColor = vec4(uColor, pow(1.0 - d, 2.0) * vOpacity);
      }
    `,
  });
  scene.add(new THREE.Points(starGeometry, starMaterial));

  // An actual room of light surrounds the camera once it passes through the heart.
  // This stays in world space while the exterior heart keeps its own rotation.
  const chamberCount = 4400;
  const chamberPositions = new Float32Array(chamberCount * 3);
  const chamberSeeds = new Float32Array(chamberCount);
  for (let i = 0; i < chamberCount; i++) {
    const azimuth = random() * Math.PI * 2;
    const up = random() * 2 - 1;
    const r = 3.0 + Math.pow(random(), 0.55) * 10;
    const horizontal = Math.sqrt(1 - up * up);
    chamberPositions.set([Math.cos(azimuth) * horizontal * r, up * r * 0.7, Math.sin(azimuth) * horizontal * r - 1], i * 3);
    chamberSeeds[i] = random();
  }
  const chamberGeometry = new THREE.BufferGeometry();
  chamberGeometry.setAttribute('position', new THREE.BufferAttribute(chamberPositions, 3));
  chamberGeometry.setAttribute('aSeed', new THREE.BufferAttribute(chamberSeeds, 1));
  const chamberUniforms = {
    uTime: { value: 0 }, uOpacity: { value: 0 }, uFeeling: { value: 0 },
    uColor: { value: new THREE.Color('#ffc3d2') }, uGold: { value: new THREE.Color('#ffe4ac') },
    uPixelRatio: { value: renderer.getPixelRatio() },
  };
  const chamberMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: chamberUniforms,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform float uFeeling;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vSeed;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.13 + aSeed * 50.0) * 0.12;
        p.y += sin(uTime * 0.19 + aSeed * 31.0) * 0.18;
        p += normalize(p) * uFeeling * sin(aSeed * 24.0) * 0.14;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((0.8 + aSeed * 2.0) * uPixelRatio * (5.5 / max(2.0, -mv.z)), 0.8, 4.5 * uPixelRatio);
        vAlpha = (0.27 + aSeed * 0.62) * (0.6 + 0.4 * sin(uTime * 0.7 + aSeed * 70.0));
        if (mv.z > -0.4) vAlpha = 0.0;
        vSeed = aSeed;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uGold;
      uniform float uOpacity;
      varying float vAlpha;
      varying float vSeed;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        vec3 color = mix(uColor, uGold, pow(vSeed, 2.0));
        gl_FragColor = vec4(color, pow(1.0-d, 1.8) * vAlpha * uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
  chamber.add(new THREE.Points(chamberGeometry, chamberMaterial));
  const chamberLines = [];
  for (let ring = 0; ring < 8; ring++) {
    const path = [];
    for (let j = 0; j <= 220; j++) {
      const t = j / 220 * Math.PI * 2;
      path.push(new THREE.Vector3(Math.cos(t) * (3.7 + ring * 0.22), Math.sin(t) * (2.3 + ring * 0.16), -3.8 + Math.sin(t * 2 + ring * 0.25) * 1.1 - ring * 0.1));
    }
    const material = new THREE.LineBasicMaterial({ color: ring % 3 ? '#e78ba9' : '#f8d5a0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(path), material);
    chamber.add(line); chamberLines.push(line);
  }
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const glowCtx = glowCanvas.getContext('2d');
  const gradient = glowCtx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'rgba(255,255,255,.30)'); gradient.addColorStop(0.28,'rgba(255,255,255,.13)'); gradient.addColorStop(1,'rgba(255,255,255,0)');
  glowCtx.fillStyle = gradient; glowCtx.fillRect(0,0,128,128);
  const glowTexture = new THREE.CanvasTexture(glowCanvas);
  const chamberGlows = [];
  [[-4.0,1.3,-5.7,9,'#d94d78'],[4,-1.6,-6,9,'#e6ab64'],[0,3.5,-8,11,'#e679a4']].forEach(([x,y,z,size,color]) => {
    const material = new THREE.SpriteMaterial({ map: glowTexture, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const glow = new THREE.Sprite(material); glow.position.set(x,y,z); glow.scale.set(size,size,1);
    chamber.add(glow); chamberGlows.push(glow);
  });
  const interiorWords = [];
  const wordTextures = [];
  const wordSpecs = [
    ['Arpine', -3.8, 1.6, -4.8, 0.42], ['սեր', 4.1, 1.7, -5.2, 0.38],
    ['քեզ հետ', -4.5,-1.5,-5.9,0.34], ['միշտ',4.0,-1.5,-5.1,0.38],
    ['I love you',-5.6,0.15,-7.0,0.34], ['Արփինե',5.6,0.25,-7.0,0.40],
    ['Arpine',-1.6,3.75,-7.8,0.32], ['I love you',2.6,4.1,-8.8,0.30],
    ['միասին',-2.6,-3.5,-7.6,0.30], ['հավերժ',2.3,-3.5,-7.6,0.32],
  ];
  wordSpecs.forEach(([word,x,y,z,size], index) => {
    const c = document.createElement('canvas'); c.width = 768; c.height = 160;
    const ctx = c.getContext('2d'); ctx.font = "italic 64px Georgia, 'Noto Serif Armenian', serif";
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(255,200,220,.65)'; ctx.shadowBlur = 12;
    ctx.fillText(word,384,80,730);
    const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace;
    wordTextures.push(texture);
    const material = new THREE.SpriteMaterial({ map: texture, color: index % 3 === 0 ? '#ffe3bd' : '#ffcedc', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const sprite = new THREE.Sprite(material); sprite.position.set(x,y,z); sprite.scale.set(size * 4.8,size,1);
    sprite.userData.home = new THREE.Vector3(x,y,z); sprite.userData.phase = index * 1.9;
    chamber.add(sprite); interiorWords.push(sprite);
  });
  function setInterior(inside) {
    interiorTarget = Boolean(inside);
    clearTimeout(transitionTimer);
    if (interiorTransition) interiorTransition.resolve();
    graph.setActive(interiorTarget);
    clearTimeout(clickTimer); exteriorPointers.clear(); pinchDistance=0;
    return new Promise(resolve => {
      if (Math.abs(interiorBlend - Number(interiorTarget)) < 0.001) { resolve(); return; }
      const duration = reducedMotion ? 420 : (interiorTarget ? 2400 : 1800);
      interiorTransition = { from: interiorBlend, to: Number(interiorTarget), start: performance.now(), duration, resolve };
      // Finite completion also on browsers that suspend WebGL animation frames.
      transitionTimer = setTimeout(() => {
        if (interiorTransition) { interiorBlend=interiorTransition.to;graph.update(performance.now(),interiorBlend,interiorBlend);const done=interiorTransition.resolve;interiorTransition=null;done(); }
      }, duration+150);
    });
  }
  function setFeeling(index) {
    feelingIndex = Number(index) || 0; feelingResponse = 1;
    if(interiorTarget && interiorBlend > 0.99) return graph.focusNode(feelingIndex);
    return Promise.resolve();
  }
  function zoomBy(factor) {
    if(interiorTarget) { graph.zoomBy(factor); return; }
    exteriorZoom=THREE.MathUtils.clamp(exteriorZoom/Math.max(.5,Math.min(2,Number(factor)||1)),.56,2.2);
    clearTimeout(clickTimer);clickDistance=100;
  }
  function exteriorWheel(event) { if(interiorTarget)return;event.preventDefault();zoomBy(Math.exp(-event.deltaY*.0015)); }

  function setPalette(name) {
    paletteName = PALETTES[name] ? name : 'rose';
    const colors = PALETTES[paletteName];
    particleUniforms.uColorA.value.set(colors[0]);
    particleUniforms.uColorB.value.set(colors[1]);
    textUniforms.uColor.value.set(colors[1]);
    starMaterial.uniforms.uColor.value.set(colors[1]);
    contours.forEach(line => line.material.color.set(colors[2]));
    chamberUniforms.uColor.value.set(colors[2]);
    chamberLines.forEach((line, i) => line.material.color.set(i % 3 ? colors[2] : '#f8d5a0'));
    chamberGlows.forEach((glow, i) => glow.material.color.set(i === 1 ? '#e6ab64' : colors[0]));
  }
  setPalette(options.palette || 'rose');
  function resize() {
    const width = Math.max(1, container.clientWidth), height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    if (interiorTarget || interiorBlend > 0 || interiorTransition) {
      // Keep the shell's pixel size continuous when its canvas expands to fullscreen.
      exteriorDistance = outsideDistance * height / Math.max(1, outsideHeight);
    } else {
      exteriorDistance = Math.max(6.7, 5.8 / camera.aspect);
      outsideDistance = exteriorDistance; outsideHeight = height;
    }
    if (!interiorTransition && interiorBlend === 0) camera.position.z = exteriorDistance;
    camera.updateProjectionMatrix();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container); resize();

  function pointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    try { canvas.setPointerCapture?.(event.pointerId); } catch {}
    if(!interiorTarget) {
      exteriorPointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(exteriorPointers.size>1){const ps=[...exteriorPointers.values()];pinchDistance=Math.hypot(ps[0].x-ps[1].x,ps[0].y-ps[1].y);clickDistance=100;clearTimeout(clickTimer);return;}
    }
    dragging = true; previousX = event.clientX; previousY = event.clientY;
    clickStartX = event.clientX; clickStartY = event.clientY; clickDistance = 0; clickStarted = performance.now();
    canvas.setPointerCapture?.(event.pointerId); canvas.style.cursor = 'grabbing';
    lastInteraction = elapsed;
  }
  function pointerMove(event) {
    if(!interiorTarget && exteriorPointers.has(event.pointerId)) {
      exteriorPointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(exteriorPointers.size>1){const ps=[...exteriorPointers.values()],distance=Math.hypot(ps[0].x-ps[1].x,ps[0].y-ps[1].y);if(pinchDistance)zoomBy(distance/pinchDistance);pinchDistance=distance;clickDistance=100;return;}
    }
    if (!dragging) return;
    clickDistance = Math.max(clickDistance, Math.hypot(event.clientX - clickStartX, event.clientY - clickStartY));
    if (interiorBlend < 0.05) targetRotationY += (event.clientX - previousX) * 0.006;
    if (interiorBlend < 0.05) targetRotationX = THREE.MathUtils.clamp(targetRotationX + (event.clientY - previousY) * 0.004, -0.9, 0.9);
    previousX = event.clientX; previousY = event.clientY; lastInteraction = elapsed;
  }
  function pointerUp(event) {
    exteriorPointers.delete(event?.pointerId); if(exteriorPointers.size)clickDistance=100;else pinchDistance=0;
    const wasDragging = dragging;
    dragging = false; canvas.style.cursor = interiorTarget ? 'default' : 'grab';
    if (!wasDragging || !event || (event.type === 'pointercancel' || event.type === 'lostpointercapture') || clickDistance > 6 || performance.now() - clickStarted > 700 || interiorTarget || interiorTransition) return;
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width * 2 - 1;
    const y = (event.clientY - bounds.top) / bounds.height * 2 - 1;
    if (x*x / 0.34 + y*y / 0.55 > 1 || !options.onEnterRequest) return;
    clearTimeout(clickTimer);
    if (event.detail > 1) return;
    clickTimer = setTimeout(() => { if (!interiorTarget) options.onEnterRequest(); }, 240);
  }
  function burst() { burstStarted = elapsed; }
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('lostpointercapture', pointerUp);
  function doubleClick() { clearTimeout(clickTimer); if (!interiorTarget) burst(); }
  canvas.addEventListener('dblclick', doubleClick);
  canvas.addEventListener('wheel', exteriorWheel, {passive:false});
  function render(now) {
    if (disposed) return;
    const delta = Math.min((now - lastFrame) / 1000, 0.06);
    lastFrame = now;
    if (!paused) elapsed += delta;
    if (interiorTransition) {
      const t = THREE.MathUtils.clamp((now - interiorTransition.start) / interiorTransition.duration, 0, 1);
      const eased = t * t * (3 - 2 * t);
      interiorBlend = THREE.MathUtils.lerp(interiorTransition.from, interiorTransition.to, eased);
      if (t === 1) { clearTimeout(transitionTimer);const done = interiorTransition.resolve; interiorTransition = null; done(); }
    }
    const cameraBlend = reducedMotion ? (interiorBlend > 0.5 ? 1 : 0) : interiorBlend;
    feelingResponse = Math.max(0, feelingResponse - delta * 0.32);
    const graphCamera=graph.getCamera();
    camera.position.z = THREE.MathUtils.lerp(exteriorDistance*exteriorZoom, graphCamera.z, cameraBlend);
    camera.position.x = interiorBlend * graphCamera.x;
    camera.position.y = interiorBlend * graphCamera.y;
    camera.fov = THREE.MathUtils.lerp(36, 64, interiorBlend);
    camera.updateProjectionMatrix();
    const exteriorOpacity = 1 - THREE.MathUtils.smoothstep(interiorBlend, 0.25, 0.88);
    const interiorOpacity = THREE.MathUtils.smoothstep(interiorBlend, 0.32, 0.95);
    heart.visible = exteriorOpacity > 0.001;
    particleUniforms.uOpacity.value = exteriorOpacity;
    textUniforms.uOpacity.value = exteriorOpacity;
    chamber.visible = interiorOpacity > 0.001;
    chamberUniforms.uTime.value = elapsed;
    chamberUniforms.uOpacity.value = interiorOpacity;
    chamberUniforms.uFeeling.value = feelingResponse;
    chamber.rotation.z = reducedMotion ? 0 : Math.sin(elapsed * 0.05) * 0.012;
    chamberLines.forEach((line, i) => {
      line.material.opacity = interiorOpacity * (0.07 + 0.045 * Math.sin(elapsed * 0.18 + i * 0.3));
      line.rotation.z = (reducedMotion ? 0 : elapsed * 0.003 * (i % 2 ? 1 : -1));
    });
    chamberGlows.forEach((glow, i) => { glow.material.opacity = interiorOpacity * (0.42 + Math.sin(elapsed * 0.2 + i) * 0.08); });
    interiorWords.forEach((sprite, i) => {
      const home = sprite.userData.home;
      sprite.position.y = home.y + (reducedMotion ? 0 : Math.sin(elapsed * 0.2 + sprite.userData.phase) * 0.08);
      sprite.position.x = home.x * Math.min(1.12, camera.aspect / 1.6) + (reducedMotion ? 0 : Math.cos(elapsed * 0.14 + sprite.userData.phase) * 0.06);
      sprite.material.opacity = interiorOpacity * 0.16 * (camera.aspect < 0.9 && i < 6 ? 0.15 : 1) * (0.36 + 0.15 * Math.sin(elapsed * 0.17 + sprite.userData.phase));
    });
    // Two soft beats per cycle, followed by a quiet breath.
    const cycle = (elapsed * (0.62 + intensity * 0.45)) % 1;
    const beat = Math.exp(-Math.pow((cycle - 0.15) / 0.055, 2)) * 0.6 + Math.exp(-Math.pow((cycle - 0.30) / 0.07, 2)) * 0.35;
    const pulse = 1 + beat * (0.012 + intensity * 0.036);
    const burstProgress = THREE.MathUtils.clamp((elapsed - burstStarted) / 3.6, 0, 1);
    currentBurst = Math.pow(Math.sin(burstProgress * Math.PI), 2) * 0.7;
    particleUniforms.uTime.value = elapsed;
    particleUniforms.uPulse.value = pulse;
    particleUniforms.uBurst.value = currentBurst;
    textUniforms.uTime.value = elapsed;
    textUniforms.uPulse.value = pulse;
    textUniforms.uBurst.value = currentBurst;
    starMaterial.uniforms.uTime.value = elapsed;
    const orbit = !dragging && elapsed - lastInteraction > 6 && !reducedMotion ? Math.sin(elapsed * 0.15) * 0.16 : 0;
    rotationX += (targetRotationX - rotationX) * Math.min(1, delta * 8);
    rotationY += (targetRotationY + orbit - rotationY) * Math.min(1, delta * 8);
    heart.rotation.set(rotationX, rotationY, Math.sin(elapsed * 0.21) * (reducedMotion ? 0 : 0.012));
    heart.position.y = Math.sin(elapsed * 0.48) * (reducedMotion ? 0 : 0.025);
    contours.forEach((line, i) => { line.scale.setScalar(pulse + currentBurst * 0.3); line.material.opacity = exteriorOpacity * (0.12 + Math.sin(elapsed * 0.4 + i) * 0.035); });
    graph.update(now, interiorOpacity, interiorBlend);
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(render);
  options.onReady?.();
  return {
    setMessage, setPalette, setInterior, setFeeling, zoomBy, focusNode: graph.focusNode, resetGraph() { if(interiorTarget)return graph.resetGraph();exteriorZoom=1;targetRotationX=-0.035;targetRotationY=-0.16;return Promise.resolve(); },
    setPaused(value) { paused = Boolean(value); },
    setIntensity(value) { intensity = THREE.MathUtils.clamp(Number(value) || 0, 0, 1); },
    burst,
    capture() { renderer.render(scene, camera); return canvas.toDataURL('image/png'); },
    dispose() {
      disposed = true; clearTimeout(clickTimer);clearTimeout(transitionTimer);graph.dispose(); interiorTransition?.resolve(); renderer.setAnimationLoop(null); resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', pointerDown); canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp); canvas.removeEventListener('pointercancel', pointerUp);canvas.removeEventListener('lostpointercapture', pointerUp); canvas.removeEventListener('dblclick', doubleClick);canvas.removeEventListener('wheel', exteriorWheel);
      scene.traverse(object => { object.geometry?.dispose(); if (object.material) { const materials = Array.isArray(object.material) ? object.material : [object.material]; materials.forEach(material => material.dispose()); } });
      textUniforms.uMap.value?.dispose(); glowTexture.dispose(); wordTextures.forEach(texture => texture.dispose()); renderer.dispose(); canvas.remove();
    },
  };
}

// A perspective-projected canvas renderer keeps the gift usable on older graphics drivers.
function createCanvasFallback(container, options) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
  canvas.setAttribute('aria-label', 'A rotating three-dimensional heart made of love notes');
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const random = seededRandom();
  const points = Array.from({ length: 4200 }, (_, i) => {
    const up = 1 - 2 * ((i + 0.5) / 4200), r = Math.sqrt(1 - up * up), t = i * 2.399963;
    return { p: surfacePoint(r * Math.cos(t), up, r * Math.sin(t)), a: 0.2 + random() * 0.7, s: 0.4 + random() * 1.2 };
  });
  let time = 0, paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches, palette = options.palette || 'rose';
  let message = options.message || 'I love you', intensity = 0.5, frame, disposed = false, yaw = -0.15, pointer;
  let width = 1, height = 1, burstAt = -100;
  let inside = 0, interiorTransition = null, feeling = 0, transitionTimer;
  let fallbackZoom=1, fallbackPinch=0;
  const fallbackPointers=new Map();
  const graph=createLoveGraph({canvas,container,layer:options.nodeLayer,notes:options.notes,onNodeSelect:options.onNodeSelect,reducedMotion:window.matchMedia('(prefers-reduced-motion: reduce)').matches});
  options.onGraphReady?.(graph.count);
  function zoomBy(factor){if(inside>.5)graph.zoomBy(factor);else{fallbackZoom=Math.max(.5,Math.min(2.3,fallbackZoom*(Number(factor)||1)));pointerTravel=100;}}
  canvas.addEventListener('wheel',event=>{if(inside>.1)return;event.preventDefault();zoomBy(Math.exp(-event.deltaY*.0015));},{passive:false});

  let pointerStart = 0, pointerStartY = 0, pointerTravel = 0;
  const fallbackStars = Array.from({length: 540}, () => ({ x: random()*2-1, y: random()*2-1, z: 0.3+random()*3, a: random(), s: 0.4+random()*1.2 }));
  function setInterior(value) {
    clearTimeout(transitionTimer);interiorTransition?.resolve();graph.setActive(Boolean(value));
    return new Promise(resolve => { const duration=window.matchMedia('(prefers-reduced-motion: reduce)').matches?400:(value?2400:1800);interiorTransition = {from:inside,to:Number(Boolean(value)),start:performance.now(),duration,resolve};transitionTimer=setTimeout(()=>{if(interiorTransition){inside=interiorTransition.to;const done=interiorTransition.resolve;interiorTransition=null;done();}},duration+150); });
  }
  function resize() { width = container.clientWidth || 1; height = container.clientHeight || 1; canvas.width = width * Math.min(devicePixelRatio || 1, 2); canvas.height = height * Math.min(devicePixelRatio || 1, 2); }
  const observer = new ResizeObserver(resize); observer.observe(container); resize();
  canvas.onpointerdown = event => { try{canvas.setPointerCapture(event.pointerId);}catch{}fallbackPointers.set(event.pointerId,{x:event.clientX,y:event.clientY});if(fallbackPointers.size>1){const p=[...fallbackPointers.values()];fallbackPinch=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);pointerTravel=100;return;}pointer = event.clientX; pointerStart = pointer; pointerStartY = event.clientY; pointerTravel = 0; canvas.setPointerCapture(event.pointerId); };
  canvas.onpointermove = event => {if(inside<.05 && fallbackPointers.has(event.pointerId)){fallbackPointers.set(event.pointerId,{x:event.clientX,y:event.clientY});if(fallbackPointers.size>1){const p=[...fallbackPointers.values()],d=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);if(fallbackPinch)zoomBy(d/fallbackPinch);fallbackPinch=d;pointerTravel=100;return;}} if (pointer !== undefined) { pointerTravel=Math.max(pointerTravel,Math.hypot(event.clientX-pointerStart,event.clientY-pointerStartY)); if(inside<0.05) yaw += (event.clientX - pointer) * 0.006; pointer = event.clientX; } };
  canvas.onpointerup = event => {
    fallbackPointers.delete(event.pointerId);if(fallbackPointers.size)pointerTravel=100;else fallbackPinch=0;pointer = undefined;
    const b=canvas.getBoundingClientRect(),x=(event.clientX-b.left)/b.width*2-1,y=(event.clientY-b.top)/b.height*2-1;
    if(inside<0.01 && pointerTravel<6 && x*x/0.34+y*y/0.55<1) options.onEnterRequest?.();
  };
  canvas.onpointercancel = canvas.onlostpointercapture = event => { fallbackPointers.delete(event.pointerId);pointer = undefined;pointerTravel=100; };
  function draw() {
    if (disposed) return;
    if (!paused) time += 1 / 60;
    const ratio = canvas.width / width; ctx.setTransform(ratio,0,0,ratio,0,0); ctx.clearRect(0,0,width,height);
    const colors = PALETTES[palette] || PALETTES.rose;
    if(interiorTransition) {
      const t=Math.min(1,(performance.now()-interiorTransition.start)/interiorTransition.duration),e=t*t*(3-2*t);
      inside=interiorTransition.from+(interiorTransition.to-interiorTransition.from)*e;
      if(t===1) {const resolve=interiorTransition.resolve;interiorTransition=null;resolve();}
    }
    const fade=1-Math.min(1,inside*1.35);
    if(inside>0.05) {
      const glow=ctx.createRadialGradient(width*.25,height*.35,0,width*.5,height*.5,width*.7);
      glow.addColorStop(0,'rgba(170,45,85,'+(inside*.16)+')');glow.addColorStop(1,'rgba(100,20,45,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
      for(const star of fallbackStars) {
        const z=0.4+((star.z+time*.025)%3),expand=1+inside*.7;
        const x=width/2+star.x*width/z*expand,y=height/2+star.y*height/z*expand;
        ctx.fillStyle=star.a>.65?colors[1]:colors[2];ctx.globalAlpha=inside*(.22+star.a*.45);
        ctx.beginPath();ctx.arc(x,y,star.s,0,Math.PI*2);ctx.fill();
      }
      ctx.strokeStyle=colors[2];ctx.lineWidth=.6;ctx.globalAlpha=inside*.15;
      for(let i=0;i<5;i++) {ctx.beginPath();ctx.ellipse(width*.5,height*.5,width*(.39+i*.025),height*(.34+i*.03),Math.sin(time*.05+i)*.05,0,Math.PI*2);ctx.stroke();}
      ctx.fillStyle=colors[1];ctx.textAlign='center';ctx.font='italic '+Math.max(14,Math.min(width*.023,24))+'px Georgia';
      const words=['Arpine','սեր','քեզ հետ','միշտ','I love you','Արփինե'];
      words.forEach((word,i)=>{ctx.globalAlpha=inside*.4;ctx.fillText(word,width*(i%2?.84:.16),height*(.25+Math.floor(i/2)*.25)+Math.sin(time*.2+i)*7);});
    }
    const angle = yaw + Math.sin(time * 0.15) * 0.15, c = Math.cos(angle), s = Math.sin(angle);
    const scale = Math.min(width / 4.4, height / 4.4)*fallbackZoom, pulse = 1 + Math.sin(time * 5.4) * 0.012 * intensity;
    const burst = Math.sin(Math.min(1, Math.max(0, (time - burstAt) / 3.6)) * Math.PI) ** 2;
    ctx.fillStyle = colors[0];
    for (const point of points) {
      const x = point.p[0] * c + point.p[2] * s, z = -point.p[0] * s + point.p[2] * c;
      const perspective = 6 / (6 - z), expand = pulse + burst;
      ctx.globalAlpha = point.a * (0.55 + z * 0.13) * fade;
      ctx.beginPath(); ctx.arc(width / 2 + x * scale * perspective * expand, height / 2 - point.p[1] * scale * perspective * expand, point.s * perspective, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = colors[1]; ctx.textAlign = 'center'; ctx.font = `${Math.max(7, scale * 0.06)}px Georgia`;
    for (let i = 0; i < 46; i++) { const p = outlinePoint(i / 46 * Math.PI * 2 + time*.08,1.12); ctx.globalAlpha = 0.72 * fade; ctx.fillText(message, width / 2 + p[0] * c * scale * (1+burst), height / 2 - p[1] * scale * (1+burst)); }
    graph.update(performance.now(),Math.max(0,Math.min(1,(inside-.3)/.7)),inside);
    ctx.globalAlpha = 1; frame = requestAnimationFrame(draw);
  }
  draw(); options.onReady?.();
  return { setInterior, zoomBy,focusNode:graph.focusNode,resetGraph(){if(inside>.1)return graph.resetGraph();fallbackZoom=1;yaw=-.15;return Promise.resolve();}, setFeeling(index) { feeling = Number(index)||0;return inside>.99?graph.focusNode(feeling):Promise.resolve(); }, setMessage(value) { message = String(value || 'I love you').slice(0,48); }, setPalette(value) { palette = value; }, setPaused(value) { paused = !!value; }, setIntensity(value) { intensity = Number(value) || 0; }, burst() { burstAt = time; }, capture() { return canvas.toDataURL('image/png'); }, dispose() { disposed = true;clearTimeout(transitionTimer);graph.dispose(); interiorTransition?.resolve(); cancelAnimationFrame(frame); observer.disconnect(); canvas.remove(); } };
}
