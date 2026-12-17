import { state, allSongs, songById, save, cover, recordPlay } from './library.js';
import { engine } from './audio-engine.js';
import { artwork, toast, esc } from './ui.js';
import { fmtTime } from './data.js';
import { fileStore } from './storage.js';

export const player = {
  queue: [], queueIndex: -1, originalQueue: [],
  current: null, playing: false,
};

let sleepTimeout = null;

function contextList() {
  if (!player.queue.length) return [];
  return player.queue.map((s) => s.id);
}

export async function playSong(song, contextIds) {
  engine.ensure();
  if (contextIds && contextIds.length) {
    const ids = [...contextIds];
    player.originalQueue = ids;
    player.queue = ids.map(songById).filter(Boolean);
    player.queueIndex = player.queue.findIndex((s) => s.id === song.id);
    if (player.queueIndex < 0) { player.queue.unshift(song); player.queueIndex = 0; }
  } else if (!player.queue.find((s) => s.id === song.id)) {
    player.queue = [song];
    player.originalQueue = [song.id];
    player.queueIndex = 0;
  } else {
    player.queueIndex = player.queue.findIndex((s) => s.id === song.id);
  }
  await loadCurrent();
}

async function loadCurrent() {
  const song = player.queue[player.queueIndex];
  if (!song) { player.current = null; updateAllUI(); return; }
  player.current = song;
  try {
    if (song.uploadId) {
      const rec = await fileStore.get(song.uploadId);
      if (!rec) throw new Error('Stored audio is missing; re-upload the file to play it.');
      await engine.loadFile(rec.file, song.duration);
      engine.el.currentTime = 0;
    } else if (song.audioUrl) {
      await engine.loadURL(song.audioUrl, song.duration);
    } else {
      throw new Error('This track has no playable audio source.');
    }
    engine.setSpeed(state.speed);
    recordPlay(song.id);
    player.playing = true;
    updateAllUI();
    updateMediaSession();
    startSleepIfSet();
    document.dispatchEvent(new CustomEvent('player-changed'));
  } catch (error) {
    player.playing = false;
    updateAllUI();
    toast(error.message || `Could not play "${song.title}"`, 'warn');
  }
}

export function togglePlay() {
  if (!player.current) {
    const songs = allSongs();
    if (songs.length) playSong(songs[0], allSongs().map((s) => s.id));
    return;
  }
  if (player.playing) { engine.pause(); player.playing = false; }
  else { engine.play(); player.playing = true; startSleepIfSet(); }
  updateAllUI();
  document.dispatchEvent(new CustomEvent('player-changed'));
}

export function nextTrack(auto = false) {
  if (!player.queue.length) return;
  if (state.repeat === 'one' && auto) { replayCurrent(); return; }
  if (state.shuffle) {
    if (player.queue.length > 1) {
      let i;
      do { i = Math.floor(Math.random() * player.queue.length); } while (i === player.queueIndex);
      player.queueIndex = i;
    }
  } else {
    player.queueIndex++;
    if (player.queueIndex >= player.queue.length) {
      if (state.repeat === 'all' || !auto) player.queueIndex = 0;
      else { player.queueIndex = player.queue.length - 1; stopPlayback(); return; }
    }
  }
  loadCurrent();
}

export function prevTrack() {
  if (!player.queue.length) return;
  const cur = engine.currentTime();
  if (cur > 3) { engine.seek(0); updateAllUI(); return; }
  player.queueIndex = (player.queueIndex - 1 + player.queue.length) % player.queue.length;
  loadCurrent();
}

function replayCurrent() {
  engine.seek(0);
  engine.play();
  player.playing = true;
  updateAllUI();
}

function stopPlayback() {
  engine.pause();
  player.playing = false;
  updateAllUI();
}

export function seekTo(t) { engine.seek(t); updateAllUI(); }

export function setVolume(v, fromUI = false) {
  state.volume = Math.max(0, Math.min(1, v));
  engine.volume = state.muted ? 0 : state.volume;
  if (engine.master) engine.applyVolume();
  engine.el.volume = 1;
  engine.el.muted = state.muted;
  if (!fromUI) save();
  updateAllUI();
}

export function toggleMute() {
  state.muted = !state.muted;
  setVolume(state.volume, true);
  save();
}

export function toggleShuffle() {
  state.shuffle = !state.shuffle;
  if (state.shuffle && player.queue.length > 1) {
    const cur = player.queue[player.queueIndex];
    const rest = player.queue.filter((_, i) => i !== player.queueIndex);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    player.queue = [cur, ...rest];
    player.queueIndex = 0;
  } else if (!state.shuffle && player.originalQueue.length) {
    const curId = player.current && player.current.id;
    player.queue = player.originalQueue.map(songById).filter(Boolean);
    player.queueIndex = Math.max(0, player.queue.findIndex((s) => s.id === curId));
  }
  save();
  updateAllUI();
  document.dispatchEvent(new CustomEvent('queue-changed'));
  toast(state.shuffle ? 'Shuffle on' : 'Shuffle off');
}

export function cycleRepeat() {
  state.repeat = state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off';
  save();
  updateAllUI();
  toast('Repeat: ' + (state.repeat === 'off' ? 'off' : state.repeat === 'all' ? 'all' : 'one'));
}

export function addToQueue(song, next = false) {
  if (next && player.queueIndex >= 0) player.queue.splice(player.queueIndex + 1, 0, song);
  else player.queue.push(song);
  document.dispatchEvent(new CustomEvent('queue-changed'));
  toast(next ? 'Playing next: ' + song.title : 'Added to queue: ' + song.title);
}

