import './style.css';
import Chart from 'chart.js/auto';
import { gsap } from 'gsap';
window.Chart = Chart;
window.gsap = gsap;

import { state, load, save } from './library.js';
import { toast } from './ui.js';
import { loadJamendoCatalog } from './catalog.js';
import { authState, initAuth } from './auth.js';
import { initPlayerChrome } from './chrome.js';
import { initQueueUI, playSong } from './player.js';
import {
  navigate, registerView, renderHome, renderExplore, renderSearch, renderLibrary,
  renderLiked, renderRecent, renderAlbums, renderArtists, renderArtistDetail,
  renderPlaylists, renderPlaylistDetail, renderDownloads, renderGenreDetail, renderStats, renderSettings,
} from './views.js';
import { createPlaylist } from './views.js';
import { songContextMenu, closeMenus, confirmDialog, promptDialog } from './menus.js';
import { engine } from './audio-engine.js';
import { handleFiles } from './uploads.js';

load();

// ---------- loading screen ----------
const loader = document.createElement('div');
loader.className = 'loader-screen';
loader.innerHTML = `<div class="loader-logo"><span class="loader-ring"></span><span class="loader-note">♪</span></div><p>SONORA</p>`;
document.body.appendChild(loader);
setTimeout(() => loader.classList.add('done'), 1100);
setTimeout(() => loader.remove(), 1800);

// ---------- shell ----------
document.getElementById('app').innerHTML = `
<div class="shell">
  <aside class="sidebar left">
    <div class="brand"><span class="brand-mark">♪</span><span class="brand-name">SONORA</span></div>
    <nav class="nav">
      <p class="nav-label">Menu</p>
      <button class="nav-item active" data-nav="home"><span class="nav-ic">⌂</span>Home</button>
      <button class="nav-item" data-nav="explore"><span class="nav-ic">✦</span>Explore</button>
      <button class="nav-item" data-nav="search"><span class="nav-ic">⌕</span>Search</button>
      <p class="nav-label">Library</p>
      <button class="nav-item" data-nav="library"><span class="nav-ic">≡</span>My Library</button>
      <button class="nav-item" data-nav="liked"><span class="nav-ic">♥</span>Liked Songs</button>
      <button class="nav-item" data-nav="recent"><span class="nav-ic">↺</span>Recently Played</button>
      <button class="nav-item" data-nav="albums"><span class="nav-ic">◎</span>Albums</button>
      <button class="nav-item" data-nav="artists"><span class="nav-ic">◈</span>Artists</button>
      <button class="nav-item" data-nav="playlists"><span class="nav-ic">☰</span>Playlists</button>
      <button class="nav-item" data-nav="downloads"><span class="nav-ic">⇩</span>Local Files</button>
      <p class="nav-label">You</p>
      <button class="nav-item" data-nav="stats"><span class="nav-ic">◔</span>Listening Stats</button>
      <button class="nav-item" data-nav="settings"><span class="nav-ic">⚙</span>Settings</button>
      <button class="nav-item" data-nav="admin" id="admin-nav" style="display:none"><span class="nav-ic">◆</span>Admin</button>
    </nav>
    <div class="sidebar-foot">
      <div class="promo-card">
        <b>Build your library</b><span>Add audio files stored on your device.</span>
        <button class="btn small" id="promo-btn">Upload music</button>
      </div>
    </div>
  </aside>

  <main class="main-col">
    <header class="content-header">
      <button class="icon-btn mobile-menu" id="mobile-menu">≡</button>
      <div class="header-search">
        <input id="global-search" placeholder="What do you want to listen to?" autocomplete="off"/>
      </div>
      <div class="header-actions">
        <button class="icon-btn" data-theme-btn title="Toggle theme"><span id="theme-ic">☾</span></button>
        <div class="profile-chip" id="profile-chip"><span class="avatar"></span><span class="pc-name"></span></div>
      </div>
    </header>
    <div class="content" id="content">
      <div class="view active" data-view="home"></div>
      <div class="view" data-view="explore"></div>
      <div class="view" data-view="search"></div>
      <div class="view" data-view="library"></div>
      <div class="view" data-view="liked"></div>
      <div class="view" data-view="recent"></div>
      <div class="view" data-view="albums"></div>
      <div class="view" data-view="artists"></div>
      <div class="view" data-view="playlists"></div>
      <div class="view" data-view="downloads"></div>
      <div class="view" data-view="stats"></div>
      <div class="view" data-view="settings"></div>
      <div class="view" data-view="admin"></div>
      <div class="view" data-view="artist-detail"></div>
      <div class="view" data-view="playlist-detail"></div>
      <div class="view" data-view="genre-detail"></div>
    </div>
    <nav class="mobile-nav">
      <button data-mnav="home">⌂<span>Home</span></button>
      <button data-mnav="explore">✦<span>Explore</span></button>
      <button data-mnav="library">≡<span>Library</span></button>
      <button data-mnav="playlists">☰<span>Playlists</span></button>
      <button data-mnav="stats">◔<span>Stats</span></button>
    </nav>
  </main>

  <div class="sidebar-backdrop" id="sidebar-backdrop"></div>
</div>`;

