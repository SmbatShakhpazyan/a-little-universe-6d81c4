// Projected world-space graph shared by WebGL and the older-device canvas renderer.
// All 50 notes keep a real XYZ position; moving the camera changes their depth and scale.
export function createLoveGraph({ canvas, container, layer, notes = [], onNodeSelect, reducedMotion = false }) {
  const ownLayer = !layer;
  layer ||= document.createElement('div');
  if (ownLayer) container.appendChild(layer);
  Object.assign(layer.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden', touchAction: 'none' });
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  Object.assign(svg.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none' });
  svg.setAttribute('aria-hidden', 'true'); layer.appendChild(svg);
  const points = [], buttons = [], edges = [], connections = new Set(), visited = new Set();
  const counts = [26, 16, 8], scales = [1, 0.66, 0.32];
  // Arc-length spacing avoids crowding at the heart's cusp and pointed tip.
  const curve = t => ({x:3.7*Math.sin(t)**3,y:(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))/16*3.7});
  const samples=[{t:0,length:0,...curve(0)}];
  for(let j=1;j<=1600;j++){const t=j/1600*Math.PI*2,p=curve(t),last=samples[j-1];samples.push({t,...p,length:last.length+Math.hypot(p.x-last.x,p.y-last.y)});}
  const perimeter=samples[samples.length-1].length;
  function arcPoint(fraction){const distance=((fraction%1)+1)%1*perimeter;let low=0,high=samples.length-1;while(high-low>1){const mid=(low+high)>>1;if(samples[mid].length<distance)low=mid;else high=mid;}const a=samples[low],b=samples[high],mix=(distance-a.length)/(b.length-a.length||1);return a.t+(b.t-a.t)*mix;}
  counts.forEach((count, ring) => {
    for (let j = 0; j < count; j++) {
      const t = arcPoint((j + ring * 0.31) / count);
      const scale = scales[ring],p=curve(t);
      points.push({x:p.x*scale,y:p.y*scale+0.42,z:-9+Math.sin(t*2+ring)*0.46+ring*0.16});
    }
  });
  const connect = (a,b) => {
    if(a===b) return; const key=[Math.min(a,b),Math.max(a,b)].join('-'); if(connections.has(key))return; connections.add(key);
    const line=document.createElementNS(ns,'line'); line.setAttribute('stroke','#eda5bc');line.setAttribute('stroke-width','0.8');line.setAttribute('stroke-linecap','round'); svg.appendChild(line); edges.push({a,b,line});
  };
  points.forEach((p,i)=>{
    const near=points.map((q,j)=>({j,d:(p.x-q.x)**2+(p.y-q.y)**2+(p.z-q.z)**2})).filter(q=>q.j!==i).sort((a,b)=>a.d-b.d);
    near.slice(0,3).forEach(q=>connect(i,q.j));
    if(i>0)connect(i-1,i); // A spanning path guarantees every note is reachable.
  });
  let selected=-1, active=false, alpha=0, width=1,height=1, aspect=1, fly=null, timer, disposed=false;
  let camera={x:0,y:0,z:0.18}, target={...camera}, projection=[], graphFrame, lastProjection=-100;
  const pointerMap=new Map();let gesture=null, gestureMoved=false;
  const safeNotes=points.map((_,i)=>notes[i]||{title:`Քեզ համար ${i+1}`,quote:'Արփինե, ես քեզ սիրում եմ։',footnote:''});
  safeNotes.forEach((note,i)=>{
    const button=document.createElement('button');button.type='button';button.className='graph-node';button.dataset.index=String(i);
    button.setAttribute('aria-label',`${i+1}. ${note.title}`);button.setAttribute('aria-expanded','false');
    const hub=document.createElement('span');hub.className='node-hub';hub.setAttribute('aria-hidden','true');
    Object.assign(hub.style,{position:'absolute',width:'5px',height:'5px',borderRadius:'50%',background:'#ffe7eb',boxShadow:'0 0 9px #ff8eae',left:'50%',top:'0',transform:'translate(-50%,-50%)'});
    button.appendChild(hub);
    [['node-number',String(i+1).padStart(2,'0')],['node-title',note.title],['node-preview',note.preview||''],['node-quote',note.quote],['node-footnote',note.footnote||'']].forEach(([className,text])=>{const e=document.createElement('span');e.className=className;e.textContent=text;button.appendChild(e);});
    Object.assign(button.style,{position:'absolute',left:'0',top:'0',pointerEvents:'auto',transformOrigin:'50% 0',willChange:'transform',touchAction:'none'});
    button.addEventListener('click',event=>{event.stopPropagation();if((event.detail===0||!gestureMoved)&&active)focusNode(i);});
    button.addEventListener('pointerdown',event=>pointerDown(event,true));
    button.addEventListener('pointermove',pointerMove);button.addEventListener('pointerup',pointerUp);button.addEventListener('pointercancel',pointerUp);
    layer.appendChild(button);buttons.push(button);
  });
  function size(){const b=canvas.getBoundingClientRect();width=Math.max(1,b.width);height=Math.max(1,b.height);aspect=width/height;svg.setAttribute('viewBox',`0 0 ${width} ${height}`);}
  function overview(){size();return{x:0,y:0,z:Math.max(0.18,-9+Math.max(11.0,7.3/aspect))};}
  camera=overview();target={...camera};
  function finishFly(){clearTimeout(timer);if(fly){const done=fly.resolve;fly=null;done();}}
  function moveCamera(to,duration=1000){finishFly();target={...to};return new Promise(resolve=>{fly={from:{...camera},to:{...to},start:performance.now(),duration:reducedMotion?180:duration,resolve};timer=setTimeout(()=>{if(fly){camera={...fly.to};finishFly();}},(reducedMotion?180:duration)+120);});}
  function selection(index,notify=true){selected=index;buttons.forEach((button,i)=>{button.classList.toggle('selected',i===index);button.classList.toggle('visited',visited.has(i));button.setAttribute('aria-expanded',String(i===index));});if(notify)onNodeSelect?.(index>=0?index:null);}
  function focusNode(index){index=((Number(index)||0)%points.length+points.length)%points.length;visited.add(index);selection(index);const p=points[index];const distance=aspect<.85?3.6:3.0;return moveCamera({x:p.x,y:p.y-(height<600?1.05:0.55),z:p.z+distance},1050);}
  function resetGraph(){selection(-1,true);return moveCamera(overview(),1150);}
  function zoomBy(factor){if(!active)return;finishFly();const anchorZ=selected>=0?points[selected].z:-9;const distance=Math.max(1.8,Math.min(30,(camera.z-anchorZ)/Math.max(.5,Math.min(2,Number(factor)||1))));camera.z=anchorZ+distance;target={...camera};}
  function pointerDown(event,node=false){
    if(!active||event.button>0)return;
    pointerMap.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(pointerMap.size===1){gestureMoved=false;gesture={x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY};}
    if(pointerMap.size===2){const p=[...pointerMap.values()];gesture={distance:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2};gestureMoved=true;}
    try{event.currentTarget.setPointerCapture(event.pointerId);}catch{}
  }
  function pointerMove(event){
    if(!active||!pointerMap.has(event.pointerId))return;
    const previous=pointerMap.get(event.pointerId);pointerMap.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(pointerMap.size>=2){const p=[...pointerMap.values()];const distance=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);if(gesture?.distance)zoomBy(distance/gesture.distance);gesture={distance};gestureMoved=true;return;}
    if(!gestureMoved&&Math.hypot(event.clientX-(gesture?.startX||0),event.clientY-(gesture?.startY||0))>6){gestureMoved=true;selection(-1,true);finishFly();}
    if(gestureMoved){const worldPerPixel=2*Math.tan(32*Math.PI/180)*Math.max(2,camera.z+9)/height;camera.x-=(event.clientX-previous.x)*worldPerPixel;camera.y+=(event.clientY-previous.y)*worldPerPixel;camera.x=Math.max(-12,Math.min(12,camera.x));camera.y=Math.max(-10,Math.min(10,camera.y));target={...camera};}
  }
  function pointerUp(event){pointerMap.delete(event.pointerId);if(!pointerMap.size)gesture=null;}
  function wheel(event){if(!active)return;event.preventDefault();zoomBy(Math.exp(-event.deltaY*.0015));}
  canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerUp);canvas.addEventListener('wheel',wheel,{passive:false});layer.addEventListener('wheel',wheel,{passive:false});
  function project(p){const depth=camera.z-p.z;const focal=height/(2*Math.tan(32*Math.PI/180));return{x:width/2+(p.x-camera.x)*focal/depth,y:height/2-(p.y-camera.y)*focal/depth,depth};}
  function update(now,opacity=1,entryBlend=1){
    if(disposed)return;alpha=opacity;if(now-lastProjection<8)return camera;lastProjection=now;size();layer.style.opacity=String(alpha);layer.style.visibility=alpha>.01?'visible':'hidden';
    if(fly){const t=Math.max(0,Math.min(1,(now-fly.start)/fly.duration)),e=t*t*(3-2*t);camera={x:fly.from.x+(fly.to.x-fly.from.x)*e,y:fly.from.y+(fly.to.y-fly.from.y)*e,z:fly.from.z+(fly.to.z-fly.from.z)*e};if(t===1)finishFly();}
    projection=points.map(project);
    projection.forEach((p,i)=>{const b=buttons[i];const isSelected=i===selected;const inFront=p.depth>.3;const scale=isSelected?1:Math.max(.44,Math.min(1.12,9/Math.max(2,p.depth)));const cardY=isSelected?Math.max(Math.min(135,height*.28),Math.min(Math.max(135,height-300),p.y)):p.y;b.style.transform=`translate(${p.x}px,${cardY}px) ${isSelected?'translate(-50%,0)':'translate(-50%,-50%)'} scale(${scale})`;b.style.zIndex=String(isSelected?1000:Math.round(100-p.depth));b.style.visibility=inFront&&alpha>.01?'visible':'hidden';b.style.opacity=String(isSelected?1:selected<0?.88:.40);b.style.pointerEvents=active&&inFront&&alpha>.95?'auto':'none';b.tabIndex=active?0:-1;});
    edges.forEach(({a,b,line})=>{const p=projection[a],q=projection[b];line.setAttribute('x1',String(p.x));line.setAttribute('y1',String(p.y));line.setAttribute('x2',String(q.x));line.setAttribute('y2',String(q.y));line.style.opacity=p.depth>.3&&q.depth>.3?String(selected<0?.28:(a===selected||b===selected?.55:.12)):'0';});
    return camera;
  }
  function tick(now){if(disposed)return;if(active)update(now,alpha);graphFrame=requestAnimationFrame(tick);}graphFrame=requestAnimationFrame(tick);
  return{focusNode,resetGraph,zoomBy,overview,update,getCamera:()=>({...camera}),setActive(value){active=!!value;pointerMap.clear();gesture=null;if(active){camera=overview();target={...camera};selection(-1,false);}else{finishFly();layer.style.visibility='hidden';}},setFeeling(index){if(active)return focusNode(index);return Promise.resolve();},dispose(){disposed=true;cancelAnimationFrame(graphFrame);finishFly();canvas.removeEventListener('pointerdown',pointerDown);canvas.removeEventListener('pointermove',pointerMove);canvas.removeEventListener('pointerup',pointerUp);canvas.removeEventListener('pointercancel',pointerUp);canvas.removeEventListener('wheel',wheel);layer.removeEventListener('wheel',wheel);buttons.forEach(b=>b.remove());svg.remove();if(ownLayer)layer.remove();},get count(){return points.length;}};
}
