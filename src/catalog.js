import { COLORS, setCatalogSongs } from './data.js';
import { supabase } from './supabase.js';

const API_URL = 'https://api.jamendo.com/v3.0/tracks/';
const CACHE_KEY = 'sonora-jamendo-catalog-v1';
const CACHE_TTL = 6 * 60 * 60 * 1000;
const TARGET_SIZE = 100;
const MAX_OFFSET = 800;

export const catalogStatus = {
  phase: 'loading',
  message: 'Loading licensed music…',
  count: 0,
};

function isCommerciallyUsableLicense(url) {
  return typeof url === 'string'
    && /^https?:\/\/creativecommons\.org\/licenses\/by(-sa)?\//i.test(url);
}

function approvedHttpsUrl(value, hostnameSuffix = null) {
  try {
    const url = new URL(value);
    const hostAllowed = !hostnameSuffix
      || url.hostname === hostnameSuffix
      || url.hostname.endsWith(`.${hostnameSuffix}`);
    return url.protocol === 'https:' && hostAllowed ? url.href : '';
  } catch {
    return '';
  }
}

function mapTrack(track, index) {
  const licenseUrl = approvedHttpsUrl(track.license_ccurl, 'creativecommons.org');
  const audioUrl = approvedHttpsUrl(track.audio, 'jamendo.com');
  if (!track.id || !track.name || !track.artist_name || !audioUrl
    || !isCommerciallyUsableLicense(licenseUrl) || !Number.isFinite(Number(track.duration))) return null;

  const id = String(track.id);
  const colorIndex = [...id].reduce((sum, char) => sum + char.charCodeAt(0), index) % COLORS.length;
  const tags = track.musicinfo?.tags?.genres;
  const genre = Array.isArray(tags) && tags.length ? tags[0] : 'Other';
  return {
    id: `jamendo-${id}`,
    title: track.name,
    artist: track.artist_name || 'Unknown artist',
    album: track.album_name || 'Single',
    genre,
    language: 'Unknown',
    duration: Math.round(Number(track.duration)),
    colors: COLORS[colorIndex],
    coverUrl: approvedHttpsUrl(track.image || track.album_image, 'jamendo.com'),
    audioUrl,
    plays: 0,
    source: {
      type: 'jamendo',
      provider: 'Jamendo',
      label: licenseUrl.toLowerCase().includes('/by-sa/') ? 'Jamendo · CC BY-SA' : 'Jamendo · CC BY',
      licenseUrl,
    },
  };
}

function mapCuratedTrack(track, index) {
  const audioUrl = approvedHttpsUrl(track.audio_url);
  const licenseUrl = approvedHttpsUrl(track.license_url);
  if (!track.title || !track.artist || !audioUrl || !isCommerciallyUsableLicense(licenseUrl)
    || !Number.isFinite(Number(track.duration_seconds))) return null;
  const colors = COLORS[index % COLORS.length];
  return {
    id: `sonora-${track.id}`,
    title: track.title,
    artist: track.artist,
    album: track.album || 'Single',
    genre: track.genre || 'Other',
    language: track.language || 'Unknown',
    duration: Number(track.duration_seconds),
    colors,
    coverUrl: approvedHttpsUrl(track.cover_url),
    audioUrl,
    plays: 0,
    source: { type: 'sonora', provider: 'SONORA', label: 'SONORA · Licensed', licenseUrl },
  };
}

async function fetchCuratedTracks() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('catalog_tracks')
    .select('id,title,artist,album,language,genre,cover_url,audio_url,license_url,duration_seconds')
    .eq('active', true)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) {
    console.warn('Could not load SONORA-curated licensed tracks.', error);
    return [];
  }
  return data.map(mapCuratedTrack).filter(Boolean);
}

function readCache(allowExpired = false) {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    return saved && (allowExpired || Date.now() - saved.savedAt < CACHE_TTL) && Array.isArray(saved.songs) ? saved.songs : null;
  } catch {
    return null;
  }
}

function writeCache(songs) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), songs }));
  } catch (error) {
    console.warn('Could not cache the Jamendo catalog.', error);
  }
}

async function fetchPage(clientId, offset) {
  const params = new URLSearchParams({
    client_id: clientId,
    format: 'json',
    limit: '200',
    offset: String(offset),
    order: 'popularity_total_desc',
    audioformat: 'mp31',
    imagesize: '600',
    include: 'musicinfo+licenses',
  });
  const response = await fetch(`${API_URL}?${params}`);
  if (!response.ok) throw new Error(`Jamendo returned HTTP ${response.status}`);
  const payload = await response.json();
  if (payload.headers?.status !== 'success' || !Array.isArray(payload.results)) {
    throw new Error(payload.headers?.error_message || 'Jamendo returned an invalid catalog response');
  }
  return payload.results;
}

export async function loadJamendoCatalog() {
  const clientId = import.meta.env?.VITE_JAMENDO_CLIENT_ID?.trim();
  const curated = await fetchCuratedTracks();
  if (!clientId) {
    setCatalogSongs(curated);
    catalogStatus.phase = curated.length ? 'ready' : 'unconfigured';
    catalogStatus.count = curated.length;
    catalogStatus.message = curated.length
      ? `${curated.length} curated licensed tracks. Add a Jamendo client ID to expand discovery.`
      : 'Add a Jamendo client ID in .env to browse licensed tracks. Local files remain available.';
    return curated;
  }

  const cached = readCache();
  const staleCache = readCache(true);
  if (cached) {
    const songs = [...curated, ...cached];
    setCatalogSongs(songs);
    catalogStatus.phase = 'ready';
    catalogStatus.count = songs.length;
    catalogStatus.message = `${songs.length} licensed tracks from Jamendo and SONORA.`;
    return songs;
  }

  catalogStatus.phase = 'loading';
  catalogStatus.message = 'Loading licensed music…';
  const songs = [];
  try {
    for (let offset = 0; offset < MAX_OFFSET && songs.length < TARGET_SIZE; offset += 200) {
      const tracks = await fetchPage(clientId, offset);
      if (!tracks.length) break;
      for (const [index, track] of tracks.entries()) {
        const mapped = mapTrack(track, offset + index);
        if (mapped) songs.push(mapped);
        if (songs.length === TARGET_SIZE) break;
      }
    }
    const combined = [...curated, ...songs];
    setCatalogSongs(combined);
    writeCache(songs);
    catalogStatus.phase = 'ready';
    catalogStatus.count = combined.length;
    catalogStatus.message = combined.length
      ? `${combined.length} licensed tracks from Jamendo and SONORA.`
      : 'Jamendo returned no tracks with an approved stream and license.';
    return combined;
  } catch (error) {
    if (staleCache) {
      const combined = [...curated, ...staleCache];
      setCatalogSongs(combined);
      catalogStatus.phase = 'ready';
      catalogStatus.count = combined.length;
      catalogStatus.message = `Showing ${combined.length} cached licensed tracks; the catalog refresh failed.`;
      return combined;
    }
    if (curated.length) {
      setCatalogSongs(curated);
      catalogStatus.phase = 'ready';
      catalogStatus.count = curated.length;
      catalogStatus.message = `Showing ${curated.length} curated licensed tracks; Jamendo could not be reached.`;
      return curated;
    }
    catalogStatus.phase = 'error';
    catalogStatus.message = error.message || 'The licensed music catalog could not be loaded.';
    throw error;
  }
}
