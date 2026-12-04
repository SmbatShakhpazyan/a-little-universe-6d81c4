import { createHeartScene } from './scene.js';

const $ = (id) => document.getElementById(id);
const heart = createHeartScene($('heart-scene'), { message: 'I love you', reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches });
const audio = $('soundtrack');
audio.volume = 0.65;
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let toastTimer;
function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 4000);
}
function syncAudio() {
  const playing = !audio.paused && !audio.ended;
  document.body.classList.toggle('playing', playing);
  $('music-button').setAttribute('aria-pressed', String(playing));
  $('music-button').setAttribute('aria-label', playing ? 'Pause music' : 'Play music');
  $('music-button').title = playing ? 'Pause music' : 'Play music';
  $('music-status').textContent = playing ? 'Our little soundtrack · on repeat' : 'A moment, just for us';
}
async function playMusic() {
  try { await audio.play(); } catch { toast('Tap the music note to start our soundtrack.'); }
  syncAudio();
}
$('open-button').addEventListener('click', () => {
  document.body.classList.add('opened');
  $('universe').removeAttribute('inert');
  $('welcome').classList.add('dismissed');
  $('welcome').setAttribute('inert', '');
  playMusic();
  if (!paused) heart.burst();
  setTimeout(() => $('letter-button').focus({ preventScroll: true }), 1200);
});
$('music-button').addEventListener('click', () => audio.paused ? playMusic() : audio.pause());
audio.addEventListener('play', syncAudio);
audio.addEventListener('pause', syncAudio);
audio.addEventListener('error', () => { syncAudio(); toast('The soundtrack could not load. Please try reopening the page.'); });
function syncMotion() {
  $('motion-button').setAttribute('aria-pressed', String(paused));
  $('motion-button').setAttribute('aria-label', paused ? 'Resume animation' : 'Pause animation');
  $('motion-label').textContent = paused ? 'RESUME' : 'PAUSE';
  document.querySelector('.motion-symbol').textContent = paused ? '▷' : 'Ⅱ';
}
$('motion-button').addEventListener('click', () => { paused = !paused; heart.setPaused(paused); syncMotion(); });
syncMotion();
$('magic-button').addEventListener('click', () => {
  if (paused) { paused = false; heart.setPaused(false); syncMotion(); }
  heart.burst();
});
document.querySelectorAll('[data-palette]').forEach(button => button.addEventListener('click', () => {
  heart.setPalette(button.dataset.palette);
  document.querySelectorAll('[data-palette]').forEach(swatch => { const active = swatch === button; swatch.classList.toggle('active', active); swatch.setAttribute('aria-pressed', String(active)); });
  $('palette-name').textContent = {rose:'ROSÉ',gold:'GOLDEN',violet:'LILAC'}[button.dataset.palette];
  document.documentElement.style.setProperty('--accent', {rose:'#e8a1b8',gold:'#e9be82',violet:'#c4a2ed'}[button.dataset.palette]);
}));
const letter = $('letter');
$('letter-button').addEventListener('click', () => letter.showModal());
$('close-letter').addEventListener('click', () => letter.close());
letter.addEventListener('click', event => { const r = letter.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) letter.close(); });
$('fullscreen-button').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else toast('For a full view, open this page in your browser.');
  } catch { toast('For a full view, open this page in your browser.'); }
});
document.addEventListener('fullscreenchange', () => {
  $('fullscreen-button').setAttribute('aria-label', document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen');
});
window.addEventListener('pagehide', () => audio.pause());
