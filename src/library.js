import { SONGS, CATEGORIES, fmtTime } from './data.js';
import { artwork, toast, esc } from './ui.js';
import { fileStore } from './storage.js';
import { supabase } from './supabase.js';

const createDefaultState = () => ({
  liked: [], playlists: [], playCounts: {}, history: [], playEvents: [], listeningSeconds: 0,
  volume: 0.85, muted: false, shuffle: false, repeat: 'off', theme: 'dark',
  visualizer: 'bars', eq: { preamp: 1, bands: [0, 0, 0, 0, 0], preset: 'normal', enabled: true },
  speed: 1, crossfade: 0, sleepTimer: 0, autoplay: true, notif: false,
  profile: { name: 'Alex Rivera', email: 'alex@sonora.app' },
  uploads: [],
});

export const state = createDefaultState();
let activeUserId = null;
let stateStorageKey = 'sonora-state:anonymous';
let cloudSaveT;
let cloudSyncWarningShown = false;

function applySavedState(saved) {
  Object.assign(state, saved, {
    eq: { ...state.eq, ...(saved.eq || {}) },
    profile: { ...state.profile, ...(saved.profile || {}) },
    liked: Array.isArray(saved.liked) ? saved.liked : [],
    playlists: Array.isArray(saved.playlists) ? saved.playlists.filter((playlist) => playlist && typeof playlist.id === 'string' && Array.isArray(playlist.songIds)) : [],
    playCounts: saved.playCounts && typeof saved.playCounts === 'object' && !Array.isArray(saved.playCounts) ? saved.playCounts : {},
    history: Array.isArray(saved.history) ? saved.history : [],
    playEvents: Array.isArray(saved.playEvents) ? saved.playEvents : [],
    uploads: Array.isArray(saved.uploads) ? saved.uploads.filter((item) => typeof item === 'string' || (item && typeof item.id === 'string')) : [],
  });
}

export function load() {
  try {
    stateStorageKey = 'sonora-state:anonymous';
    const raw = localStorage.getItem(stateStorageKey) || localStorage.getItem('sonora-state');
    if (raw) applySavedState(JSON.parse(raw));
  } catch (error) {
    console.warn('Could not restore the saved music library.', error);
  }
}

export async function setUserScope(userId) {
  if (activeUserId === userId) return;
  clearTimeout(cloudSaveT);
  cloudSyncWarningShown = false;
  try { localStorage.setItem(stateStorageKey, JSON.stringify(stateSnapshot())); }
  catch (error) { console.warn('Could not save this account’s local library before switching.', error); }
  activeUserId = userId;
  stateStorageKey = userId ? `sonora-state:${userId}` : 'sonora-state:anonymous';
  Object.assign(state, createDefaultState());
  try {
    const raw = localStorage.getItem(stateStorageKey);
    if (raw) applySavedState(JSON.parse(raw));
  } catch (error) {
    console.warn('Could not restore this account’s local library.', error);
  }

  if (userId && supabase) {
    try {
      const { data, error } = await supabase.from('user_data').select('payload').eq('user_id', userId).maybeSingle();
      if (error) console.warn('Could not restore cloud library data.', error);
      if (data?.payload && typeof data.payload === 'object') applySavedState(data.payload);
    } catch (error) {
      console.warn('Could not restore cloud library data.', error);
    }
  }
}

export async function clearUserData() {
  clearTimeout(saveT);
  clearTimeout(cloudSaveT);
  if (activeUserId && supabase) {
    const { error } = await supabase.from('user_data').delete().eq('user_id', activeUserId);
    if (error) throw error;
  }
  localStorage.removeItem(stateStorageKey);
}

export async function hydrateUploads() {
  const records = await fileStore.all();
  const stored = new Map(records.filter((record) => record.meta).map((record) => [record.meta.id, record.meta]));
  const ids = new Set(state.uploads.map((item) => typeof item === 'string' ? item : item.id));
  state.uploads = [...ids].map((id) => stored.get(id)).filter(Boolean);
  save();
  return ids.size - state.uploads.length;
}

