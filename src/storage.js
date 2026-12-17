const DB_NAME = 'sonora-db';
const DB_VERSION = 1;

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx(store, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
  });
}

export const fileStore = {
  async put(file, meta) {
    return tx('files', 'readwrite', (s) => s.put({ id: meta.id, meta, file }));
  },
  async get(id) {
    return tx('files', 'readonly', (s) => s.get(id));
  },
  async all() {
    return tx('files', 'readonly', (s) => s.getAll());
  },
  async delete(id) {
    return tx('files', 'readwrite', (s) => s.delete(id));
  },
  async clear() {
    return tx('files', 'readwrite', (s) => s.clear());
  },
};

const LS_KEY = 'sonora-state';

export const defaultState = {
  liked: [], playlists: [], playCounts: {}, history: [], listeningSeconds: 0,
  volume: 0.85, muted: false, shuffle: false, repeat: 'off', theme: 'dark',
  visualizer: 'bars', eq: { preamp: 1, bands: [0, 0, 0, 0, 0], preset: 'normal', enabled: true },
  speed: 1, crossfade: 0, sleepTimer: 0, autoplay: true, notif: false,
  profile: { name: 'Alex Rivera', email: 'alex@sonora.app' },
};

export function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return structuredClone(defaultState);
    const saved = JSON.parse(raw);
    return { ...structuredClone(defaultState), ...saved, eq: { ...defaultState.eq, ...(saved.eq || {}) }, profile: { ...defaultState.profile, ...(saved.profile || {}) } };
  } catch { return structuredClone(defaultState); }
}

let saveT;
export function saveState(state) {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch { /* quota */ }
  }, 200);
}
