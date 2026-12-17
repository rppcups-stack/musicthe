import { state, save, songById, cover } from './library.js';
import { artwork, toast, esc } from './ui.js';
import { fmtTime } from './data.js';
import { engine } from './audio-engine.js';

let syncTimer = null;
let currentLyricsSong = null;

export function getLyrics(song) {
  if (song && song.uploadId) return null;
  if (song && song.lyrics) {
    return song.lyrics.map((line, i) => ({ t: (i * (song.duration / song.lyrics.length)), text: line }));
  }
  return null;
}

export function renderLyricsPanel(container, song) {
  const lyr = getLyrics(song);
  if (!lyr) {
    container.innerHTML = `<div class="lyrics-empty"><p>No lyrics available for this track.</p><p class="sub">Lyrics sync requires timestamped data.</p></div>`;
    return;
  }
  container.innerHTML = `<div class="lyrics-scroll">${lyr.map((l, i) => `<p class="lyric-line" data-t="${l.t}">${esc(l.text)}</p>`).join('')}</div>`;
  container.querySelectorAll('.lyric-line').forEach((p) => p.addEventListener('click', () => {
    import('./player.js').then(({ seekTo }) => seekTo(parseFloat(p.dataset.t)));
  }));
  highlightLyrics(container, song);
}

export function highlightLyrics(container, song) {
  if (!song) return;
  const cur = engine.currentTime();
  const lines = container.querySelectorAll('.lyric-line');
  let active = -1;
  lines.forEach((p, i) => { if (parseFloat(p.dataset.t) <= cur + 0.2) active = i; });
  lines.forEach((p, i) => {
    p.classList.toggle('active', i === active);
    p.classList.toggle('past', i < active);
  });
  const act = lines[active];
  if (act) {
    const sc = act.offsetTop - container.clientHeight / 2 + act.clientHeight;
    container.scrollTo({ top: sc, behavior: 'smooth' });
  }
}

export function startLyricsSync(container) {
  clearInterval(syncTimer);
  syncTimer = setInterval(() => {
    if (container.isConnected && container.offsetParent) highlightLyrics(container, currentLyricsSong);
  }, 500);
}

export function setLyricsSong(song) { currentLyricsSong = song; }

export function stopLyricsSync() { clearInterval(syncTimer); }