let saveT;

function stateSnapshot() {
  return {
    liked: state.liked, playlists: state.playlists, playCounts: state.playCounts,
    history: state.history.slice(0, 50), playEvents: state.playEvents.slice(-500),
    listeningSeconds: state.listeningSeconds, volume: state.volume, muted: state.muted,
    shuffle: state.shuffle, repeat: state.repeat, theme: state.theme, visualizer: state.visualizer,
    eq: state.eq, speed: state.speed, crossfade: state.crossfade, sleepTimer: state.sleepTimer,
    autoplay: state.autoplay, notif: state.notif, profile: state.profile, uploads: state.uploads,
  };
}

async function syncCloudSnapshot(userId, snapshot) {
  const { uploads, ...payload } = snapshot;
  const { error } = await supabase.from('user_data').upsert({
    user_id: userId,
    payload,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function flushCloudState() {
  if (!activeUserId || !supabase) return;
  clearTimeout(cloudSaveT);
  await syncCloudSnapshot(activeUserId, stateSnapshot());
}

export function save() {
  const key = stateStorageKey;
  const userId = activeUserId;
  const saved = stateSnapshot();
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try {
      localStorage.setItem(key, JSON.stringify(saved));
    } catch (error) {
      console.warn('Could not save the local music library.', error);
    }
  }, 200);
  if (userId && supabase) {
    clearTimeout(cloudSaveT);
    cloudSaveT = setTimeout(async () => {
      try {
        await syncCloudSnapshot(userId, saved);
      } catch (error) {
        if (cloudSyncWarningShown) return;
        cloudSyncWarningShown = true;
        console.warn('Could not sync this account’s library to Supabase.', error);
        document.dispatchEvent(new CustomEvent('cloud-sync-error'));
      }
    }, 1000);
  }
}

export function renderCurrentSafe() {
  import('./views.js').then((m) => m.renderCurrent()).catch(() => {});
}

export const allSongs = () => [...SONGS, ...state.uploads.filter((song) => song && typeof song === 'object')];

export function songById(id) {
  return allSongs().find((s) => s.id === id) || null;
}

export function cover(song, size = '') {
  if (song.coverUrl) {
    try {
      const url = new URL(song.coverUrl);
      const jamendoHost = url.hostname === 'jamendo.com' || url.hostname.endsWith('.jamendo.com');
      if (url.protocol === 'https:' && (jamendoHost || song.source?.type === 'sonora')) return url.href;
    } catch { }
  }
  return artwork(song.colors, { icon: !song.uploadId, text: song.uploadId ? song.title[0].toUpperCase() : '' });
}

export function isLiked(id) { return state.liked.includes(id); }

export function toggleLike(id) {
  const i = state.liked.indexOf(id);
  if (i >= 0) state.liked.splice(i, 1); else state.liked.unshift(id);
  save();
  document.dispatchEvent(new CustomEvent('likes-changed'));
  return i < 0;
}

export function recordPlay(id) {
  state.playCounts[id] = (state.playCounts[id] || 0) + 1;
  state.history = [id, ...state.history.filter((h) => h !== id)].slice(0, 50);
  state.playEvents.push({ id, at: Date.now() });
  state.playEvents = state.playEvents.slice(-500);
  save();
  document.dispatchEvent(new CustomEvent('library-changed'));
}

export function songCard(song, opts = {}) {
  const el = document.createElement('div');
  el.className = 'card song-card' + (opts.compact ? ' compact' : '');
  el.innerHTML = `
    <div class="card-art" style="--c1:${song.colors[0]};--c2:${song.colors[1]}">
      <img src="${cover(song)}" alt="" loading="lazy"/>
      <button class="card-play" aria-label="Play ${esc(song.title)}"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></button>
    </div>
    <div class="card-meta">
      <span class="card-title" title="${esc(song.title)}">${esc(song.title)}</span>
      <span class="card-sub" title="${esc(song.artist)}">${esc(song.artist)}</span>
      ${song.source?.label ? `<span class="source-label">${song.source.licenseUrl ? `<a href="${esc(song.source.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(song.source.label)}</a>` : esc(song.source.label)}</span>` : ''}
    </div>
    <div class="card-actions">
      <button class="icon-btn like ${isLiked(song.id) ? 'active' : ''}" aria-label="Like">
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.9-9.5-9.1C.9 8.6 2.7 5 6.2 5c2 0 3.3 1 4.1 2.2L12 9l1.7-1.8C14.5 6 15.8 5 17.8 5c3.5 0 5.3 3.6 3.7 6.9C19.5 16.1 12 21 12 21z"/></svg>
      </button>
      <span class="card-dur">${fmtTime(song.duration)}</span>
    </div>`;
  el.querySelector('.card-play').addEventListener('click', (e) => {
    e.stopPropagation();
    document.dispatchEvent(new CustomEvent('play-song', { detail: { song, context: opts.context } }));
  });
  el.addEventListener('dblclick', () => document.dispatchEvent(new CustomEvent('play-song', { detail: { song, context: opts.context } })));
  el.querySelector('.like').addEventListener('click', (e) => {
    e.stopPropagation();
    const liked = toggleLike(song.id);
    e.currentTarget.classList.toggle('active', liked);
    toast(liked ? 'Added to Liked Songs' : 'Removed from Liked Songs');
  });
  return el;
}

export function rowCard(song, index, opts = {}) {
  const el = document.createElement('div');
  el.className = 'row';
  el.innerHTML = `
    <span class="row-num">${index + 1}</span>
    <div class="row-art" style="--c1:${song.colors[0]};--c2:${song.colors[1]}"><img src="${cover(song)}" alt="" loading="lazy"/></div>
    <div class="row-meta"><span class="row-title">${esc(song.title)}</span><span class="row-sub">${esc(song.artist)} · ${esc(song.album)}${song.source?.label ? ` · ${esc(song.source.label)}` : ''}</span></div>
    <span class="row-album" title="${esc(song.album)}">${esc(song.album)}</span>
    <span class="row-plays">${(state.playCounts[song.id] || 0).toLocaleString()}</span>
    <div class="row-actions">
      <button class="icon-btn like ${isLiked(song.id) ? 'active' : ''}" aria-label="Like">
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.9-9.5-9.1C.9 8.6 2.7 5 6.2 5c2 0 3.3 1 4.1 2.2L12 9l1.7-1.8C14.5 6 15.8 5 17.8 5c3.5 0 5.3 3.6 3.7 6.9C19.5 16.1 12 21 12 21z"/></svg>
      </button>
      <button class="icon-btn more" aria-label="More options">
        <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
      </button>
      <span class="row-dur">${fmtTime(song.duration)}</span>
    </div>`;
  el.addEventListener('dblclick', () => document.dispatchEvent(new CustomEvent('play-song', { detail: { song, context: opts.context } })));
  const pb = document.createElement('button');
  pb.className = 'icon-btn row-play-btn';
  pb.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  pb.setAttribute('aria-label', 'Play ' + song.title);
  pb.addEventListener('click', () => document.dispatchEvent(new CustomEvent('play-song', { detail: { song, context: opts.context } })));
  el.prepend(pb);
  el.querySelector('.like').addEventListener('click', (e) => {
    const liked = toggleLike(song.id);
    e.currentTarget.classList.toggle('active', liked);
    toast(liked ? 'Added to Liked Songs' : 'Removed from Liked Songs');
  });
  el.querySelector('.more').addEventListener('click', (e) => {
    e.stopPropagation();
    document.dispatchEvent(new CustomEvent('song-menu', { detail: { song, anchor: e.currentTarget } }));
  });
  return el;
}

export function sectionGrid(songs, opts = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'grid';
  songs.slice(0, opts.limit || 12).forEach((s) => wrap.appendChild(songCard(s, { context: opts.context, compact: true })));
  return wrap;
}

export function songRows(songs, opts = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'rows';
  songs.forEach((s, i) => wrap.appendChild(rowCard(s, i, opts)));
  if (!songs.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-note';
    empty.textContent = opts.emptyText || 'Nothing here yet.';
    wrap.appendChild(empty);
  }
  return wrap;
}

export function artistChip(artist) {
  const el = document.createElement('div');
  el.className = 'card artist-card';
  el.innerHTML = `
    <div class="card-art round" style="--c1:${artist.colors[0]};--c2:${artist.colors[1]}">
      <img src="${artwork(artist.colors, { text: artist.name[0] })}" alt="" loading="lazy"/>
    </div>
    <div class="card-meta center"><span class="card-title">${esc(artist.name)}</span><span class="card-sub">Artist · ${esc(artist.genre)}</span></div>`;
  el.addEventListener('click', () => document.dispatchEvent(new CustomEvent('open-artist', { detail: artist })));
  return el;
}

export function albumCard(album) {
  const el = document.createElement('div');
  el.className = 'card song-card';
  const tracks = allSongs().filter((s) => s.album === album.title);
  el.innerHTML = `
    <div class="card-art" style="--c1:${album.colors[0]};--c2:${album.colors[1]}">
      <img src="${tracks[0] ? cover(tracks[0]) : artwork(album.colors)}" alt="" loading="lazy"/>
      <button class="card-play" aria-label="Play album"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></button>
    </div>
    <div class="card-meta"><span class="card-title">${esc(album.title)}</span><span class="card-sub">${esc(album.artist)} · ${tracks.length} tracks</span></div>`;
  el.querySelector('.card-play').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!tracks.length) { toast('This album has no playable tracks', 'warn'); return; }
    document.dispatchEvent(new CustomEvent('play-song', { detail: { song: tracks[0], context: tracks.map((t) => t.id) } }));
  });
  el.addEventListener('dblclick', () => document.dispatchEvent(new CustomEvent('play-song', { detail: { song: tracks[0], context: tracks.map((t) => t.id) } })));
  return el;
}

