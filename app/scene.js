import * as THREE from 'three';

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
    uTime: { value: 0 }, uBurst: { value: 0 }, uPulse: { value: 1 },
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
        gl_FragColor = vec4(color, opacity);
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
  const noteCount = 148;
  const textGeometry = new THREE.InstancedBufferGeometry();
  textGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  textGeometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5,-0.5,0, 0.5,-0.5,0, 0.5,0.5,0, -0.5,0.5,0], 3));
  textGeometry.setAttribute('uv', new THREE.Float32BufferAttribute([0,0, 1,0, 1,1, 0,1], 2));
  const centers = new Float32Array(noteCount * 3), noteSeeds = new Float32Array(noteCount), noteSizes = new Float32Array(noteCount);
  for (let i = 0; i < noteCount; i++) {
    const ring = Math.floor(i / 37), j = i % 37;
    const t = (j + ring * 0.23) / 37 * Math.PI * 2;
    const scale = [1.035, 0.93, 0.81, 0.66][ring];
    const point = outlinePoint(t, scale, [0.08, 0.48, -0.42, 0.61][ring]);
    centers.set(point, i * 3);
    noteSeeds[i] = random();
    noteSizes[i] = (ring === 0 ? 0.22 : 0.18) * (0.8 + random() * 0.4);
  }
  textGeometry.setAttribute('aCenter', new THREE.InstancedBufferAttribute(centers, 3));
  textGeometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(noteSeeds, 1));
  textGeometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(noteSizes, 1));
  textGeometry.instanceCount = noteCount;
  const textUniforms = {
    uMap: { value: null }, uColor: { value: new THREE.Color(PALETTES.rose[1]) },
    uTime: { value: 0 }, uBurst: { value: 0 }, uPulse: { value: 1 }, uAspect: { value: 4.7 },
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
      varying vec2 vUv;
      varying float vOpacity;
      void main() {
        vec3 center = aCenter * uPulse;
        center += normalize(aCenter + vec3(0.001)) * uBurst * (1.5 + aSeed * 2.5);
        center.y += sin(uTime * 0.5 + aSeed * 50.0) * 0.018;
        vec4 mv = modelViewMatrix * vec4(center, 1.0);
        mv.xy += position.xy * vec2(aSize * uAspect, aSize) * 0.416;
        gl_Position = projectionMatrix * mv;
        vUv = uv;
        vOpacity = (0.42 + 0.34 * aSeed) * (1.0 - min(uBurst, 1.0) * 0.5);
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

  function setPalette(name) {
    paletteName = PALETTES[name] ? name : 'rose';
    const colors = PALETTES[paletteName];
    particleUniforms.uColorA.value.set(colors[0]);
    particleUniforms.uColorB.value.set(colors[1]);
    textUniforms.uColor.value.set(colors[1]);
    starMaterial.uniforms.uColor.value.set(colors[1]);
    contours.forEach(line => line.material.color.set(colors[2]));
  }
  setPalette(options.palette || 'rose');
  function resize() {
    const width = Math.max(1, container.clientWidth), height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = Math.max(6.7, 5.8 / camera.aspect);
    camera.updateProjectionMatrix();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container); resize();

  function pointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    dragging = true; previousX = event.clientX; previousY = event.clientY;
    canvas.setPointerCapture?.(event.pointerId); canvas.style.cursor = 'grabbing';
    lastInteraction = elapsed;
  }
  function pointerMove(event) {
    if (!dragging) return;
    targetRotationY += (event.clientX - previousX) * 0.006;
    targetRotationX = THREE.MathUtils.clamp(targetRotationX + (event.clientY - previousY) * 0.004, -0.9, 0.9);
    previousX = event.clientX; previousY = event.clientY; lastInteraction = elapsed;
  }
  function pointerUp() { dragging = false; canvas.style.cursor = 'grab'; }
  function burst() { burstStarted = elapsed; }
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('dblclick', burst);
  function render(now) {
    if (disposed) return;
    const delta = Math.min((now - lastFrame) / 1000, 0.06);
    lastFrame = now;
    if (!paused) elapsed += delta;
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
    contours.forEach((line, i) => { line.scale.setScalar(pulse + currentBurst * 0.3); line.material.opacity = 0.12 + Math.sin(elapsed * 0.4 + i) * 0.035; });
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(render);
  options.onReady?.();
  return {
    setMessage, setPalette,
    setPaused(value) { paused = Boolean(value); },
    setIntensity(value) { intensity = THREE.MathUtils.clamp(Number(value) || 0, 0, 1); },
    burst,
    capture() { renderer.render(scene, camera); return canvas.toDataURL('image/png'); },
    dispose() {
      disposed = true; renderer.setAnimationLoop(null); resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', pointerDown); canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp); canvas.removeEventListener('pointercancel', pointerUp); canvas.removeEventListener('dblclick', burst);
      scene.traverse(object => { object.geometry?.dispose(); if (object.material) { const materials = Array.isArray(object.material) ? object.material : [object.material]; materials.forEach(material => material.dispose()); } });
      textUniforms.uMap.value?.dispose(); renderer.dispose(); canvas.remove();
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
  function resize() { width = container.clientWidth || 1; height = container.clientHeight || 1; canvas.width = width * Math.min(devicePixelRatio || 1, 2); canvas.height = height * Math.min(devicePixelRatio || 1, 2); }
  const observer = new ResizeObserver(resize); observer.observe(container); resize();
  canvas.onpointerdown = event => { pointer = event.clientX; canvas.setPointerCapture(event.pointerId); };
  canvas.onpointermove = event => { if (pointer !== undefined) { yaw += (event.clientX - pointer) * 0.006; pointer = event.clientX; } };
  canvas.onpointerup = canvas.onpointercancel = () => { pointer = undefined; };
  function draw() {
    if (disposed) return;
    if (!paused) time += 1 / 60;
    const ratio = canvas.width / width; ctx.setTransform(ratio,0,0,ratio,0,0); ctx.clearRect(0,0,width,height);
    const colors = PALETTES[palette] || PALETTES.rose;
    const angle = yaw + Math.sin(time * 0.15) * 0.15, c = Math.cos(angle), s = Math.sin(angle);
    const scale = Math.min(width / 4.4, height / 4.4), pulse = 1 + Math.sin(time * 5.4) * 0.012 * intensity;
    const burst = Math.sin(Math.min(1, Math.max(0, (time - burstAt) / 3.6)) * Math.PI) ** 2;
    ctx.fillStyle = colors[0];
    for (const point of points) {
      const x = point.p[0] * c + point.p[2] * s, z = -point.p[0] * s + point.p[2] * c;
      const perspective = 6 / (6 - z), expand = pulse + burst;
      ctx.globalAlpha = point.a * (0.55 + z * 0.13);
      ctx.beginPath(); ctx.arc(width / 2 + x * scale * perspective * expand, height / 2 - point.p[1] * scale * perspective * expand, point.s * perspective, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = colors[1]; ctx.textAlign = 'center'; ctx.font = `${Math.max(7, scale * 0.06)}px Georgia`;
    for (let i = 0; i < 46; i++) { const p = outlinePoint(i / 46 * Math.PI * 2); ctx.globalAlpha = 0.55; ctx.fillText(message, width / 2 + p[0] * c * scale * (1+burst), height / 2 - p[1] * scale * (1+burst)); }
    ctx.globalAlpha = 1; frame = requestAnimationFrame(draw);
  }
  draw(); options.onReady?.();
  return { setMessage(value) { message = String(value || 'I love you').slice(0,48); }, setPalette(value) { palette = value; }, setPaused(value) { paused = !!value; }, setIntensity(value) { intensity = Number(value) || 0; }, burst() { burstAt = time; }, capture() { return canvas.toDataURL('image/png'); }, dispose() { disposed = true; cancelAnimationFrame(frame); observer.disconnect(); canvas.remove(); } };
}
