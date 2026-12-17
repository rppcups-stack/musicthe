import { state, save, songById, cover } from './library.js';
import { toast, esc } from './ui.js';

export function songContextMenu(song, anchor) {
  closeMenus();
  const menu = document.createElement('div');
  menu.className = 'ctx-menu';
  const items = [];
  const inPlaylists = state.playlists;
  items.push({ label: 'Play next', fn: () => import('./player.js').then(({ addToQueue }) => addToQueue(song, true)) });
  items.push({ label: 'Add to queue', fn: () => import('./player.js').then(({ addToQueue }) => addToQueue(song)) });
  items.push({ sep: true });
  items.push({ label: 'Add to playlist ▸', fn: () => submenu(menu, song, anchor) });
  if (song.uploadId) items.push({ label: 'Remove from library', fn: () => import('./uploads.js').then(({ removeUpload }) => removeUpload(song.id)) });

  if (!items.filter((i) => !i.sep).length) items.push({ label: 'No actions', disabled: true });

  items.forEach((it) => {
    if (it.sep) { const s = document.createElement('div'); s.className = 'ctx-sep'; menu.appendChild(s); return; }
    const b = document.createElement('button');
    b.textContent = it.label;
    if (it.disabled) b.disabled = true;
    else b.addEventListener('click', () => { closeMenus(); it.fn(); });
    menu.appendChild(b);
  });
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = Math.min(r.left, innerWidth - 230) + 'px';
  menu.style.top = Math.min(r.bottom + 6, innerHeight - menu.offsetHeight - 10) + 'px';
  setTimeout(() => document.addEventListener('click', closeMenus, { once: true }), 0);
}

function submenu(menu, song, anchor) {
  menu.innerHTML = '';
  const back = document.createElement('button');
  back.textContent = '‹ Back';
  back.addEventListener('click', () => songContextMenu(song, anchor));
  menu.appendChild(back);
  menu.appendChild(Object.assign(document.createElement('div'), { className: 'ctx-sep' }));
  const mk = (pl) => {
    const b = document.createElement('button');
    b.textContent = pl.name;
    b.addEventListener('click', () => {
      if (pl.songIds.includes(song.id)) {
        closeMenus();
        toast('Already in ' + pl.name, 'warn');
        return;
      }
      pl.songIds.push(song.id);
      save();
      document.dispatchEvent(new CustomEvent('playlists-changed'));
      closeMenus();
      toast('Added to ' + pl.name);
    });
    return b;
  };
  state.playlists.forEach((pl) => menu.appendChild(mk(pl)));
  const add = document.createElement('button');
  add.textContent = '+ New playlist…';
  add.addEventListener('click', () => {
    closeMenus();
    document.dispatchEvent(new CustomEvent('playlist-create'));
  });
  menu.appendChild(add);
  menu.style.top = Math.min(anchor.getBoundingClientRect().bottom + 6, innerHeight - menu.offsetHeight - 10) + 'px';
}

export function closeMenus() {
  document.querySelectorAll('.ctx-menu').forEach((m) => m.remove());
}

export function confirmDialog({ title, message, onYes }) {
  const host = document.getElementById('modals');
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal small"><h3>${esc(title)}</h3><p>${esc(message)}</p>
    <div class="modal-actions"><button class="btn ghost" data-no>Cancel</button><button class="btn danger" data-yes>Delete</button></div></div>`;
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
  wrap.querySelector('[data-no]').addEventListener('click', () => wrap.remove());
  wrap.querySelector('[data-yes]').addEventListener('click', () => { wrap.remove(); onYes(); });
  host.appendChild(wrap);
}

export function promptDialog({ title, placeholder = '', value = '', onOk }) {
  const host = document.getElementById('modals');
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal small"><h3>${esc(title)}</h3>
    <input class="modal-input" placeholder="${esc(placeholder)}" value="${esc(value)}"/>
    <div class="modal-actions"><button class="btn ghost" data-no>Cancel</button><button class="btn" data-ok>Create</button></div></div>`;
  const input = wrap.querySelector('.modal-input');
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
  wrap.querySelector('[data-no]').addEventListener('click', () => wrap.remove());
  const ok = () => { const v = input.value.trim(); if (v) { wrap.remove(); onOk(v); } };
  wrap.querySelector('[data-ok]').addEventListener('click', ok);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
  host.appendChild(wrap);
  setTimeout(() => input.focus(), 30);
}
