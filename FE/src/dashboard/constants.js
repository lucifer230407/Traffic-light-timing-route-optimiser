export const STATE_DOT = { green: 'bg-[#3FB950]', yellow: 'bg-[#E3A008]', red: 'bg-[#E05252]' }
export const STATE_TEXT = { green: 'text-[#3FB950]', yellow: 'text-[#E3A008]', red: 'text-[#E05252]' }

// Chandigarh landmarks (coordinates from OpenStreetMap), snapped to the nearest main-road junction when routed.
export const PRESETS = [
  { id: 'pgi-rail', label: 'PGIMER → Chandigarh Railway Station', start: { lat: 30.76437, lon: 76.77628, label: 'PGIMER, Sector 12' }, end: { lat: 30.70216, lon: 76.82145, label: 'Chandigarh Railway Station' } },
  { id: 'isbt43-sukhna', label: 'ISBT Sector 43 → Sukhna Lake', start: { lat: 30.71632, lon: 76.74467, label: 'ISBT, Sector 43' }, end: { lat: 30.74201, lon: 76.82146, label: 'Sukhna Lake' } },
  { id: 'pu-elante', label: 'Panjab University → Elante Mall', start: { lat: 30.76013, lon: 76.76623, label: 'Panjab University' }, end: { lat: 30.70533, lon: 76.80115, label: 'Nexus Elante Mall' } },
  { id: 'rock-isbt43', label: 'Rock Garden → ISBT Sector 43', start: { lat: 30.75316, lon: 76.80615, label: 'Rock Garden' }, end: { lat: 30.71632, lon: 76.74467, label: 'ISBT, Sector 43' } },
  { id: 'isbt17-rail', label: 'ISBT Sector 17 → Railway Station', start: { lat: 30.73573, lon: 76.77907, label: 'ISBT, Sector 17' }, end: { lat: 30.70216, lon: 76.82145, label: 'Chandigarh Railway Station' } },
]

export function formatSeconds(total) {
  if (!Number.isFinite(total)) return '—'
  const s = Math.round(total)
  const m = Math.floor(s / 60)
  return m ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`
}
