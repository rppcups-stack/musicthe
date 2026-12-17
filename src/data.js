export const COLORS = [
  ['#a78bfa', '#e879f9'], ['#35c98a', '#a7f3d0'], ['#f59e0b', '#fbbf24'],
  ['#38bdf8', '#818cf8'], ['#f472b6', '#fb7185'], ['#f87171', '#fbbf24'],
  ['#34d399', '#22d3ee'], ['#fb923c', '#f472b6'], ['#e879f9', '#38bdf8'],
  ['#a3e635', '#35c98a'], ['#60a5fa', '#a78bfa'], ['#facc15', '#f97316'],
  ['#c084fc', '#f472b6'], ['#2dd4bf', '#818cf8'], ['#fda4af', '#c084fc'],
  ['#86efac', '#38bdf8'], ['#fbbf24', '#f472b6'], ['#93c5fd', '#e879f9'],
  ['#4ade80', '#facc15'], ['#f0abfc', '#38bdf8'], ['#67e8f9', '#a78bfa'],
  ['#fca5a5', '#f59e0b'], ['#d8b4fe', '#35c98a'], ['#f9a8d4', '#38bdf8'],
];

export const SONGS = [];
export function setCatalogSongs(songs) {
  SONGS.splice(0, SONGS.length, ...songs);
}

export const CATEGORIES = [
  { name: 'Chill', genre: 'Chill', colors: COLORS[0] }, { name: 'Lo-Fi', genre: 'Lo-Fi', colors: COLORS[10] },
  { name: 'Pop', genre: 'Pop', colors: COLORS[3] }, { name: 'Electronic', genre: 'Electronic', colors: COLORS[6] },
  { name: 'Rock', genre: 'Rock', colors: COLORS[4] }, { name: 'Classical', genre: 'Classical', colors: COLORS[1] },
  { name: 'Hip-Hop', genre: 'Hip-Hop', colors: COLORS[2] }, { name: 'Instrumental', genre: 'Instrumental', colors: COLORS[8] },
  { name: 'Focus', genre: 'Ambient', colors: COLORS[5] }, { name: 'Workout', genre: 'Rock', colors: COLORS[11] },
  { name: 'Romantic', genre: 'Chill', colors: COLORS[12] }, { name: 'Jazz', genre: 'Jazz', colors: COLORS[7] },
];

export const fmtTime = (s) => {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return m + ':' + String(sec).padStart(2, '0');
};
