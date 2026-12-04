import { createHeartScene } from './scene.js';

const $ = (id) => document.getElementById(id);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const heart = createHeartScene($('heart-scene'), { message: 'I love you', reducedMotion, onEnterRequest: () => enterHeart() });
const audio = $('soundtrack');
audio.volume = 0.65;
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let toastTimer;
let heartMode = 'outside';
let feelingIndex = 0;
const heartNotes = [
  { title: 'Քեզ համար', quote: 'Քո անունը գրելիս էլ ժպտում եմ։ Այս փոքրիկ սրտի մեջ դրել եմ այն, ինչ երբեմն դժվար է բառերով ասել՝ ես քեզ շատ եմ սիրում։', footnote: 'Արփինեին՝ սիրով' },
  { title: 'Քո կողքին', quote: 'Քեզ հետ լռությունն էլ է ջերմ։ Քո կողքին կարող եմ պարզապես լինել ես ու ուրախանալ, որ դու կաս։', footnote: 'Պարզ ու սրտանց' },
  { title: 'Քո ժպիտը', quote: 'Քո ժպիտը կարող է սովորական օրս դարձնել ամենասիրելին։ Ուզում եմ՝ ժպտալու փոքրիկ առիթներից մեկն էլ սա լինի։', footnote: 'Ժպտա՛ ինձ համար' },
  { title: 'Մեր փոքրիկ աշխարհը', quote: 'Այս աստղերն ու լույսերը քեզ համար են։ Բայց այս ամբողջ փոքրիկ աշխարհում ինձ համար ամենագեղեցիկը դու ես։', footnote: 'Միայն քեզ համար' },
  { title: 'Փոքրիկ պահերը', quote: 'Սիրում եմ քեզ հետ կիսել նույնիսկ ամենասովորական բաները՝ մի միտք, մի երգ, մի փոքրիկ ուրախություն։ Քեզ հետ դրանք ուրիշ ջերմություն ունեն։', footnote: 'Մեզ համար' },
  { title: 'Սիրում եմ քեզ', quote: 'Եթե այս բոլոր լույսերը կարողանային խոսել, նույնը կասեին՝ Արփինե՛, ես քեզ սիրում եմ։ Դու իմ ամենասիրելի մարդն ես։', footnote: 'Ամբողջ սրտով' },
];
heartNotes.forEach((note, index) => {
  const button = document.createElement('button');
  button.className = 'feeling-dot';
  button.setAttribute('aria-label', `${index + 1}. ${note.title}`);
  button.setAttribute('aria-pressed', String(index === 0));
  button.addEventListener('click', () => showFeeling(index));
  $('feeling-dots').appendChild(button);
});

function showFeeling(index, animate = true) {
  feelingIndex = (index + heartNotes.length) % heartNotes.length;
  const note = heartNotes[feelingIndex];
  $('feeling-name').textContent = note.title;
  $('feeling-quote').textContent = note.quote;
  $('feeling-footnote').textContent = note.footnote;
  $('feeling-number').textContent = `${String(feelingIndex + 1).padStart(2, '0')} / 06`;
  [...$('feeling-dots').children].forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === feelingIndex)));
  heart.setFeeling(feelingIndex);
  if (animate && !reducedMotion) {
    $('quote-frame').getAnimations().forEach(animation => animation.cancel());
    $('quote-frame').animate([{opacity: 0, transform: 'translateY(12px)'}, {opacity: 1, transform: 'translateY(0)'}], {duration: 650, easing: 'ease-out'});
  }
}

const exteriorPanels = [...document.querySelectorAll('.dedication, .bottom-bar, .scene-hint, .side-note, .signature')];
const interiorPanels = [...document.querySelectorAll('.inner-copy, .feeling-navigation, .inner-footer')];
function setExteriorActive(active) {
  exteriorPanels.forEach(panel => {
    panel.inert = !active;
    if (active) panel.removeAttribute('aria-hidden');
    else panel.setAttribute('aria-hidden', 'true');
  });
}

