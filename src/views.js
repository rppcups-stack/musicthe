import { COLORS, fmtTime } from './data.js';
import { state, allSongs, songById, cover, save, clearUserData, artistChip, albumCard, categoryCard, playlistCard, sectionGrid, songRows, songCard } from './library.js';
import { artwork, toast, esc } from './ui.js';
import { fileStore } from './storage.js';
import { catalogStatus } from './catalog.js';
import { authState, sendPasswordReset, signIn, signOut, signUp, supabaseConfigured, updateAccountProfile } from './auth.js';
import { deleteAdminTrack, listAdminTracks, listAdminUsers, saveAdminTrack, setUserRole } from './admin.js';

const views = {};
let activeView = 'home';
let activePlaylistId = null;
let activeArtist = null;
let activeGenre = null;
let searchQuery = '';
let librarySort = 'name';
let libraryGenre = '';
let libraryArtist = '';
let uploadFiles = [];

export function registerView(name, el) { views[name] = el; }

function setContent(name) {
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  const v = views[name];
  if (v) v.classList.add('active');
  activeView = name;
  document.querySelectorAll('[data-nav]').forEach((n) => n.classList.toggle('active', n.dataset.nav === name));
  document.querySelector('.content').scrollTop = 0;
  document.querySelector('.content-header').style.display = '';
  document.dispatchEvent(new CustomEvent('view-changed', { detail: { view: name } }));
}

export function navigate(name) {
  searchQuery = '';
  if (name === 'home') renderHome();
  else if (name === 'explore') renderExplore();
  else if (name === 'search') renderSearch();
  else if (name === 'library') renderLibrary();
  else if (name === 'playlists') renderPlaylists();
  else if (name === 'liked') renderLiked();
  else if (name === 'recent') renderRecent();
  else if (name === 'albums') renderAlbums();
  else if (name === 'artists') renderArtists();
  else if (name === 'downloads') renderDownloads();
  else if (name === 'stats') renderStats();
  else if (name === 'settings') renderSettings();
  else if (name === 'admin' && (!authState.user || authState.role !== 'admin')) {
    toast('Administrator access is required.', 'warn');
    name = 'settings';
    renderSettings();
  } else if (name === 'admin') renderAdmin();
  setContent(name);
}

export function renderCurrent() { navigate(activeView); }

// ---------- HOME ----------
export function renderHome() {
  const el = views.home;
  const songs = allSongs();
  const recent = state.history.map(songById).filter(Boolean).slice(0, 6);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  el.innerHTML = `
    <section class="sec"><h2>${greet}, ${esc(state.profile.name.split(' ')[0])}</h2>
      <div class="quick-grid">
        ${['Liked Songs|liked', 'Recently Played|recent', 'My Playlists|playlists', 'Made For You|explore'].map((s) => {
          const [label, target] = s.split('|');
          const colors = COLORS[(label.length * 3) % COLORS.length];
          return `<button class="quick-tile" data-goto="${target}"><span class="qt-art" style="--c1:${colors[0]};--c2:${colors[1]}"></span><span>${label}</span></button>`;
        }).join('')}
      </div>
    </section>
    <p class="catalog-note" data-catalog-note>${esc(catalogStatus.message)}</p>
    <section class="sec"><div class="sec-head"><h2>Trending Now</h2><button class="link-btn" data-goto="explore">Show all</button></div>
      <div id="home-trending"></div></section>
    <section class="sec"><div class="sec-head"><h2>Popular Artists</h2></div><div id="home-artists" class="grid"></div></section>
    <section class="sec"><div class="sec-head"><h2>Recommended Albums</h2></div><div id="home-albums" class="grid"></div></section>
    <section class="sec"><div class="sec-head"><h2>New Releases</h2></div><div id="home-new" class="grid"></div></section>
    ${recent.length ? `<section class="sec"><div class="sec-head"><h2>Recently Played</h2><button class="link-btn" data-goto="recent">Show all</button></div><div id="home-recent" class="grid"></div></section>` : ''}
    <section class="sec"><div class="sec-head"><h2>Music Categories</h2></div><div id="home-cats" class="cat-grid"></div></section>`;

  const trending = [...songs].sort((a, b) => b.plays - a.plays);
  const trendingWrap = songRows(trending.slice(0, 8), { context: trending.slice(0, 8).map((s) => s.id) });
  el.querySelector('#home-trending').replaceWith(trendingWrap);
  const artWrap = document.createElement('div');
  artWrap.className = 'grid';
  [...new Set(songs.map((s) => s.artist))].slice(0, 8).forEach((name) => {
    const s = songs.find((track) => track.artist === name);
    const ar = { id: s.artist, name: s.artist, colors: s.colors, genre: s.genre };
    artWrap.appendChild(artistChip(ar));
  });
  el.querySelector('#home-artists').replaceWith(artWrap);
  const albWrap = document.createElement('div');
  albWrap.className = 'grid';
  const albums = [...new Set(songs.map((s) => s.album))].slice(0, 6).map((t, i) => {
    const first = songs.find((s) => s.album === t);
    return { id: 'al' + i, title: t, artist: first.artist, colors: first.colors };
  });
  albums.forEach((a) => albWrap.appendChild(albumCard(a)));
  el.querySelector('#home-albums').replaceWith(albWrap);
  const newWrap = sectionGrid(songs.slice(-8).reverse(), { context: songs.map((s) => s.id) });
  el.querySelector('#home-new').replaceWith(newWrap);
  if (recent.length) {
    const recWrap = sectionGrid(recent, { context: state.history.slice(0, 20) });
    el.querySelector('#home-recent').replaceWith(recWrap);
  }
  const catWrap = document.createElement('div');
  catWrap.className = 'cat-grid';
  ['Chill', 'Lo-Fi', 'Pop', 'Electronic', 'Rock', 'Classical'].forEach((g, i) => {
    catWrap.appendChild(categoryCard({ name: g, genre: g, colors: COLORS[(i * 2) % COLORS.length] }));
  });
  el.querySelector('#home-cats').replaceWith(catWrap);

  el.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => navigate(b.dataset.goto)));
}

