import { createHeartScene } from './scene.js';
import { heartNotes } from './notes.js';

const $ = id => document.getElementById(id);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const audio = $('soundtrack');
audio.volume = 0.65;
let engine;
let enginePromise;
let mode = 'outside';
let opened = false;
let paused = reducedMotion;
let selectedIndex = null;
let toastTimer;
let visited;
try { visited = new Set(JSON.parse(localStorage.getItem('arpine-heart-visited-v3') || '[]').filter(i => Number.isInteger(i) && i >= 0 && i < heartNotes.length)); }
catch { visited = new Set(); }

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 4500);
}
function syncMusic() {
  const playing = !audio.paused && !audio.ended;
  document.body.classList.toggle('playing', playing);
  $('music-button').setAttribute('aria-pressed', String(playing));
  $('music-button').setAttribute('aria-label', playing ? 'Դադարեցնել երաժշտությունը' : 'Միացնել երաժշտությունը');
  $('music-status').textContent = playing ? 'Մեր փոքրիկ երգը՝ նորից ու նորից' : 'Մի պահ՝ միայն մեզ համար';
}
async function playMusic() {
  try { await audio.play(); } catch { toast('Երաժշտության նշանին սեղմիր՝ մեր երգը միացնելու համար։'); }
  syncMusic();
}
function syncMotion() {
  const label = paused ? 'Շարունակել շարժումը' : 'Դադարեցնել շարժումը';
  for (const id of ['motion-button', 'inside-motion-button']) {
    $(id).setAttribute('aria-pressed', String(paused));
    $(id).setAttribute('aria-label', label);
    $(id).title = label;
  }
  $('motion-symbol').textContent = $('inside-motion-symbol').textContent = paused ? '▷' : 'Ⅱ';
}
function syncSelection(index) {
  selectedIndex = Number.isInteger(index) && heartNotes[index] ? index : null;
  document.body.classList.toggle('node-focused', selectedIndex !== null);
  if (selectedIndex !== null) {
    visited.add(selectedIndex);
    try { localStorage.setItem('arpine-heart-visited-v3', JSON.stringify([...visited])); } catch {}
  }
  $('selected-number').textContent = selectedIndex === null ? '50 ԿԱՊՎԱԾ ԽՈՍՔ' : `${String(selectedIndex + 1).padStart(2, '0')} / ${heartNotes.length}`;
  $('selected-title').textContent = selectedIndex === null ? 'Ընտրիր լուսավոր հանգույցը' : heartNotes[selectedIndex].title;
  $('visited-count').textContent = `Բացվել է՝ ${visited.size} / ${heartNotes.length}`;
  $('graph-help').textContent = selectedIndex === null ? 'Քաշիր՝ շարժվելու · երկու մատով՝ մոտեցնելու · սեղմիր հանգույցը՝ կարդալու' : 'Սեղմիր ◉՝ ամբողջ ցանցը տեսնելու համար · սլաքներով գտիր հաջորդ խոսքը';
  [...$('note-index-list').children].forEach((button, i) => button.classList.toggle('visited', visited.has(i)));
  [...$('graph-nodes').querySelectorAll('.graph-node')].forEach((button, i) => button.classList.toggle('visited', visited.has(i)));
}
function syncMode() {
  const inside = mode !== 'outside';
  const ready = mode === 'inside';
  document.body.classList.toggle('inside-heart', inside);
  document.body.classList.toggle('inside-ready', ready);
  document.body.classList.toggle('travelling', inside && !ready);
  $('inner-world').inert = !inside;
  $('inner-world').setAttribute('aria-hidden', String(!inside));
  $('graph-nodes').inert = !ready;
  $('graph-toolbar').inert = !ready;
  $('journey-label').setAttribute('aria-hidden', String(ready));
  $('enter-heart').disabled = mode !== 'outside';
  for (const panel of document.querySelectorAll('.exterior-panel, .signature')) {
    panel.inert = inside;
    if (inside) panel.setAttribute('aria-hidden', 'true'); else panel.removeAttribute('aria-hidden');
  }
}
function settleMotion(promise, limit = 4200) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, limit);
    Promise.resolve(promise).then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
}
function initializeHeart() {
  if (enginePromise) return enginePromise;
  enginePromise = Promise.resolve().then(() => {
    try {
      engine = createHeartScene($('heart-scene'), {
        message: 'I love you', reducedMotion, notes: heartNotes, nodeLayer: $('graph-nodes'),
        onEnterRequest: () => enterHeart(), onNodeSelect: syncSelection,
      });
    } catch (error) {
      console.error('Heart scene could not initialize.', error);
      engine = createEmergencyGraph();
    }
    engine.setPaused(paused);
    syncSelection(selectedIndex);
    return engine;
  });
  return enginePromise;
}
function openSurprise() {
  if (opened) return;
  opened = true;
  document.body.classList.add('opened');
  $('universe').inert = false;
  $('welcome').classList.add('dismissed');
  $('welcome').inert = true;
  playMusic();
  initializeHeart();
  $('enter-heart').focus({preventScroll: true});
}
async function enterHeart() {
  if (!opened) openSurprise();
  if (mode !== 'outside') return;
  mode = 'entering';
  $('journey-label').textContent = 'Ամեն զարկը քեզ է տանում…';
  syncMode();
  try {
    const heart = await initializeHeart();
    if (mode !== 'entering') return;
    await settleMotion(heart.setInterior(true));
    if (mode !== 'entering') return;
    mode = 'inside';
    syncMode();
    $('inner-title').focus({preventScroll: true});
  } catch (error) {
    console.error('Could not enter the heart.', error);
    mode = 'outside';
    syncMode();
    $('enter-heart').focus({preventScroll: true});
    toast('Կրկին սեղմիր «Բացիր իմ սիրտը»։');
  }
}
async function leaveHeart() {
  if (mode === 'outside' || mode === 'leaving') return;
  mode = 'leaving';
  $('journey-label').textContent = 'Ամբողջ սրտով՝ քեզ համար։';
  syncMode();
  try {
    const heart = await initializeHeart();
    await settleMotion(heart.setInterior(false));
  } catch (error) { console.error('Heart return animation interrupted.', error); }
  finally {
    mode = 'outside';
    syncSelection(null);
    syncMode();
    $('enter-heart').focus({preventScroll: true});
  }
}
async function focusNote(index) {
  if (mode !== 'inside') return;
  const normalized = (index + heartNotes.length) % heartNotes.length;
  const heart = await initializeHeart();
  syncSelection(normalized);
  try { await settleMotion(heart.focusNode(normalized), 2500); }
  catch { toast('Ընտրիր լուսավոր հանգույցը կամ մեկ այլ խոսք։'); }
}
async function overview() {
  const heart = await initializeHeart();
  syncSelection(null);
  if (mode === 'inside') await settleMotion(heart.resetGraph(), 2200);
  else if (mode === 'outside') heart.resetGraph?.();
}
async function zoom(factor) {
  if (mode === 'entering' || mode === 'leaving') return;
  (await initializeHeart()).zoomBy(factor);
}
function toggleMotion() { paused = !paused; engine?.setPaused(paused); syncMotion(); }

