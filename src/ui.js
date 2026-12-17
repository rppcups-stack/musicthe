export function artwork(colors, { icon = true, text = '' } = {}) {
  const [c1, c2] = colors;
  const inner = icon
    ? `<circle cx="60" cy="54" r="16" fill="rgba(255,255,255,.9)"/><circle cx="60" cy="54" r="4.5" fill="${c1}"/><path d="M79 54v-26l6 4v26" fill="rgba(255,255,255,.9)"/>`
    : text ? `<text x="60" y="68" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="700" fill="rgba(255,255,255,.95)">${text}</text>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="120" height="120" fill="url(#g)"/><circle cx="92" cy="26" r="30" fill="rgba(255,255,255,.12)"/><circle cx="24" cy="100" r="36" fill="rgba(0,0,0,.14)"/>${inner}</svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

export function toast(msg, type = 'info') {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast toast-' + type;
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3000);
}

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const GENRES = ['Chill', 'Lo-Fi', 'Pop', 'Electronic', 'Rock', 'Classical', 'Hip-Hop', 'Instrumental', 'Ambient', 'Jazz'];

export function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-'); }