// ---------- EXPLORE ----------
export function renderExplore() {
  const el = views.explore;
  const songs = allSongs();
  const trending = [...songs].sort((a, b) => b.plays - a.plays);
  el.innerHTML = `
    <section class="sec"><h2>Explore</h2>
      <p class="catalog-note">${esc(catalogStatus.message)}</p>
      <div id="ex-cats" class="cat-grid large"></div></section>
    <section class="sec"><div class="sec-head"><h2>Trending Music</h2></div><div id="ex-trend"></div></section>
    <section class="sec"><div class="sec-head"><h2>Popular Songs</h2></div><div id="ex-pop"></div></section>
    <section class="sec"><div class="sec-head"><h2>Top Albums</h2></div><div id="ex-albums" class="grid"></div></section>
    <section class="sec"><div class="sec-head"><h2>Featured Artists</h2></div><div id="ex-artists" class="grid"></div></section>`;
  const catWrap = document.createElement('div');
  catWrap.className = 'cat-grid large';
  const cats = ['Chill', 'Workout', 'Focus', 'Romantic', 'Electronic', 'Classical', 'Hip-Hop', 'Pop', 'Rock', 'Lo-Fi', 'Instrumental', 'Jazz'];
  cats.forEach((c, i) => catWrap.appendChild(categoryCard({ name: c, genre: c, colors: COLORS[(i * 2 + 1) % COLORS.length] })));
  el.querySelector('#ex-cats').replaceWith(catWrap);
  el.querySelector('#ex-trend').replaceWith(songRows(trending.slice(0, 6), { context: trending.map((s) => s.id) }));
  el.querySelector('#ex-pop').replaceWith(songRows([...songs].sort((a, b) => (state.playCounts[b.id] || 0) - (state.playCounts[a.id] || 0)).slice(0, 6), { context: songs.map((s) => s.id) }));
  const albWrap = document.createElement('div');
  albWrap.className = 'grid';
  [...new Set(songs.map((s) => s.album))].forEach((t) => {
    const first = songs.find((s) => s.album === t);
    albWrap.appendChild(albumCard({ id: t, title: t, artist: first.artist, colors: first.colors }));
  });
  el.querySelector('#ex-albums').replaceWith(albWrap);
  const artWrap = document.createElement('div');
  artWrap.className = 'grid';
  [...new Set(songs.map((s) => s.artist))].forEach((n) => {
    const s = songs.find((x) => x.artist === n);
    artWrap.appendChild(artistChip({ id: n, name: n, colors: s.colors, genre: s.genre }));
  });
  el.querySelector('#ex-artists').replaceWith(artWrap);
}

// ---------- SEARCH ----------
export function renderSearch() {
  const el = views.search;
  const q = searchQuery.trim().toLowerCase();
  const songs = allSongs();
  const results = q ? songs.filter((s) => (s.title + ' ' + s.artist + ' ' + s.album + ' ' + s.genre).toLowerCase().includes(q)) : [];
  const sugg = q ? songs.filter((s) => s.title.toLowerCase().startsWith(q)).slice(0, 5) : [];
  el.innerHTML = `
    <section class="sec"><h2>Search</h2>
      <div class="search-hero">
        <input id="search-input" type="text" placeholder="Songs, artists, albums, genres…" value="${esc(searchQuery)}" autocomplete="off"/>
        <div id="search-sugg" class="sugg-panel"></div>
      </div>
      <div id="search-chips" class="chip-row">
        ${['Chill', 'Lo-Fi', 'Pop', 'Electronic', 'Rock', 'Jazz'].map((g) => `<button class="chip" data-q="${g}">${g}</button>`).join('')}
      </div>
    </section>
    <div id="search-results"></div>`;
  const input = el.querySelector('#search-input');
  const suggPanel = el.querySelector('#search-sugg');
  const resultsHost = el.querySelector('#search-results');
  const doSearch = () => {
    searchQuery = input.value;
    if (!searchQuery.trim()) { suggPanel.classList.remove('open'); resultsHost.innerHTML = ''; return; }
    const res = allSongs().filter((s) => (s.title + ' ' + s.artist + ' ' + s.album + ' ' + s.genre).toLowerCase().includes(searchQuery.trim().toLowerCase()));
    suggPanel.innerHTML = res.slice(0, 6).map((s) => `<button class="sugg-item" data-id="${s.id}"><img src="${cover(s)}" alt=""/><span>${esc(s.title)} <em>${esc(s.artist)}</em></span></button>`).join('');
    suggPanel.classList.add('open');
    resultsHost.innerHTML = '';
    if (res.length) {
      const sec = document.createElement('section');
      sec.className = 'sec';
      sec.innerHTML = `<h2>${res.length} results for "${esc(searchQuery)}"</h2>`;
      sec.appendChild(songRows(res, { context: res.map((s) => s.id) }));
      resultsHost.appendChild(sec);
      const g = sectionGrid(res.slice(0, 6));
      resultsHost.appendChild(g);
    } else {
      resultsHost.innerHTML = `<p class="empty-note">No results for "${esc(searchQuery)}".</p>`;
    }
    suggPanel.querySelectorAll('.sugg-item').forEach((b) => b.addEventListener('click', () => {
      const s = songById(b.dataset.id);
      document.dispatchEvent(new CustomEvent('play-song', { detail: { song: s, context: res.map((x) => x.id) } }));
    }));
  };
  input.addEventListener('input', doSearch);
  input.addEventListener('focus', () => { if (searchQuery) suggPanel.classList.add('open'); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') suggPanel.classList.remove('open'); });
  el.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => { input.value = c.dataset.q; doSearch(); }));
  document.addEventListener('click', (e) => { if (!e.target.closest('.search-hero')) suggPanel.classList.remove('open'); }, { once: true });
  if (q) { doSearch(); }
}