// Bind the interface before creating WebGL, so a graphics issue cannot disable entry.
$('open-button').addEventListener('click', openSurprise);
$('enter-heart').addEventListener('click', enterHeart);
$('leave-heart').addEventListener('click', leaveHeart);
$('graph-overview').addEventListener('click', overview);
$('zoom-in').addEventListener('click', () => zoom(1.25));
$('zoom-out').addEventListener('click', () => zoom(0.8));
$('graph-previous').addEventListener('click', () => focusNote(selectedIndex === null ? 0 : selectedIndex - 1));
$('graph-next').addEventListener('click', () => focusNote(selectedIndex === null ? 0 : selectedIndex + 1));
$('motion-button').addEventListener('click', toggleMotion);
$('inside-motion-button').addEventListener('click', toggleMotion);
$('music-button').addEventListener('click', () => audio.paused ? playMusic() : audio.pause());
audio.addEventListener('play', syncMusic);
audio.addEventListener('pause', syncMusic);
audio.addEventListener('error', () => toast('Երգը չի բեռնվել․ փորձիր կրկին բացել էջը։'));
$('magic-button').addEventListener('click', async () => {
  if (paused) { paused = false; syncMotion(); }
  const heart = await initializeHeart(); heart.setPaused(paused); heart.burst();
});
for (const button of document.querySelectorAll('[data-palette]')) button.addEventListener('click', async () => {
  (await initializeHeart()).setPalette(button.dataset.palette);
  for (const swatch of document.querySelectorAll('[data-palette]')) { const active = swatch === button; swatch.classList.toggle('active', active); swatch.setAttribute('aria-pressed', String(active)); }
});
const indexDialog = $('note-index-dialog');
heartNotes.forEach((note, i) => {
  const button = document.createElement('button');
  button.className = 'index-note';
  const number = document.createElement('span'); number.textContent = String(i + 1).padStart(2, '0');
  const title = document.createElement('strong'); title.textContent = note.title;
  const mark = document.createElement('span'); mark.className = 'index-note-mark'; mark.textContent = '↗'; mark.setAttribute('aria-hidden', 'true');
  button.append(number, title, mark);
  button.addEventListener('click', () => { indexDialog.close(); focusNote(i); });
  $('note-index-list').appendChild(button);
});
$('open-note-index').addEventListener('click', () => { indexDialog.showModal(); $('note-search').focus(); });
$('close-note-index').addEventListener('click', () => indexDialog.close());
indexDialog.addEventListener('click', event => { const r=indexDialog.getBoundingClientRect(); if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) indexDialog.close(); });
$('note-search').addEventListener('input', event => {
  const query = event.target.value.trim().toLocaleLowerCase('hy');
  let found = 0;
  [...$('note-index-list').children].forEach((button, i) => {
    const note = heartNotes[i];
    const visible = `${i+1} ${note.title} ${note.quote}`.toLocaleLowerCase('hy').includes(query);
    button.hidden = !visible;
    if (visible) found++;
  });
  $('no-note-results').hidden = found > 0;
});
document.addEventListener('keydown', event => {
  if (mode !== 'inside' || indexDialog.open || event.altKey || event.ctrlKey || event.metaKey || event.target.matches('input,textarea')) return;
  if (event.key === 'Escape') { event.preventDefault(); selectedIndex === null ? leaveHeart() : overview(); }
  if (event.key === 'ArrowLeft') { event.preventDefault(); focusNote(selectedIndex === null ? 0 : selectedIndex - 1); }
  if (event.key === 'ArrowRight') { event.preventDefault(); focusNote(selectedIndex === null ? 0 : selectedIndex + 1); }
  if (event.key === '+' || event.key === '=') { event.preventDefault(); zoom(1.25); }
  if (event.key === '-') { event.preventDefault(); zoom(0.8); }
  if (event.key === '0') { event.preventDefault(); overview(); }
});
$('fullscreen-button').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else toast('Ամբողջական տեսքի համար բացիր էջը բրաուզերում։');
  } catch { toast('Ամբողջական տեսքի համար բացիր էջը բրաուզերում։'); }
});
window.addEventListener('pagehide', () => audio.pause());
syncMotion(); syncMode(); syncSelection(null);
initializeHeart();

