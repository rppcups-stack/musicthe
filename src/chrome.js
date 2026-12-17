import { player, updateAllUI, updateProgressUI, togglePlay, nextTrack, prevTrack, seekTo, setVolume, toggleMute, toggleShuffle, cycleRepeat, initQueueUI, setSleepTimer, playSong } from './player.js';
import { engine, EQ_BANDS, EQ_PRESETS } from './audio-engine.js';
import { initVisualizer } from './visualizer.js';
import { state, save, cover, songById, allSongs } from './library.js';
import { artwork, toast, esc } from './ui.js';
import { fmtTime } from './data.js';
import { songContextMenu, confirmDialog, promptDialog } from './menus.js';
import { renderLyricsPanel, setLyricsSong, startLyricsSync, stopLyricsSync } from './lyrics.js';
import { navigate, renderCurrent } from './views.js';

export function accentColor() {
  if (player.current) return player.current.colors[0];
  return '#a78bfa';
}

export function initPlayerChrome(root) {
  root.insertAdjacentHTML('beforeend', `
  <!-- mini visualizer in right sidebar -->
  <aside class="sidebar right" id="right-rail">
    <div class="rail-head"><h3>Now Playing</h3><button class="icon-btn" id="np-expand" title="Full screen player">
      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h7v2H6v5H4V4zm16 0v7h-2V6h-5V4h7zM4 20v-7h2v5h5v2H4zm16 0h-7v-2h5v-5h2v7z"/></svg></button></div>
    <div class="np-art-wrap" id="np-art-wrap"><img id="np-art" src="" alt=""/></div>
    <div class="np-info"><b id="np-title">—</b><span id="np-artist">Pick a song to start</span><span id="np-album" class="dim"></span></div>
    <div class="np-actions">
      <button class="icon-btn like" id="np-like" title="Like"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.9-9.5-9.1C.9 8.6 2.7 5 6.2 5c2 0 3.3 1 4.1 2.2L12 9l1.7-1.8C14.5 6 15.8 5 17.8 5c3.5 0 5.3 3.6 3.7 6.9C19.5 16.1 12 21 12 21z"/></svg></button>
      <button class="icon-btn" id="np-queue" title="Queue"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 6h13v2H3V6zm0 5h13v2H3v-2zm0 5h9v2H3v-2zm15-8 5 3.5L18 15V8z"/></svg></button>
      <button class="icon-btn" id="np-lyrics" title="Lyrics"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm3 5h8v2H8V9zm0 4h5v2H8v-2z"/></svg></button>
      <button class="icon-btn" id="np-eq" title="Equalizer"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 20v-7H3v-2h6v2H7v7H5zm6 0V9H9V7h6v2h-2v11h-2zm6 0v-5h-2v-2h6v2h-2v5h-2z"/></svg></button>
      <button class="icon-btn" id="np-sleep" title="Sleep timer"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 10 10h-2a8 8 0 1 1-8-8V2zm1 3v6l4 2-.9 1.7L11 12V5h2z"/></svg></button>
    </div>
    <canvas id="rail-canvas" class="rail-canvas"></canvas>
    <div class="rail-sec"><h4>Up Next</h4><div id="queue-panel" class="queue-panel"></div></div>
  </aside>

  <!-- bottom player -->
  <footer class="player-bar" id="player-bar">
    <div class="pb-track" data-player-bind="track" id="pb-track"></div>
    <div class="pb-center">
      <div class="pb-controls">
        <button class="icon-btn" data-player-bind="shuffle" id="pb-shuffle" title="Shuffle"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M17 3h4v4h-2V6.4l-4.3 4.3-1.4-1.4L17.6 5H17V3zM3 5h5.6l2 2-1.4 1.4L7.6 7H3V5zm14.6 9.3 1.4 1.4 2-2V17h-2v-1.6l-4.3-4.3 1.4-1.4 1.5 1.6zM3 17h4.6l8-8 1.4 1.4-8 8H3v-1.4z"/></svg></button>
        <button class="icon-btn" id="pb-prev" title="Previous"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zM20 6v12l-9-6z"/></svg></button>
        <button class="play-btn-round" data-player-bind="play" id="pb-play" title="Play/Pause"></button>
        <button class="icon-btn" id="pb-next" title="Next"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 6h2v12h-2zM4 6l9 6-9 6z"/></svg></button>
        <button class="icon-btn" data-player-bind="repeat" id="pb-repeat" title="Repeat"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg></button>
      </div>
      <div class="pb-progress">
        <span class="pb-time" data-time-cur>0:00</span>
        <div class="progress" id="pb-progress"><div class="progress-fill" data-progress-fill></div><div class="progress-knob" data-progress-knob></div></div>
        <span class="pb-time" data-time-dur>0:00</span>
      </div>
    </div>
    <div class="pb-right">
      <button class="icon-btn" id="pb-vol" data-player-bind="vol-icon" title="Mute"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4z"/></svg></button>
      <div class="vol" id="pb-vol-track"><div class="vol-fill" data-player-bind="vol-fill"></div></div>
      <button class="icon-btn" id="pb-mini" title="Mini player"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 3H3v18h18V3zm-2 12h-8v-2h8v2z"/></svg></button>
      <button class="icon-btn" id="pb-expand" title="Full screen"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h7v2H6v5H4V4zm16 0v7h-2V6h-5V4h7zM4 20v-7h2v5h5v2H4zm16 0h-7v-2h5v-5h2v7z"/></svg></button>
    </div>
  </footer>

  <!-- full screen player -->
  <div class="fullscreen-player" id="fullscreen-player">
    <div class="fs-bg" id="fs-bg"></div>
    <div class="fs-content">
      <button class="icon-btn fs-close" id="fs-close" title="Close"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/></svg></button>
      <div class="fs-main">
        <div class="fs-art-wrap"><img id="fs-art" class="fs-art" src="" alt=""/><canvas id="fs-canvas" class="fs-canvas"></canvas></div>
        <div class="fs-meta">
          <p class="fs-kind">Now Playing</p>
          <h1 id="fs-title">—</h1>
          <p id="fs-artist"></p>
          <p id="fs-album" class="dim"></p>
          <div class="fs-progress">
            <span data-time-cur>0:00</span>
            <div class="progress" id="fs-progress"><div class="progress-fill accent" data-progress-fill></div><div class="progress-knob" data-progress-knob></div></div>
            <span data-time-dur>0:00</span>
          </div>
          <div class="fs-controls">
            <button class="icon-btn" data-player-bind="shuffle"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M17 3h4v4h-2V6.4l-4.3 4.3-1.4-1.4L17.6 5H17V3zM3 5h5.6l2 2-1.4 1.4L7.6 7H3V5zm14.6 9.3 1.4 1.4 2-2V17h-2v-1.6l-4.3-4.3 1.4-1.4 1.5 1.6zM3 17h4.6l8-8 1.4 1.4-8 8H3v-1.4z"/></svg></button>
            <button class="icon-btn" id="fs-prev"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zM20 6v12l-9-6z"/></svg></button>
            <button class="play-btn-round large" data-player-bind="play"></button>
            <button class="icon-btn" id="fs-next"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 6h2v12h-2zM4 6l9 6-9 6z"/></svg></button>
            <button class="icon-btn" data-player-bind="repeat"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg></button>
          </div>
          <div class="fs-sub-controls">
            <button class="icon-btn like" id="fs-like"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.9-9.5-9.1C.9 8.6 2.7 5 6.2 5c2 0 3.3 1 4.1 2.2L12 9l1.7-1.8C14.5 6 15.8 5 17.8 5c3.5 0 5.3 3.6 3.7 6.9C19.5 16.1 12 21 12 21z"/></svg></button>
            <div class="vol dark" id="fs-vol-track"><div class="vol-fill accent" data-player-bind="vol-fill"></div></div>
            <div class="viz-picker" id="viz-picker"></div>
          </div>
        </div>
      </div>
      <div class="fs-side">
        <div class="fs-lyrics"><h4>Lyrics</h4><div id="fs-lyrics-body"></div></div>
        <div class="fs-queue"><h4>Queue</h4><div id="fs-queue"></div></div>
      </div>
    </div>
  </div>

  <!-- equalizer panel -->
  <div class="modal-backdrop hidden" id="eq-panel">
    <div class="modal">
      <h3>Equalizer</h3>
      <div class="eq-presets" id="eq-presets"></div>
      <div class="eq-bands" id="eq-bands"></div>
      <div class="modal-actions">
        <button class="btn ghost" id="eq-reset">Reset</button>
        <button class="btn" id="eq-close">Done</button>
      </div>
    </div>
  </div>

  <!-- sleep panel -->
  <div class="modal-backdrop hidden" id="sleep-panel">
    <div class="modal small"><h3>Sleep Timer</h3>
      <div class="chip-row" id="sleep-chips"></div>
      <div class="modal-actions"><button class="btn" id="sleep-close">Done</button></div>
    </div>
  </div>

  <!-- mini player -->
  <div class="mini-player hidden" id="mini-player">
    <img id="mini-art" src="" alt=""/>
    <div class="mini-meta"><b id="mini-title"></b><span id="mini-artist"></span></div>
    <button class="icon-btn" data-player-bind="play" id="mini-play"></button>
    <button class="icon-btn" id="mini-close" title="Close"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/></svg></button>
  </div>

  <div id="toasts" class="toasts"></div>
  <div id="modals"></div>`);

  // ---- element refs
  const $ = (s) => root.querySelector(s);
  const railCanvas = $('#rail-canvas');
  const fsCanvas = $('#fs-canvas');
  const fsPlayer = $('#fullscreen-player');
  const miniPlayer = $('#mini-player');

  const railViz = initVisualizer(railCanvas, accentColor);
  const fsViz = initVisualizer(fsCanvas, accentColor);

  // visualizer style picker
  const picker = $('#viz-picker');
  Object.entries(fsViz.styleLabels).forEach(([k, v]) => {
    const b = document.createElement('button');
    b.className = 'chip' + (state.visualizer === k ? ' active' : '');
    b.textContent = v.label;
    b.addEventListener('click', () => {
      state.visualizer = k; save();
      railViz.setStyle(k); fsViz.setStyle(k);
      picker.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      b.classList.add('active');
      toast('Visualizer: ' + v.label);
    });
    picker.appendChild(b);
  });
  railViz.setStyle(state.visualizer);
  fsViz.setStyle(state.visualizer);

  // queue panels
  initQueueUI($('#queue-panel'));
  initQueueUI($('#fs-queue'));

  // ---- progress seeking
  const bindSeek = (el) => {
    const bar = el;
    const move = (e) => {
      const r = bar.getBoundingClientRect();
      const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      const pct = Math.max(0, Math.min(1, x / r.width));
      if (player.current) seekTo(pct * player.current.duration);
    };
    bar.addEventListener('pointerdown', (e) => {
      bar.setPointerCapture(e.pointerId);
      move(e);
      const onMove = (ev) => move(ev);
      const onUp = () => { bar.removeEventListener('pointermove', onMove); bar.removeEventListener('pointerup', onUp); };
      bar.addEventListener('pointermove', onMove);
      bar.addEventListener('pointerup', onUp);
    });
  };
  bindSeek($('#pb-progress'));
  bindSeek($('#fs-progress'));

  // ---- volume
  const bindVol = (el) => {
    const move = (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      setVolume(x / r.width);
    };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      move(e);
      const onMove = (ev) => move(ev);
      const onUp = () => { el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); };
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
    });
  };
  bindVol($('#pb-vol-track'));
  bindVol($('#fs-vol-track'));
  $('#pb-vol').addEventListener('click', toggleMute);

  // ---- basic controls
  $('#pb-play').addEventListener('click', togglePlay);
  $('#pb-prev').addEventListener('click', prevTrack);
  $('#pb-next').addEventListener('click', () => nextTrack());
  $('#pb-shuffle').addEventListener('click', toggleShuffle);
  $('#pb-repeat').addEventListener('click', cycleRepeat);
  $('#mini-play').addEventListener('click', togglePlay);
  $('#fs-prev').addEventListener('click', prevTrack);
  $('#fs-next').addEventListener('click', () => nextTrack());
  fsPlayer.querySelectorAll('[data-player-bind="play"]').forEach((b) => b.addEventListener('click', togglePlay));
  fsPlayer.querySelectorAll('[data-player-bind="shuffle"]').forEach((b) => b.addEventListener('click', toggleShuffle));
  fsPlayer.querySelectorAll('[data-player-bind="repeat"]').forEach((b) => b.addEventListener('click', cycleRepeat));
  $('#np-expand').addEventListener('click', () => openFullscreen());
  $('#pb-expand').addEventListener('click', () => openFullscreen());
  $('#fs-close').addEventListener('click', () => closeFullscreen());
  $('#pb-mini').addEventListener('click', () => miniPlayer.classList.remove('hidden'));
  $('#mini-close').addEventListener('click', () => miniPlayer.classList.add('hidden'));

  $('#np-like').addEventListener('click', async () => {
    if (!player.current) return;
    const { toggleLike } = await import('./library.js');
    const liked = toggleLike(player.current.id);
    $('#np-like').classList.toggle('active', liked);
    $('#fs-like').classList.toggle('active', liked);
    toast(liked ? 'Added to Liked Songs' : 'Removed');
  });
  $('#fs-like').addEventListener('click', () => $('#np-like').click());
  $('#np-lyrics').addEventListener('click', () => openFullscreen(true));
  $('#np-eq').addEventListener('click', () => openEQ());
  $('#np-queue').addEventListener('click', () => $('#right-rail').classList.toggle('show-queue'));

  // sleep timer
  const sleepChips = $('#sleep-chips');
  [0, 15, 30, 45, 60, 90].forEach((m) => {
    const b = document.createElement('button');
    b.className = 'chip' + (state.sleepTimer === m ? ' active' : '');
    b.textContent = m === 0 ? 'Off' : m + ' min';
    b.addEventListener('click', () => {
      setSleepTimer(m);
      sleepChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      b.classList.add('active');
      closeSleep();
    });
    sleepChips.appendChild(b);
  });
  $('#np-sleep').addEventListener('click', () => $('#sleep-panel').classList.remove('hidden'));
  $('#sleep-close').addEventListener('click', () => closeSleep());
  function closeSleep() { $('#sleep-panel').classList.add('hidden'); }

  // equalizer
  function openEQ() {
    const panel = $('#eq-panel');
    panel.classList.remove('hidden');
    renderEQ();
  }
  function renderEQ() {
    const presets = $('#eq-presets');
    presets.innerHTML = '';
    Object.entries(EQ_PRESETS).forEach(([k, bands]) => {
      const b = document.createElement('button');
      b.className = 'chip' + (state.eq.preset === k ? ' active' : '');
      b.textContent = k[0].toUpperCase() + k.slice(1);
      b.addEventListener('click', () => {
        state.eq = { preamp: 1, bands: [...bands], preset: k, enabled: true };
        save(); engine.applyEQ(state.eq); renderEQ();
        toast('EQ preset: ' + k);
      });
      presets.appendChild(b);
    });
    const bandsHost = $('#eq-bands');
    bandsHost.innerHTML = '';
    EQ_BANDS.forEach((f, i) => {
      const col = document.createElement('div');
      col.className = 'eq-band';
      const val = state.eq.bands[i] || 0;
      col.innerHTML = `<input type="range" min="-12" max="12" step="1" value="${val}" orient="vertical"/>
        <span class="eq-val">${val > 0 ? '+' : ''}${val}</span><span class="eq-f">${f >= 1000 ? (f / 1000) + 'k' : f}</span>`;
      const input = col.querySelector('input');
      input.addEventListener('input', () => {
        state.eq.bands[i] = +input.value;
        state.eq.preset = 'custom';
        col.querySelector('.eq-val').textContent = (input.value > 0 ? '+' : '') + input.value;
        save(); engine.applyEQ(state.eq);
        presets.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      });
      bandsHost.appendChild(col);
    });
  }
  $('#eq-close').addEventListener('click', () => $('#eq-panel').classList.add('hidden'));
  $('#eq-reset').addEventListener('click', () => {
    state.eq = { preamp: 1, bands: [0, 0, 0, 0, 0], preset: 'normal', enabled: true };
    save(); engine.applyEQ(state.eq); renderEQ(); toast('EQ reset');
  });
  $('#eq-panel').addEventListener('click', (e) => { if (e.target.id === 'eq-panel') $('#eq-panel').classList.add('hidden'); });

  // ---- fullscreen open/close
  function openFullscreen(focusLyrics) {
    fsPlayer.classList.add('open');
    fsViz.start(); railViz.stop();
    renderFullscreen();
    if (focusLyrics) document.querySelector('.fs-lyrics').scrollIntoView({ behavior: 'smooth' });
  }
  function closeFullscreen() {
    fsPlayer.classList.remove('open');
    fsViz.stop();
    if (player.playing) railViz.start();
  }

  function renderFullscreen() {
    const s = player.current;
    if (!s) return;
    const artUrl = cover(s);
    $('#fs-art').src = artUrl;
    $('#fs-bg').style.background = `linear-gradient(135deg, ${s.colors[0]}33, ${s.colors[1]}22), radial-gradient(circle at 30% 20%, ${s.colors[0]}44, transparent 60%), radial-gradient(circle at 70% 80%, ${s.colors[1]}44, transparent 60%)`;
    $('#fs-title').textContent = s.title;
    $('#fs-artist').textContent = s.artist;
    $('#fs-album').textContent = s.album;
    const liked = state.liked.includes(s.id);
    $('#fs-like').classList.toggle('active', liked);
    $('#np-like').classList.toggle('active', liked);
    const lyrBody = $('#fs-lyrics-body');
    renderLyricsPanel(lyrBody, s);
    setLyricsSong(s);
    startLyricsSync(lyrBody);
  }

  // ---- player state listeners
  document.addEventListener('player-changed', () => {
    const s = player.current;
    if (!s) return;
    const artUrl = cover(s);
    $('#np-art').src = artUrl;
    $('#np-title').textContent = s.title;
    $('#np-artist').textContent = s.artist;
    $('#np-album').textContent = s.album;
    $('#mini-art').src = artUrl;
    $('#mini-title').textContent = s.title;
    $('#mini-artist').textContent = s.artist;
    $('#np-like').classList.toggle('active', state.liked.includes(s.id));
    document.documentElement.style.setProperty('--playing-accent', s.colors[0]);
    if (fsPlayer.classList.contains('open')) renderFullscreen();
    if (player.playing) { railViz.start(); if (fsPlayer.classList.contains('open')) fsViz.start(); }
    else { railViz.stop(); fsViz.stop(); }
    notifyTrack(s);
  });

  document.addEventListener('likes-changed', () => {
    if (player.current) {
      const liked = state.liked.includes(player.current.id);
      $('#np-like').classList.toggle('active', liked);
      $('#fs-like').classList.toggle('active', liked);
    }
  });

  function notifyTrack(s) {
    if (!state.notif || !('Notification' in window) || Notification.permission !== 'granted') return;
    if (document.hidden) {
      try { new Notification(s.title, { body: s.artist + ' · ' + s.album, icon: cover(s) }); } catch { }
    }
  }

  // keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, [contenteditable="true"]')) return;
    switch (e.key) {
      case ' ': e.preventDefault(); togglePlay(); break;
      case 'ArrowRight': if (e.shiftKey) nextTrack(); else seekTo(engine.currentTime() + 5); break;
      case 'ArrowLeft': if (e.shiftKey) prevTrack(); else seekTo(Math.max(0, engine.currentTime() - 5)); break;
      case 'ArrowUp': e.preventDefault(); setVolume(state.volume + 0.05); break;
      case 'ArrowDown': e.preventDefault(); setVolume(state.volume - 0.05); break;
      case 'm': case 'M': toggleMute(); break;
      case 's': case 'S': toggleShuffle(); break;
      case 'r': case 'R': cycleRepeat(); break;
      case 'f': case 'F': fsPlayer.classList.contains('open') ? closeFullscreen() : openFullscreen(); break;
      case 'l': case 'L': $('#np-like').click(); break;
      case 'q': case 'Q': $('#right-rail').classList.toggle('show-queue'); break;
      case 'Escape': closeFullscreen(); $('#eq-panel').classList.add('hidden'); closeSleep(); closeMenus(); break;
    }
  });

  document.documentElement.dataset.theme = state.theme;
  engine.applyVolume();
  engine.applyEQ(state.eq);
  updateAllUI();
}

export function startRailViz() { document.querySelector('#rail-canvas') && document.dispatchEvent(new CustomEvent('player-changed')); }