// register views
document.querySelectorAll('.view').forEach((v) => registerView(v.dataset.view, v));
initPlayerChrome(document.getElementById('app'));

// profile chip
const updateProfileChip = () => {
  document.querySelector('.pc-name').textContent = authState.user
    ? (authState.profile?.display_name || state.profile.name)
    : 'Guest';
};
updateProfileChip();

// theme icon
const themeBtn = document.querySelector('[data-theme-btn]');
const syncTheme = () => {
  document.documentElement.dataset.theme = state.theme;
  document.getElementById('theme-ic').textContent = state.theme === 'dark' ? '☾' : '☀';
};
syncTheme();
document.addEventListener('theme-changed', syncTheme);
themeBtn.addEventListener('click', () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  save(); syncTheme();
});

// promo
document.getElementById('promo-btn').addEventListener('click', () => {
  navigate('library');
  document.getElementById('lib-file')?.click();
});

// navigation
document.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => {
  navigate(b.dataset.nav);
  document.querySelector('.sidebar.left').classList.remove('open');
  document.getElementById('sidebar-backdrop').classList.remove('show');
}));
document.querySelectorAll('[data-mnav]').forEach((b) => b.addEventListener('click', () => navigate(b.dataset.mnav)));
document.getElementById('mobile-menu').addEventListener('click', () => {
  document.querySelector('.sidebar.left').classList.toggle('open');
  document.getElementById('sidebar-backdrop').classList.toggle('show');
});
document.getElementById('sidebar-backdrop').addEventListener('click', () => {
  document.querySelector('.sidebar.left').classList.remove('open');
  document.getElementById('sidebar-backdrop').classList.remove('show');
});

// global search -> search view
const gs = document.getElementById('global-search');
gs.addEventListener('focus', () => { navigate('search'); });
gs.addEventListener('input', () => {
  if (activeViewCheck() !== 'search') navigate('search');
  const input = document.querySelector('#search-input');
  if (input) { input.value = gs.value; input.dispatchEvent(new Event('input')); }
});
function activeViewCheck() { return document.querySelector('.view.active') ? document.querySelector('.view.active').dataset.view : ''; }

// profile chip -> settings
document.getElementById('profile-chip').addEventListener('click', () => navigate('settings'));