// If a device cannot initialize either graphics renderer, every note remains reachable.
function createEmergencyGraph() {
  $('heart-scene').replaceChildren();
  const simple = document.createElement('div'); simple.className = 'fallback-heart'; simple.textContent = '♡'; $('heart-scene').appendChild(simple);
  const layer = $('graph-nodes'); layer.replaceChildren(); layer.classList.add('emergency-graph');
  const buttons = heartNotes.map((note, index) => {
    const button = document.createElement('button'); button.className = 'graph-node';
    const number = document.createElement('span'); number.className = 'node-number'; number.textContent = String(index+1).padStart(2,'0');
    const title = document.createElement('strong'); title.className = 'node-title'; title.textContent = note.title;
    const quote = document.createElement('span'); quote.className = 'node-quote'; quote.textContent = note.quote;
    const footnote = document.createElement('span'); footnote.className = 'node-footnote'; footnote.textContent = note.footnote;
    button.append(number,title,quote,footnote);
    button.addEventListener('click', () => focusNode(index)); layer.appendChild(button); return button;
  });
  function focusNode(index) { buttons.forEach((button,i)=>button.classList.toggle('selected',i===index)); buttons[index].scrollIntoView({block:'center',behavior:reducedMotion?'instant':'smooth'}); syncSelection(index); return Promise.resolve(); }
  return {setPaused(){},setPalette(){},burst(){},setFeeling:focusNode,focusNode,
    setInterior(inside){layer.hidden=!inside;return Promise.resolve();},
    resetGraph(){buttons.forEach(button=>button.classList.remove('selected'));syncSelection(null);return Promise.resolve();},
    zoomBy(factor){const current=Number(layer.dataset.zoom||1); const next=Math.max(.7,Math.min(1.6,current*factor));layer.dataset.zoom=String(next);layer.style.setProperty('--fallback-zoom',next);},dispose(){}};
}
