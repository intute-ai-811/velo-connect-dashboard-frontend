import { toNum } from './status';

export function fmt(v, digits = 0) {
  const n = toNum(v);
  return n === null ? '—' : n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtAgo(date, now = Date.now()) {
  if (!date) return 'never';
  const s = Math.max(0, Math.round((now - new Date(date).getTime()) / 1000));
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export function fmtMinutes(min) {
  const n = toNum(min);
  if (n === null) return '—';
  const h = Math.floor(n / 60), m = Math.round(n % 60);
  return h ? `${h} h ${m} m` : `${m} m`;
}

export function startOfTodayIso(now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}
