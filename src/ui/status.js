/* Thresholds and colours, shared by every screen and the 3D model. */
export const COLORS = { accent: '#22d3ee', ok: '#4ade80', warn: '#fbbf24', bad: '#fb7185', off: '#64748b', muted: '#8d9bbd' };
export const STATUS_COLOR = { online: COLORS.ok, idle: COLORS.warn, offline: COLORS.off, fault: COLORS.bad };

export const toNum = v => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

export function socLevel(soc) {
  const s = toNum(soc);
  if (s === null) return null;
  return s > 50 ? 'ok' : s >= 20 ? 'warn' : 'bad';
}

export function tempLevel(temp) {
  const t = toNum(temp);
  if (t === null) return null;
  return t < 70 ? 'ok' : t <= 90 ? 'warn' : 'bad';
}

/* Cell voltage spread in mV; above 50 mV is "high" (same rule as LiveView). */
export function cellSpread(max, min) {
  const a = toNum(max), b = toNum(min);
  if (a === null || b === null) return null;
  const mv = Math.round((a - b) * 1000);
  return { mv, level: mv > 50 ? 'warn' : 'ok' };
}

/* Faults arrive as a string, an array, { active: [...] } or another object. */
export function faultList(f) {
  if (!f) return [];
  if (typeof f === 'string') return f.trim() ? [f] : [];
  if (Array.isArray(f)) return f.filter(Boolean).map(String);
  if (Array.isArray(f.active)) return f.active.filter(Boolean).map(String);
  return Object.keys(f).length ? [JSON.stringify(f)] : [];
}