async function enterHeart() {
  if (heartMode !== 'outside' || !document.body.classList.contains('opened') || $('letter').open) return;
  heartMode = 'entering';
  $('enter-heart').disabled = true;
  $('inner-world').inert = false;
  $('inner-world').setAttribute('aria-hidden', 'false');
  $('leave-heart').disabled = true;
  $('journey-label').textContent = 'Ամեն զարկը քեզ է տանում…';
  $('journey-label').removeAttribute('aria-hidden');
  $('journey-label').setAttribute('tabindex', '-1');
  $('journey-label').focus({preventScroll: true});
  setExteriorActive(false);
  document.body.classList.add('inside-heart');
  showFeeling(feelingIndex, false);
  try {
    await heart.setInterior(true);
    heartMode = 'inside';
    document.body.classList.add('inside-ready');
    interiorPanels.forEach(panel => { panel.inert = false; });
    $('journey-label').setAttribute('aria-hidden', 'true');
    $('leave-heart').disabled = false;
    $('inner-title').focus({preventScroll: true});
  } catch {
    heartMode = 'inside';
    await leaveHeart();
    toast('Please tap the heart to try again.');
  }
}

async function leaveHeart() {
  if (heartMode !== 'inside') return;
  heartMode = 'leaving';
  $('leave-heart').disabled = true;
  document.body.classList.remove('inside-ready');
  interiorPanels.forEach(panel => { panel.inert = true; });
  $('journey-label').removeAttribute('aria-hidden');
  $('journey-label').textContent = 'Ամբողջ սրտով՝ քեզ համար։';
  await heart.setInterior(false);
  document.body.classList.remove('inside-heart');
  $('inner-world').inert = true;
  $('inner-world').setAttribute('aria-hidden', 'true');
  setExteriorActive(true);
  $('enter-heart').disabled = false;
  heartMode = 'outside';
  $('enter-heart').focus({preventScroll: true});
}
$('enter-heart').addEventListener('click', enterHeart);
$('leave-heart').addEventListener('click', leaveHeart);
$('previous-feeling').addEventListener('click', () => showFeeling(feelingIndex - 1));
$('next-feeling').addEventListener('click', () => showFeeling(feelingIndex + 1));
document.addEventListener('keydown', event => {
  if (heartMode !== 'inside' || $('letter').open || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'Escape') { event.preventDefault(); leaveHeart(); }
  if (event.key === 'ArrowLeft') { event.preventDefault(); showFeeling(feelingIndex - 1); }
  if (event.key === 'ArrowRight') { event.preventDefault(); showFeeling(feelingIndex + 1); }
});
let quotePointer;
$('quote-frame').addEventListener('pointerdown', event => {
  if (event.button !== undefined && event.button !== 0) return;
  quotePointer = {x:event.clientX, y:event.clientY};
  event.currentTarget.setPointerCapture?.(event.pointerId);
});
$('quote-frame').addEventListener('pointerup', event => {
  if (!quotePointer) return;
  const dx = event.clientX - quotePointer.x, dy = event.clientY - quotePointer.y;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) showFeeling(feelingIndex + (dx < 0 ? 1 : -1));
  quotePointer = null;
  if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
});
$('quote-frame').addEventListener('pointercancel', () => { quotePointer = null; });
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
  setTimeout(() => { if (document.activeElement === document.body || document.activeElement === $('open-button')) $('enter-heart').focus({ preventScroll: true }); }, 1200);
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
  $('inside-motion-button').setAttribute('aria-pressed', String(paused));
  $('inside-motion-button').setAttribute('aria-label', paused ? 'Շարունակել շարժումը' : 'Դադարեցնել շարժումը');
  $('inside-motion-button').title = paused ? 'Շարունակել շարժումը' : 'Դադարեցնել շարժումը';
  $('inside-motion-symbol').textContent = paused ? '▷' : 'Ⅱ';
}
function toggleMotion() { paused = !paused; heart.setPaused(paused); syncMotion(); }
$('motion-button').addEventListener('click', toggleMotion);
$('inside-motion-button').addEventListener('click', toggleMotion);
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
$('inside-letter-button').addEventListener('click', () => letter.showModal());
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