// app events
document.addEventListener('play-song', (e) => {
  playSong(e.detail.song, e.detail.context);
});
document.addEventListener('song-menu', (e) => songContextMenu(e.detail.song, e.detail.anchor));
document.addEventListener('open-artist', (e) => renderArtistDetail(e.detail.name));
document.addEventListener('open-playlist', (e) => renderPlaylistDetail(e.detail));
document.addEventListener('open-genre', (e) => renderGenreDetail(e.detail.genre));
document.addEventListener('playlist-create', () => {
  promptDialog({ title: 'New Playlist', placeholder: 'Playlist name', onOk: (name) => {
    createPlaylist(name);
    toast('Created "' + name + '"');
  } });
});
document.addEventListener('confirm-dialog', (e) => confirmDialog(e.detail));
document.addEventListener('library-changed', () => {
  const active = document.querySelector('.view.active');
  if (!active) return;
  const v = active.dataset.view;
  if (['library', 'liked', 'recent', 'downloads', 'home'].includes(v)) navigate(v);
});
document.addEventListener('playlists-changed', () => {
  const active = document.querySelector('.view.active');
  if (active && ['playlists', 'home'].includes(active.dataset.view)) navigate(active.dataset.view);
});

// back navigation for detail views
document.addEventListener('view-changed', (e) => {
  const v = e.detail.view;
  const el = document.querySelector(`.view[data-view="${v}"]`);
  if (el && (v === 'artist-detail' || v === 'playlist-detail' || v === 'genre-detail')) {
    if (!el.querySelector('.back-btn')) {
      const back = document.createElement('button');
      back.className = 'icon-btn back-btn';
      back.innerHTML = '←';
      back.addEventListener('click', () => {
        const dest = v === 'playlist-detail' ? 'playlists' : 'explore';
        navigate(dest);
      });
      el.prepend(back);
    }
  }
});

// drag & drop uploads anywhere
document.addEventListener('dragover', (e) => { if (e.dataTransfer && e.dataTransfer.types.includes('Files')) { e.preventDefault(); document.body.classList.add('dragging'); } });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
document.addEventListener('drop', (e) => {
  if (e.dataTransfer && e.dataTransfer.files.length) {
    e.preventDefault();
    document.body.classList.remove('dragging');
    handleFiles(e.dataTransfer.files);
  }
});

// listening time tracker
setInterval(() => {
  if (playerIsPlaying()) { state.listeningSeconds += 5; save(); }
}, 5000);
function playerIsPlaying() {
  return engine.ctx && !engine.paused && (engine.mode === 'file' ? !engine.el.paused : true);
}

// keyboard shortcut help (settings)
window.addEventListener('load', () => { renderHome(); navigate('home'); });

loadJamendoCatalog().then(() => {
  document.dispatchEvent(new CustomEvent('catalog-loaded'));
}).catch((error) => {
  console.error('Could not load the licensed music catalog.', error);
  toast('Licensed music catalog unavailable. Local files are still playable.', 'warn');
  document.dispatchEvent(new CustomEvent('catalog-loaded'));
});

document.addEventListener('catalog-loaded', () => {
  const active = document.querySelector('.view.active');
  if (active && ['home', 'explore', 'search', 'library', 'liked', 'recent', 'albums', 'artists', 'playlists', 'downloads', 'stats'].includes(active.dataset.view)) {
    navigate(active.dataset.view);
  }
});

document.addEventListener('auth-changed', (e) => {
  updateProfileChip();
  document.getElementById('admin-nav').style.display = authState.role === 'admin' ? 'flex' : 'none';
  if (e.detail.missingUploads) toast(`${e.detail.missingUploads} local track${e.detail.missingUploads === 1 ? '' : 's'} could not be restored on this device`, 'warn');
  const active = document.querySelector('.view.active');
  if (active?.dataset.view === 'admin' && authState.role !== 'admin') navigate('settings');
  else if (active) navigate(active.dataset.view);
});

document.addEventListener('cloud-sync-error', () => toast('Cloud sync is unavailable; changes are saved on this device.', 'warn'));
document.addEventListener('profile-changed', updateProfileChip);

initAuth().catch((error) => {
  console.error('Could not initialize authentication.', error);
  toast('Authentication setup failed. Check Supabase configuration.', 'warn');
});

// notifications permission pre-warm
if ('mediaSession' in navigator) { /* handlers set on play */ }

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.warn('Could not register the app service worker.', error);
    });
  });
}
