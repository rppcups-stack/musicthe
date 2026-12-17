import { authState } from './auth.js';
import { supabase } from './supabase.js';

function requireAdmin() {
  if (!supabase || !authState.user || authState.role !== 'admin') {
    throw new Error('Administrator access is required.');
  }
}

function requireHttps(value, label) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`${label} must be a valid HTTPS URL.`); }
  if (url.protocol !== 'https:') throw new Error(`${label} must use HTTPS.`);
  return url.href;
}

export async function listAdminUsers() {
  requireAdmin();
  const [profiles, libraries, tracks] = await Promise.all([
    supabase.from('profiles').select('id,email,display_name,role,created_at').order('created_at', { ascending: false }).limit(500),
    supabase.from('user_data').select('user_id,payload'),
    supabase.from('catalog_tracks').select('id').limit(1000),
  ]);
  for (const result of [profiles, libraries, tracks]) if (result.error) throw result.error;
  return {
    users: profiles.data || [],
    libraries: libraries.data || [],
    trackCount: tracks.data?.length || 0,
  };
}

export async function listAdminTracks() {
  requireAdmin();
  const { data, error } = await supabase.from('catalog_tracks').select('*').order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  return data || [];
}

export async function saveAdminTrack(track, id = null) {
  requireAdmin();
  const payload = {
    title: track.title.trim(),
    artist: track.artist.trim(),
    album: track.album.trim() || 'Single',
    language: track.language.trim() || 'Unknown',
    genre: track.genre.trim() || 'Other',
    cover_url: track.cover_url ? requireHttps(track.cover_url, 'Cover URL') : null,
    audio_url: requireHttps(track.audio_url, 'Audio URL'),
    license_url: requireHttps(track.license_url, 'License URL'),
    duration_seconds: Number(track.duration_seconds),
    active: Boolean(track.active),
  };
  if (!payload.title || !payload.artist || !Number.isInteger(payload.duration_seconds) || payload.duration_seconds <= 0) {
    throw new Error('Title, artist, and a positive whole-number duration are required.');
  }
  if (!/^https:\/\/creativecommons\.org\/licenses\/by(-sa)?\//i.test(payload.license_url)) {
    throw new Error('Only commercial-use CC BY or CC BY-SA tracks can be added.');
  }
  const query = id
    ? supabase.from('catalog_tracks').update(payload).eq('id', id)
    : supabase.from('catalog_tracks').insert({ ...payload, created_by: authState.user.id });
  const { error } = await query;
  if (error) throw error;
}

export async function deleteAdminTrack(id) {
  requireAdmin();
  const { error } = await supabase.from('catalog_tracks').delete().eq('id', id);
  if (error) throw error;
}

export async function setUserRole(userId, role) {
  requireAdmin();
  if (!['listener', 'admin'].includes(role)) throw new Error('Unsupported account role.');
  const { error } = await supabase.from('profiles').update({ role }).eq('id', userId);
  if (error) throw error;
}