export function playlistCard(pl) {
  const el = document.createElement('div');
  el.className = 'card song-card';
  const colors = pl.colors || ['#a78bfa', '#e879f9'];
  const img = pl.coverData || artwork(colors);
  const songs = pl.songIds.map(songById).filter(Boolean);
  const total = songs.reduce((a, s) => a + s.duration, 0);
  el.innerHTML = `
    <div class="card-art" style="--c1:${colors[0]};--c2:${colors[1]}">
      <img src="${img}" alt="" loading="lazy"/>
      <button class="card-play" aria-label="Play playlist"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></button>
    </div>
    <div class="card-meta"><span class="card-title">${esc(pl.name)}</span><span class="card-sub">${songs.length} songs · ${fmtTime(total)}</span></div>`;
  el.querySelector('.card-play').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!songs.length) { toast('This playlist is empty', 'warn'); return; }
    document.dispatchEvent(new CustomEvent('play-song', { detail: { song: songs[0], context: pl.songIds.filter((id) => songById(id)) } }));
  });
  el.addEventListener('click', () => document.dispatchEvent(new CustomEvent('open-playlist', { detail: pl.id })));
  return el;
}

export function categoryCard(cat) {
  const el = document.createElement('div');
  el.className = 'category-card';
  el.style.setProperty('--c1', cat.colors[0]);
  el.style.setProperty('--c2', cat.colors[1]);
  el.innerHTML = `<span>${esc(cat.name)}</span><div class="cat-orb"></div>`;
  el.addEventListener('click', () => document.dispatchEvent(new CustomEvent('open-genre', { detail: cat })));
  return el;
}
