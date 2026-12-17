import { state, songById, save, renderCurrentSafe } from './library.js';
import { fileStore } from './storage.js';
import { toast } from './ui.js';
import { fmtTime } from './data.js';

const AUDIO_EXT = /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i;

export async function handleFiles(fileList) {
  return addUploads(fileList);
}

export async function addUploads(fileList) {
  const files = Array.from(fileList).filter((f) => f.type.startsWith('audio/') || AUDIO_EXT.test(f.name));
  if (!files.length) { toast('No supported audio files found', 'warn'); return; }
  let added = 0;
  for (const file of files) {
    try {
      const duration = await probeDuration(file);
      const id = 'up' + (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}`);
      const meta = {
        id: 't_' + id,
        uploadId: id,
        title: file.name.replace(AUDIO_EXT, ''),
        artist: 'My Uploads',
        album: 'Local Files',
        genre: 'Instrumental',
        language: 'Unknown',
        duration: Math.round(duration),
        colors: ['#a78bfa', '#e879f9'],
        plays: 0,
        source: { type: 'local-file', label: 'Local file' },
      };
      await fileStore.put(file, meta);
      state.uploads.push(meta);
      added++;
    } catch {
      toast('Could not store ' + file.name, 'warn');
    }
  }
  save();
  if (added) toast(added + (added === 1 ? ' song' : ' songs') + ' added to your library');
  document.dispatchEvent(new CustomEvent('library-changed'));
  renderCurrentSafe();
}

function probeDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = () => {
      const d = a.duration;
      URL.revokeObjectURL(url);
      if (Number.isFinite(d) && d > 0) resolve(d);
      else reject(new Error('Audio duration is unavailable'));
    };
    a.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Audio metadata could not be read')); };
    a.src = url;
  });
}

export async function removeUpload(songId) {
  const meta = songById(songId);
  if (!meta || !meta.uploadId) return;
  await fileStore.delete(meta.uploadId);
  state.uploads = state.uploads.filter((song) => song.id !== songId);
  state.liked = state.liked.filter((id) => id !== songId);
  save();
  document.dispatchEvent(new CustomEvent('library-changed'));
  renderCurrentSafe();
  toast('Removed from library');
}