// ---------- LIBRARY ----------
export function renderLibrary() {
  const el = views.library;
  let songs = allSongs();
  if (libraryGenre) songs = songs.filter((s) => s.genre === libraryGenre);
  if (libraryArtist) songs = songs.filter((s) => s.artist === libraryArtist);
  if (librarySort === 'name') songs.sort((a, b) => a.title.localeCompare(b.title));
  else if (librarySort === 'recent') songs.reverse();
  else if (librarySort === 'duration') songs.sort((a, b) => b.duration - a.duration);
  else if (librarySort === 'plays') songs.sort((a, b) => (state.playCounts[b.id] || 0) - (state.playCounts[a.id] || 0));
  const artists = [...new Set(allSongs().map((s) => s.artist))];
  const genres = [...new Set(allSongs().map((s) => s.genre))];
  el.innerHTML = `
    <section class="sec"><div class="sec-head"><h2>My Library</h2>
      <div class="filter-row">
        <select id="lib-sort" class="select">
          <option value="name">Sort: Name</option><option value="recent">Sort: Recently Added</option>
          <option value="duration">Sort: Duration</option><option value="plays">Sort: Most Played</option>
        </select>
        <select id="lib-genre" class="select"><option value="">All Genres</option>${genres.map((g) => `<option ${g === libraryGenre ? 'selected' : ''}>${g}</option>`).join('')}</select>
        <select id="lib-artist" class="select"><option value="">All Artists</option>${artists.map((a) => `<option ${a === libraryArtist ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>
        <button class="btn" id="lib-upload">Upload Music</button>
        <input type="file" id="lib-file" accept="audio/*" multiple hidden/>
      </div></div>
      <div id="lib-tabs" class="chip-row">
        ${['All Songs', 'Recently Added', 'Most Played'].map((t, i) => `<button class="chip ${i === 0 ? 'active' : ''}" data-tab="${i}">${t}</button>`).join('')}
      </div>
      <div id="lib-list"></div></section>`;
  const sortSel = el.querySelector('#lib-sort'); sortSel.value = librarySort;
  sortSel.addEventListener('change', () => { librarySort = sortSel.value; renderLibrary(); });
  el.querySelector('#lib-genre').addEventListener('change', (e) => { libraryGenre = e.target.value; renderLibrary(); });
  el.querySelector('#lib-artist').addEventListener('change', (e) => { libraryArtist = e.target.value; renderLibrary(); });
  el.querySelectorAll('[data-tab]').forEach((t) => t.addEventListener('click', () => {
    el.querySelectorAll('[data-tab]').forEach((x) => x.classList.remove('active'));
    t.classList.add('active');
    const tab = +t.dataset.tab;
    let list = allSongs();
    if (tab === 1) list = state.history.map(songById).filter(Boolean);
    if (tab === 2) list = list.slice().sort((a, b) => (state.playCounts[b.id] || 0) - (state.playCounts[a.id] || 0));
    const host = el.querySelector('#lib-list');
    host.innerHTML = '';
    host.appendChild(songRows(list, { context: list.map((s) => s.id) }));
  }));
  const host = el.querySelector('#lib-list');
  host.appendChild(songRows(songs, { context: songs.map((s) => s.id) }));
  const fileInput = el.querySelector('#lib-file');
  el.querySelector('#lib-upload').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => { handleFiles(fileInput.files); });
}

export async function handleFiles(fileList) {
  const { addUploads } = await import('./uploads.js');
  addUploads(fileList);
}

// ---------- LIKED ----------
export function renderLiked() {
  const el = views.liked;
  const songs = state.liked.map(songById).filter(Boolean);
  el.innerHTML = `<section class="sec hero-sec" style="--c1:#a78bfa;--c2:#e879f9">
    <div class="hero-art"><img src="${artwork(['#a78bfa', '#e879f9'])}" alt=""/></div>
    <div><p class="hero-kind">Playlist</p><h1>Liked Songs</h1><p class="hero-sub">${songs.length} songs · ${fmtTime(songs.reduce((a, s) => a + s.duration, 0))}</p>
    <div class="hero-actions"><button class="btn play-btn" id="liked-play" ${songs.length ? '' : 'disabled'}>Play</button>
    <button class="btn ghost" id="liked-shuffle" ${songs.length ? '' : 'disabled'}>Shuffle</button></div></div></section>
    <div id="liked-list"></div>`;
  const host = el.querySelector('#liked-list');
  host.appendChild(songRows(songs, { context: songs.map((s) => s.id), emptyText: 'Songs you like will appear here. Tap the heart on any track.' }));
  const play = (shuf) => {
    if (!songs.length) return;
    const list = shuf ? songs.slice().sort(() => Math.random() - 0.5) : songs;
    document.dispatchEvent(new CustomEvent('play-song', { detail: { song: list[0], context: list.map((s) => s.id) } }));
  };
  el.querySelector('#liked-play').addEventListener('click', () => play(false));
  el.querySelector('#liked-shuffle').addEventListener('click', () => play(true));
}

// ---------- RECENT ----------
export function renderRecent() {
  const el = views.recent;
  const songs = state.history.map(songById).filter(Boolean);
  el.innerHTML = `<section class="sec"><h2>Recently Played</h2><div id="recent-list"></div></section>`;
  el.querySelector('#recent-list').replaceWith(songRows(songs, { emptyText: 'Play something and it will show up here.' }));
}

// ---------- ALBUMS / ARTISTS ----------
export function renderAlbums() {
  const el = views.albums;
  el.innerHTML = `<section class="sec"><h2>Albums</h2><div id="albums-grid" class="grid"></div></section>`;
  const wrap = document.createElement('div');
  wrap.className = 'grid';
  const songs = allSongs();
  [...new Set(songs.map((s) => s.album))].forEach((t) => {
    const first = songs.find((s) => s.album === t);
    wrap.appendChild(albumCard({ id: t, title: t, artist: first.artist, colors: first.colors }));
  });
  if (!songs.length) wrap.innerHTML = '<p class="empty-note">Albums appear here when the licensed catalog or your local library has tracks.</p>';
  el.querySelector('#albums-grid').replaceWith(wrap);
}

export function renderArtists() {
  const el = views.artists;
  el.innerHTML = `<section class="sec"><h2>Artists</h2><div id="artists-grid" class="grid"></div></section>`;
  const wrap = document.createElement('div');
  wrap.className = 'grid';
  const songs = allSongs();
  [...new Set(songs.map((s) => s.artist))].forEach((n) => {
    const s = songs.find((x) => x.artist === n);
    wrap.appendChild(artistChip({ id: n, name: n, colors: s.colors, genre: s.genre }));
  });
  if (!songs.length) wrap.innerHTML = '<p class="empty-note">Artists appear here when tracks are available.</p>';
  el.querySelector('#artists-grid').replaceWith(wrap);
}

export function renderArtistDetail(artistName) {
  const el = views['artist-detail'];
  const songs = allSongs().filter((s) => s.artist === artistName);
  const sample = songs[0] || { colors: COLORS[0], genre: 'No tracks yet' };
  el.innerHTML = `<section class="sec hero-sec" style="--c1:${sample.colors[0]};--c2:${sample.colors[1]}">
    <div class="hero-art round"><img src="${artwork(sample.colors, { text: artistName[0] })}" alt=""/></div>
    <div><p class="hero-kind">Artist</p><h1>${esc(artistName)}</h1><p class="hero-sub">${songs.length} songs · ${esc(sample.genre)}</p>
    <div class="hero-actions"><button class="btn play-btn" id="ar-play">Play</button><button class="btn ghost" id="ar-shuffle">Shuffle</button></div></div></section>
    <div id="ar-list"></div>`;
  const ids = songs.map((s) => s.id);
  el.querySelector('#ar-list').replaceWith(songRows(songs, { context: ids }));
  el.querySelector('#ar-play').addEventListener('click', () => document.dispatchEvent(new CustomEvent('play-song', { detail: { song: songs[0], context: ids } })));
  el.querySelector('#ar-shuffle').addEventListener('click', () => {
    const sh = songs.slice().sort(() => Math.random() - 0.5);
    document.dispatchEvent(new CustomEvent('play-song', { detail: { song: sh[0], context: sh.map((s) => s.id) } }));
  });
  setContent('artist-detail');
}

// ---------- PLAYLISTS ----------
export function renderPlaylists() {
  const el = views.playlists;
  el.innerHTML = `<section class="sec"><div class="sec-head"><h2>Your Playlists</h2><button class="btn" id="pl-new">+ New Playlist</button></div>
    <div id="pl-grid" class="grid"></div></section>`;
  const wrap = document.createElement('div');
  wrap.className = 'grid';
  state.playlists.forEach((pl) => wrap.appendChild(playlistCard(pl)));
  if (!state.playlists.length) wrap.innerHTML = '<p class="empty-note">No playlists yet. Create your first one.</p>';
  el.querySelector('#pl-grid').replaceWith(wrap);
  el.querySelector('#pl-new').addEventListener('click', () => document.dispatchEvent(new CustomEvent('playlist-create')));
}

export function createPlaylist(name) {
  const pl = { id: 'pl' + Date.now(), name, desc: '', colors: COLORS[state.playlists.length % COLORS.length], songIds: [], coverData: null };
  state.playlists.unshift(pl);
  save();
  document.dispatchEvent(new CustomEvent('playlists-changed'));
  return pl;
}

export function renderPlaylistDetail(id) {
  const pl = state.playlists.find((p) => p.id === id);
  if (!pl) { navigate('playlists'); return; }
  const validIds = pl.songIds.filter((songId) => songById(songId));
  if (validIds.length !== pl.songIds.length) {
    pl.songIds = validIds;
    save();
  }
  activePlaylistId = id;
  const el = views['playlist-detail'];
  const songs = pl.songIds.map(songById).filter(Boolean);
  const total = songs.reduce((a, s) => a + s.duration, 0);
  el.innerHTML = `
    <section class="sec hero-sec" style="--c1:${pl.colors[0]};--c2:${pl.colors[1]}">
      <div class="hero-art" id="pld-art">${pl.coverData ? `<img src="${pl.coverData}" alt=""/>` : `<img src="${artwork(pl.colors, { text: pl.name[0] })}" alt=""/>`}</div>
      <div><p class="hero-kind">Playlist</p><h1 contenteditable id="pld-name">${esc(pl.name)}</h1>
      <p class="hero-sub" contenteditable id="pld-desc">${esc(pl.desc || 'Add a description…')}</p>
      <p class="hero-sub">${songs.length} songs · ${fmtTime(total)}</p>
      <div class="hero-actions">
        <button class="btn play-btn" id="pld-play" ${songs.length ? '' : 'disabled'}>Play</button>
        <button class="btn ghost" id="pld-shuffle" ${songs.length ? '' : 'disabled'}>Shuffle</button>
        <button class="btn ghost" id="pld-cover">Change Cover</button>
        <button class="btn ghost" id="pld-add">Add Songs</button>
        <button class="btn danger" id="pld-delete">Delete</button>
      </div>
      <input type="file" id="pld-cover-file" accept="image/*" hidden/>
      </div></section>
    <div id="pld-list"></div>
    <div id="pld-adder" class="adder-panel hidden"><h3>Add songs</h3><div id="pld-adder-list"></div></div>`;
  const ids = pl.songIds.filter((x) => songById(x));
  el.querySelector('#pld-list').replaceWith(songRows(songs, { context: ids, emptyText: 'No songs yet — use "Add Songs".' }));
  const playCtx = (shuf) => {
    const list = shuf ? songs.slice().sort(() => Math.random() - 0.5) : songs;
    document.dispatchEvent(new CustomEvent('play-song', { detail: { song: list[0], context: list.map((s) => s.id) } }));
  };
  el.querySelector('#pld-play').addEventListener('click', () => playCtx(false));
  el.querySelector('#pld-shuffle').addEventListener('click', () => playCtx(true));
  el.querySelector('#pld-name').addEventListener('blur', (e) => {
    const v = e.target.textContent.trim();
    if (v) { pl.name = v; save(); document.dispatchEvent(new CustomEvent('playlists-changed')); }
  });
  el.querySelector('#pld-desc').addEventListener('blur', (e) => { pl.desc = e.target.textContent.trim(); save(); });
  el.querySelector('#pld-cover').addEventListener('click', () => el.querySelector('#pld-cover-file').click());
  el.querySelector('#pld-cover-file').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = 300;
        c.getContext('2d').drawImage(img, 0, 0, 300, 300);
        pl.coverData = c.toDataURL('image/jpeg', 0.8);
        save(); renderPlaylistDetail(id);
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
  });
  el.querySelector('#pld-add').addEventListener('click', () => {
    const panel = el.querySelector('#pld-adder');
    panel.classList.toggle('hidden');
    if (panel.classList.contains('hidden')) return;
    const list = panel.querySelector('#pld-adder-list');
    list.innerHTML = '';
    allSongs().filter((s) => !pl.songIds.includes(s.id)).forEach((s) => {
      const row = document.createElement('button');
      row.className = 'adder-row';
      row.innerHTML = `<img src="${cover(s)}" alt=""/><span>${esc(s.title)} <em>${esc(s.artist)}</em></span><b>+</b>`;
      row.addEventListener('click', () => { pl.songIds.push(s.id); save(); renderPlaylistDetail(id); toast('Added to ' + pl.name); });
      list.appendChild(row);
    });
    if (!list.children.length) list.innerHTML = '<p class="empty-note">All songs already added.</p>';
  });
  el.querySelector('#pld-delete').addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('confirm-dialog', { detail: {
      title: 'Delete playlist', message: `Delete "${pl.name}"? This cannot be undone.`,
      onYes: () => { state.playlists = state.playlists.filter((p) => p.id !== id); save(); document.dispatchEvent(new CustomEvent('playlists-changed')); navigate('playlists'); toast('Playlist deleted'); },
    } }));
  });
  // drag-reorder
  const rows = el.querySelectorAll('.row');
  rows.forEach((row, i) => {
    const remove = document.createElement('button');
    remove.className = 'icon-btn';
    remove.type = 'button';
    remove.title = 'Remove from playlist';
    remove.setAttribute('aria-label', 'Remove from playlist');
    remove.textContent = '×';
    remove.addEventListener('click', (e) => {
      e.stopPropagation();
      if (i >= pl.songIds.length) return;
      pl.songIds.splice(i, 1);
      save();
      renderPlaylistDetail(id);
      toast('Removed from ' + pl.name);
    });
    row.querySelector('.row-actions').appendChild(remove);
    row.draggable = true;
    row.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plindex', String(i)));
    row.addEventListener('dragover', (e) => e.preventDefault());
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      const from = parseInt(e.dataTransfer.getData('text/plindex'), 10);
      if (isNaN(from) || from === i) return;
      const [m] = pl.songIds.splice(from, 1);
      pl.songIds.splice(i, 0, m);
      save(); renderPlaylistDetail(id);
    });
  });
  setContent('playlist-detail');
}

// ---------- DOWNLOADS (uploads) ----------
export function renderDownloads() {
  const el = views.downloads;
  el.innerHTML = `<section class="sec"><div class="sec-head"><h2>Local Files</h2><button class="btn" id="dl-upload">Upload Music</button><input type="file" id="dl-file" accept="audio/*" multiple hidden/></div>
    <div class="dropzone" id="dl-drop"><p>Drag & drop audio files here<br/><span>MP3, WAV, OGG — stored locally on your device</span></p></div>
    <div id="dl-list"></div></section>`;
  el.querySelector('#dl-list').replaceWith(songRows(state.uploads.filter((song) => song && typeof song === 'object'), { emptyText: 'No uploaded music yet.' }));
  const fileInput = el.querySelector('#dl-file');
  el.querySelector('#dl-upload').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => handleFiles(fileInput.files));
  const dz = el.querySelector('#dl-drop');
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); handleFiles(e.dataTransfer.files); });
}

export function renderGenreDetail(genre) {
  const el = views['genre-detail'];
  const songs = allSongs().filter((s) => s.genre === genre);
  el.innerHTML = `<section class="sec"><h2>${esc(genre)}</h2><div id="g-list"></div></section>`;
  el.querySelector('#g-list').replaceWith(songRows(songs, { context: songs.map((s) => s.id), emptyText: 'No songs in this category yet.' }));
  setContent('genre-detail');
}

// ---------- STATS ----------
export function renderStats() {
  const el = views.stats;
  el.innerHTML = `<section class="sec"><h2>Listening Analytics</h2>
    <div class="stats-cards" id="st-cards"></div>
    <div class="charts-grid">
      <div class="chart-box"><h3>Weekly Activity</h3><canvas id="ch-week"></canvas></div>
      <div class="chart-box"><h3>Monthly Activity</h3><canvas id="ch-month"></canvas></div>
      <div class="chart-box"><h3>Top Genres</h3><canvas id="ch-genre"></canvas></div>
      <div class="chart-box"><h3>Most Played Artists</h3><canvas id="ch-artist"></canvas></div>
    </div>
    <div class="sec-head"><h3>Top 10 Songs</h3></div><div id="st-top"></div></section>`;
  const cards = [
    ['Listening Time', fmtTime(state.listeningSeconds).replace(':', 'm ') + 's'],
    ['Songs Played', Object.values(state.playCounts).reduce((a, b) => a + b, 0).toLocaleString()],
    ['Liked Songs', state.liked.length],
    ['Playlists', state.playlists.length],
  ];
  el.querySelector('#st-cards').innerHTML = cards.map(([l, v]) => `<div class="stat-card"><b>${v}</b><span>${l}</span></div>`).join('');
  const Chart = window.Chart;
  if (Chart) {
    const css = getComputedStyle(document.documentElement);
    const grid = css.getPropertyValue('--border').trim() || '#29293A';
    const text = css.getPropertyValue('--text2').trim() || '#A1A1B5';
    const accent = css.getPropertyValue('--accent').trim() || '#A78BFA';
    Chart.defaults.color = text; Chart.defaults.borderColor = grid;
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const dates = Array.from({ length: 7 }, (_, i) => new Date(midnight.getTime() - (6 - i) * 86400000));
    const dayKey = (date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    const events = state.playEvents || [];
    const week = dates.map((date) => events.filter((event) => dayKey(new Date(event.at)) === dayKey(date)).length);
    const days = dates.map((date) => date.toLocaleDateString(undefined, { weekday: 'short' }));
    const fourWeeksAgo = new Date(midnight.getTime() - 27 * 86400000);
    const month = Array.from({ length: 4 }, (_, index) => events.filter((event) => {
      const time = new Date(event.at).getTime();
      const start = fourWeeksAgo.getTime() + index * 7 * 86400000;
      return time >= start && time < start + 7 * 86400000;
    }).length);
    new Chart(el.querySelector('#ch-week'), { type: 'line', data: { labels: days, datasets: [{ data: week, borderColor: accent, backgroundColor: accent + '33', fill: true, tension: 0.4 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } } });
    new Chart(el.querySelector('#ch-month'), { type: 'bar', data: { labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'], datasets: [{ data: month, backgroundColor: accent + '99', borderRadius: 8 }] }, options: { plugins: { legend: { display: false } } } });
    const genreCounts = {};
    allSongs().forEach((s) => { genreCounts[s.genre] = (genreCounts[s.genre] || 0) + (state.playCounts[s.id] || 0); });
    const gLabels = Object.entries(genreCounts).filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([genre]) => genre);
    new Chart(el.querySelector('#ch-genre'), { type: 'doughnut', data: { labels: gLabels, datasets: [{ data: gLabels.map((g) => genreCounts[g]), backgroundColor: ['#A78BFA', '#C084FC', '#E879F9', '#35C98A', '#38BDF8', '#F59E0B'] }] }, options: { plugins: { legend: { position: 'right' } } } });
    const artCounts = {};
    allSongs().forEach((s) => { artCounts[s.artist] = (artCounts[s.artist] || 0) + (state.playCounts[s.id] || 0); });
    const aLabels = Object.entries(artCounts).filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
    new Chart(el.querySelector('#ch-artist'), { type: 'bar', data: { labels: aLabels.map((a) => a[0]), datasets: [{ data: aLabels.map((a) => a[1]), backgroundColor: accent + 'cc', borderRadius: 6 }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } });
  }
  const top = Object.entries(state.playCounts).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id]) => songById(id)).filter(Boolean);
  el.querySelector('#st-top').replaceWith(songRows(top, { emptyText: 'Play some music to build your stats.' }));
}

// ---------- SETTINGS ----------
export function renderSettings() {
  const el = views.settings;
  const accountCard = !supabaseConfigured
    ? `<div class="set-card"><h3>Account</h3><p>Configure Supabase URL and publishable key in <code>.env</code>, then run <code>supabase/schema.sql</code>.</p></div>`
    : authState.user
      ? `<div class="set-card"><h3>Account</h3><p>Signed in as <b>${esc(authState.user.email || '')}</b></p><p>Role: ${esc(authState.role)}</p>
        <div class="chip-row"><button class="btn ghost" id="auth-signout">Sign out</button>${authState.role === 'admin' ? '<button class="btn" id="open-admin">Admin dashboard</button>' : ''}</div></div>`
      : `<div class="set-card"><h3>Account</h3>
        <label for="auth-name">Display name (for sign up)</label><input id="auth-name" autocomplete="name" placeholder="Your name"/>
        <label for="auth-email">Email</label><input id="auth-email" type="email" autocomplete="email" required/>
        <label for="auth-password">Password</label><input id="auth-password" type="password" autocomplete="current-password" minlength="8"/>
        <div class="chip-row"><button class="btn" id="auth-signin">Sign in</button><button class="btn ghost" id="auth-signup">Create account</button><button class="link-btn" id="auth-reset">Forgot password?</button></div></div>`;
  el.innerHTML = `<section class="sec"><h2>Settings</h2>
    <div class="settings-grid">
      ${accountCard}
      <div class="set-card"><h3>Profile</h3>
        <label>Username</label><input id="set-name" value="${esc(state.profile.name)}"/>
        <label>Email</label><input id="set-email" value="${esc(state.profile.email)}" ${authState.user ? 'readonly' : ''}/>
      </div>
      <div class="set-card"><h3>Appearance</h3>
        <label>Theme</label>
        <div class="chip-row">
          <button class="chip ${state.theme === 'dark' ? 'active' : ''}" data-theme="dark">Dark</button>
          <button class="chip ${state.theme === 'light' ? 'active' : ''}" data-theme="light">Light</button>
        </div>
      </div>
      <div class="set-card"><h3>Playback</h3>
        <label class="check"><input type="checkbox" id="set-autoplay" ${state.autoplay ? 'checked' : ''}/> Autoplay next song</label>
        <p>Crossfade is unavailable for this single-stream player.</p>
        <label>Playback speed</label>
        <div class="chip-row" id="set-speed">
          ${[0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => `<button class="chip ${state.speed === v ? 'active' : ''}" data-speed="${v}">${v}×</button>`).join('')}
        </div>
      </div>
      <div class="set-card"><h3>Notifications</h3>
        <label class="check"><input type="checkbox" id="set-notif" ${state.notif ? 'checked' : ''}/> Desktop notifications on track change</label>
      </div>
      <div class="set-card danger-zone"><h3>Data</h3>
        <button class="btn danger" id="set-reset">Reset all data</button>
      </div>
    </div></section>`;
  el.querySelector('#set-name').addEventListener('change', async (e) => {
    const name = e.target.value.trim() || 'Listener';
    try {
      if (authState.user) await updateAccountProfile(name);
      state.profile.name = name;
      save();
      document.dispatchEvent(new CustomEvent('profile-changed'));
      toast('Profile saved');
    } catch (error) {
      toast(error.message || 'Could not save profile', 'warn');
    }
  });
  el.querySelector('#set-email').addEventListener('change', (e) => { state.profile.email = e.target.value; save(); });
  el.querySelector('#auth-signin')?.addEventListener('click', async () => {
    try {
      const { error } = await signIn(el.querySelector('#auth-email').value.trim(), el.querySelector('#auth-password').value);
      if (error) throw error;
      toast('Signed in');
    } catch (error) {
      toast(error.message || 'Sign in failed', 'warn');
    }
  });
  el.querySelector('#auth-signup')?.addEventListener('click', async () => {
    const name = el.querySelector('#auth-name').value.trim();
    const email = el.querySelector('#auth-email').value.trim();
    const password = el.querySelector('#auth-password').value;
    if (!name || !email || password.length < 8) {
      toast('Enter your name, a valid email, and a password of at least 8 characters.', 'warn');
      return;
    }
    try {
      const { data, error } = await signUp(email, password, name);
      if (error) throw error;
      toast(data.session ? 'Account created' : 'Account created. Check your email to confirm it.');
    } catch (error) {
      toast(error.message || 'Account creation failed', 'warn');
    }
  });
  el.querySelector('#auth-reset')?.addEventListener('click', async () => {
    const email = el.querySelector('#auth-email').value.trim();
    if (!email) { toast('Enter your account email first.', 'warn'); return; }
    try {
      await sendPasswordReset(email);
      toast('Password reset instructions sent');
    } catch (error) {
      toast(error.message || 'Could not send reset email', 'warn');
    }
  });
  el.querySelector('#auth-signout')?.addEventListener('click', async () => {
    try { await signOut(); toast('Signed out'); }
    catch (error) { toast(error.message || 'Sign out failed', 'warn'); }
  });
  el.querySelector('#open-admin')?.addEventListener('click', () => navigate('admin'));
  el.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => {
    state.theme = b.dataset.theme; save();
    document.documentElement.dataset.theme = state.theme;
    document.dispatchEvent(new CustomEvent('theme-changed'));
    renderSettings();
  }));
  el.querySelector('#set-autoplay').addEventListener('change', (e) => { state.autoplay = e.target.checked; save(); });
  el.querySelectorAll('[data-speed]').forEach((b) => b.addEventListener('click', () => {
    state.speed = parseFloat(b.dataset.speed); save();
    import('./audio-engine.js').then(({ engine }) => engine.setSpeed(state.speed));
    renderSettings();
  }));
  el.querySelector('#set-notif').addEventListener('change', (e) => {
    if (e.target.checked && 'Notification' in window) {
      Notification.requestPermission().then((p) => { state.notif = p === 'granted'; save(); renderSettings(); });
    } else { state.notif = false; save(); }
  });
  el.querySelector('#set-reset').addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('confirm-dialog', { detail: {
      title: 'Reset all data', message: 'This clears likes, playlists, history and uploads on this device.',
      onYes: async () => {
        try {
          await clearUserData();
          await Promise.all(state.uploads.filter((song) => song.uploadId).map((song) => fileStore.delete(song.uploadId)));
          localStorage.removeItem('sonora-state');
          location.reload();
        } catch (error) {
          console.error('Could not clear local music files.', error);
          toast('Could not clear local files', 'warn');
        }
      },
    } }));
  });
}

export async function renderAdmin() {
  const el = views.admin;
  if (!authState.user || authState.role !== 'admin') {
    toast('Administrator access is required.', 'warn');
    navigate('settings');
    return;
  }

  el.innerHTML = `<section class="sec">
    <div class="sec-head"><div><h2>Admin dashboard</h2><p class="card-sub">Catalog management and account roles are enforced by Supabase RLS.</p></div></div>
    <div class="stats-cards" id="admin-stats"></div>
    <div class="admin-grid">
      <div class="set-card"><h3 id="admin-form-title">Add a licensed track</h3>
        <form id="admin-track-form" class="admin-form">
          <input type="hidden" name="id"/>
          <label>Title</label><input name="title" required maxlength="200"/>
          <label>Artist</label><input name="artist" required maxlength="200"/>
          <label>Album</label><input name="album" maxlength="200"/>
          <label>Language</label><input name="language" maxlength="80" placeholder="Unknown if unavailable"/>
          <label>Genre</label><input name="genre" required maxlength="80"/>
          <label>Duration (seconds)</label><input name="duration_seconds" type="number" min="1" step="1" required/>
          <label>Cover artwork URL</label><input name="cover_url" type="url" placeholder="https://…"/>
          <label>Playable audio URL</label><input name="audio_url" type="url" required placeholder="HTTPS stream URL"/>
          <label>License URL (CC BY or CC BY-SA)</label><input name="license_url" type="url" required placeholder="https://creativecommons.org/licenses/by/…"/>
          <label class="check"><input name="active" type="checkbox" checked/> Visible in catalog</label>
          <div class="chip-row"><button class="btn" type="submit">Save track</button><button class="btn ghost" type="button" id="admin-form-reset">Clear</button></div>
        </form>
      </div>
      <div class="set-card"><h3>Catalog tracks</h3><div id="admin-tracks" class="admin-list"></div></div>
      <div class="set-card"><h3>User accounts</h3><div id="admin-users" class="admin-list"></div></div>
    </div>
  </section>`;

  const form = el.querySelector('#admin-track-form');
  const tracksHost = el.querySelector('#admin-tracks');
  const usersHost = el.querySelector('#admin-users');
  const resetForm = () => {
    form.reset();
    form.elements.id.value = '';
    form.elements.active.checked = true;
    el.querySelector('#admin-form-title').textContent = 'Add a licensed track';
  };
  el.querySelector('#admin-form-reset').addEventListener('click', resetForm);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    try {
      await saveAdminTrack({
        title: data.get('title'),
        artist: data.get('artist'),
        album: data.get('album'),
        language: data.get('language'),
        genre: data.get('genre'),
        duration_seconds: data.get('duration_seconds'),
        cover_url: data.get('cover_url'),
        audio_url: data.get('audio_url'),
        license_url: data.get('license_url'),
        active: data.has('active'),
      }, data.get('id') || null);
      resetForm();
      await loadJamendoCatalog();
      document.dispatchEvent(new CustomEvent('catalog-loaded'));
      await refresh();
      toast('Catalog track saved');
    } catch (error) {
      toast(error.message || 'Could not save catalog track', 'warn');
    }
  });

  async function refresh() {
    try {
      const [overview, tracks] = await Promise.all([listAdminUsers(), listAdminTracks()]);
      const playlistCount = overview.libraries.reduce((count, item) => count + (Array.isArray(item.payload?.playlists) ? item.payload.playlists.length : 0), 0);
      el.querySelector('#admin-stats').innerHTML = [
        ['Accounts', overview.users.length],
        ['User playlists', playlistCount],
        ['Curated tracks', overview.trackCount],
      ].map(([label, value]) => `<div class="stat-card"><b>${value}</b><span>${label}</span></div>`).join('');
      tracksHost.innerHTML = tracks.length ? tracks.map((track) => `<div class="admin-row">
        <div><b>${esc(track.title)}</b><span>${esc(track.artist)} · ${esc(track.genre)} · ${track.active ? 'Visible' : 'Hidden'}</span></div>
        <div class="chip-row"><button class="link-btn" data-edit-track="${esc(track.id)}">Edit</button><button class="link-btn" data-delete-track="${esc(track.id)}">Delete</button></div>
      </div>`).join('') : '<p class="empty-note">No curated tracks yet.</p>';
      usersHost.innerHTML = overview.users.length ? overview.users.map((user) => `<div class="admin-row">
        <div><b>${esc(user.display_name || 'Listener')}</b><span>${esc(user.email)} · ${esc(user.role)}</span></div>
        <select class="select" data-user-role="${esc(user.id)}" aria-label="Change role for ${esc(user.email)}" ${user.id === authState.user.id ? 'disabled' : ''}>
          <option value="listener" ${user.role === 'listener' ? 'selected' : ''}>Listener</option>
          <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Admin</option>
        </select>
      </div>`).join('') : '<p class="empty-note">No accounts found.</p>';

      tracksHost.querySelectorAll('[data-edit-track]').forEach((button) => button.addEventListener('click', () => {
        const track = tracks.find((item) => item.id === button.dataset.editTrack);
        if (!track) return;
        Object.entries({
          id: track.id, title: track.title, artist: track.artist, album: track.album,
          language: track.language, genre: track.genre, duration_seconds: track.duration_seconds,
          cover_url: track.cover_url || '', audio_url: track.audio_url, license_url: track.license_url,
        }).forEach(([name, value]) => { form.elements[name].value = value ?? ''; });
        form.elements.active.checked = track.active;
        el.querySelector('#admin-form-title').textContent = 'Edit catalog track';
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }));
      tracksHost.querySelectorAll('[data-delete-track]').forEach((button) => button.addEventListener('click', () => {
        const track = tracks.find((item) => item.id === button.dataset.deleteTrack);
        if (!track) return;
        document.dispatchEvent(new CustomEvent('confirm-dialog', { detail: {
          title: 'Delete catalog track',
          message: `Delete "${track.title}"?`,
          onYes: async () => {
            try {
              await deleteAdminTrack(track.id);
              await loadJamendoCatalog();
              document.dispatchEvent(new CustomEvent('catalog-loaded'));
              await refresh();
              toast('Catalog track deleted');
            } catch (error) {
              toast(error.message || 'Could not delete catalog track', 'warn');
            }
          },
        } }));
      }));
      usersHost.querySelectorAll('[data-user-role]').forEach((select) => select.addEventListener('change', async () => {
        try {
          await setUserRole(select.dataset.userRole, select.value);
          await refresh();
          toast('Account role updated');
        } catch (error) {
          toast(error.message || 'Could not update account role', 'warn');
          await refresh();
        }
      }));
    } catch (error) {
      tracksHost.innerHTML = '<p class="empty-note">Admin data could not be loaded. Verify the schema and RLS policies.</p>';
      usersHost.innerHTML = '';
      console.error('Could not load admin data.', error);
      toast(error.message || 'Could not load admin data', 'warn');
    }
  }

  await refresh();
}