export function removeFromQueue(i) {
  if (i === player.queueIndex) return;
  player.queue.splice(i, 1);
  if (i < player.queueIndex) player.queueIndex--;
  document.dispatchEvent(new CustomEvent('queue-changed'));
}

export function moveInQueue(from, to) {
  if (from === to || from === player.queueIndex || to === player.queueIndex) return;
  const [s] = player.queue.splice(from, 1);
  player.queue.splice(to, 0, s);
  document.dispatchEvent(new CustomEvent('queue-changed'));
}

export function setSleepTimer(minutes) {
  state.sleepTimer = minutes;
  clearTimeout(sleepTimeout);
  if (minutes > 0) {
    sleepTimeout = setTimeout(() => { stopPlayback(); toast('Sleep timer: playback stopped'); }, minutes * 60000);
    toast('Sleep timer set: ' + minutes + ' min');
  } else toast('Sleep timer off');
  save();
}

function startSleepIfSet() { /* timeout already armed via setSleepTimer */ }

// auto-advance
engine.onEnded = () => {
  if (!state.autoplay && state.repeat !== 'one' && state.repeat !== 'all') {
    stopPlayback();
    return;
  }
  nextTrack(true);
};

engine.onTick = () => {
  updateProgressUI();
};

engine.onState = () => {
  player.playing = !engine.paused;
  updateAllUI();
  document.dispatchEvent(new CustomEvent('player-changed'));
};

// ---------- UI sync ----------
export function updateAllUI() {
  updateProgressUI();
  document.querySelectorAll('[data-player-bind]').forEach((el) => {
    const kind = el.dataset.playerBind;
    if (kind === 'play') el.innerHTML = player.playing
      ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
    if (kind === 'shuffle') el.classList.toggle('active', state.shuffle);
    if (kind === 'repeat') {
      el.classList.toggle('active', state.repeat !== 'off');
      el.dataset.mode = state.repeat;
      el.title = 'Repeat: ' + state.repeat;
    }
    if (kind === 'track') {
      if (player.current) {
        el.innerHTML = `
          <img src="${cover(player.current)}" alt=""/>
          <div class="np-meta"><span class="np-title">${esc(player.current.title)}</span><span class="np-sub">${esc(player.current.artist)}</span></div>`;
        const like = el.querySelector('.np-like');
        if (like) like.classList.toggle('active', state.liked.includes(player.current.id));
      } else {
        el.innerHTML = '<div class="np-meta"><span class="np-title">Nothing playing</span><span class="np-sub">Pick a song to begin</span></div>';
      }
    }
    if (kind === 'vol-fill') el.style.width = (state.muted ? 0 : state.volume * 100) + '%';
    if (kind === 'vol-icon') el.classList.toggle('muted', state.muted);
  });
  document.dispatchEvent(new CustomEvent('player-ui'));
}

export function updateProgressUI() {
  const dur = player.current ? player.current.duration : 0;
  const cur = player.current ? engine.currentTime() : 0;
  const pct = dur ? (cur / dur) * 100 : 0;
  document.querySelectorAll('[data-progress-fill]').forEach((el) => { el.style.width = pct + '%'; });
  document.querySelectorAll('[data-progress-knob]').forEach((el) => { el.style.left = pct + '%'; });
  document.querySelectorAll('[data-time-cur]').forEach((el) => { el.textContent = fmtTime(cur); });
  document.querySelectorAll('[data-time-dur]').forEach((el) => { el.textContent = fmtTime(dur); });
}

export function updateMediaSession() {
  if (!('mediaSession' in navigator) || !player.current) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: player.current.title,
    artist: player.current.artist,
    album: player.current.album,
    artwork: [{ src: cover(player.current), sizes: '512x512' }],
  });
  navigator.mediaSession.setActionHandler('play', () => togglePlay());
  navigator.mediaSession.setActionHandler('pause', () => togglePlay());
  navigator.mediaSession.setActionHandler('previoustrack', () => prevTrack());
  navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack());
}

export function initQueueUI(container) {
  const render = () => {
    container.innerHTML = '';
    if (!player.queue.length) {
      container.innerHTML = '<p class="empty-note">Queue is empty.</p>';
      return;
    }
    player.queue.forEach((s, i) => {
      const row = document.createElement('div');
      row.className = 'queue-row' + (i === player.queueIndex ? ' current' : '');
      row.draggable = true;
      row.innerHTML = `
        <span class="q-num">${i === player.queueIndex && player.playing ? '<span class="eq-anim"><i></i><i></i><i></i></span>' : i + 1}</span>
        <img src="${cover(s)}" alt=""/>
        <div class="q-meta"><span>${esc(s.title)}</span><span>${esc(s.artist)}</span></div>
        <button class="icon-btn q-remove" aria-label="Remove from queue"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 13H5v-2h14z"/></svg></button>`;
      row.querySelector('.q-remove').addEventListener('click', () => removeFromQueue(i));
      row.addEventListener('click', (e) => {
        if (e.target.closest('.q-remove')) return;
        player.queueIndex = i;
        loadCurrent();
      });
      row.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/qindex', String(i)));
      row.addEventListener('dragover', (e) => e.preventDefault());
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        const from = parseInt(e.dataTransfer.getData('text/qindex'), 10);
        if (!isNaN(from)) moveInQueue(from, i);
      });
      container.appendChild(row);
    });
  };
  document.addEventListener('queue-changed', render);
  document.addEventListener('player-changed', render);
  render();
}
