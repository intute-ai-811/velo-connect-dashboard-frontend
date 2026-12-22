/* Pure data shaping for the Charts tab: rows -> points, gaps, summaries, axes. */
import { toNum } from '../../ui/status';

export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;
export const LIVE_WINDOW_MS = 10 * MIN;

/* Range presets. `from` is computed from `now` so callers can re-anchor it. */
export const RANGES = {
  live: { label: 'Live', interval: '1 minute', bucketMs: MIN, day: false },
  today: { label: 'Today', interval: '5 minutes', bucketMs: 5 * MIN, day: false },
  '24h': { label: '24 h', interval: '5 minutes', bucketMs: 5 * MIN, day: false },
  '7d': { label: '7 days', interval: '1 hour', bucketMs: HOUR, day: true },
};

export function rangeFrom(key, now = Date.now()) {
  if (key === 'live') return now - LIVE_WINDOW_MS;
  if (key === 'today') { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); }
  if (key === '24h') return now - DAY;
  return now - 7 * DAY;
}

const EMPTY = { ts: null, soc: null, current: null, speed: null, rpm: null, motorTemp: null, controllerTemp: null, cellTemp: null, spreadMv: null };

function spread(max, min) {
  const a = toNum(max), b = toNum(min);
  return a === null || b === null ? null : Math.round((a - b) * 1000);
}

export function rowToPoint(r) {
  return {
    ts: new Date(r.time_bucket).getTime(),
    soc: toNum(r.soc),
    current: toNum(r.battery_current),
    speed: toNum(r.speed),
    rpm: toNum(r.motor_rpm),
    motorTemp: toNum(r.motor_temp),
    controllerTemp: toNum(r.controller_temp),
    cellTemp: toNum(r.max_cell_temp),
    spreadMv: spread(r.max_cell_voltage, r.min_cell_voltage),
  };
}

export function rowsToPoints(rows) {
  return (Array.isArray(rows) ? rows : [])
    .filter(r => r && r.time_bucket && !Number.isNaN(new Date(r.time_bucket).getTime()))
    .map(rowToPoint)
    .sort((a, b) => a.ts - b.ts);
}

/* One live stream packet -> the same point shape. */
export function packetToPoint(p) {
  if (!p) return null;
  const ts = p.recorded_at ? new Date(p.recorded_at).getTime() : NaN;
  if (Number.isNaN(ts)) return null;
  return {
    ts,
    soc: toNum(p.battery?.soc),
    current: toNum(p.battery?.current),
    speed: toNum(p.general?.speed),
    rpm: toNum(p.motor?.rpm),
    motorTemp: toNum(p.motor?.motor_temp),
    controllerTemp: toNum(p.motor?.controller_temp),
    cellTemp: toNum(p.battery?.max_cell_temp),
    spreadMv: spread(p.battery?.max_cell_voltage, p.battery?.min_cell_voltage),
  };
}

/* Merge two point lists, de-duplicated by timestamp, oldest first, trimmed to the window. */
export function mergePoints(a, b, now, windowMs = LIVE_WINDOW_MS) {
  const cutoff = now - windowMs;
  const map = new Map();
  [...a, ...b].forEach(p => { if (p.ts >= cutoff) map.set(p.ts, p); });
  return [...map.values()].sort((x, y) => x.ts - y.ts);
}

/* Insert an empty point after any hole wider than `factor` buckets so lines break. */
export function insertGaps(points, bucketMs, factor = 2.5) {
  const out = [];
  points.forEach((p, i) => {
    if (i > 0 && p.ts - points[i - 1].ts > bucketMs * factor) out.push({ ...EMPTY, ts: points[i - 1].ts + bucketMs });
    out.push(p);
  });
  return out;
}

const vals = (points, key) => points.map(p => p[key]).filter(v => v !== null && v !== undefined);
const last = arr => (arr.length ? arr[arr.length - 1] : null);
const avg = arr => (arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : null);

export function speedSummary(points) {
  const v = vals(points, 'speed');
  const moving = v.filter(x => x > 1);
  return { now: last(v), avgMoving: avg(moving), max: v.length ? Math.max(...v) : null };
}

export function socSummary(points) {
  const v = vals(points, 'soc');
  return { now: last(v), used: v.length ? Math.max(0, v[0] - v[v.length - 1]) : null };
}

export function currentSummary(points) {
  const v = vals(points, 'current');
  return {
    now: last(v),
    peakCharge: v.length ? Math.max(0, ...v) : null,
    peakDraw: v.length ? Math.max(0, ...v.map(x => -x)) : null,
  };
}

export function tempSummary(points) {
  const keys = ['motorTemp', 'controllerTemp', 'cellTemp'];
  const now = keys.map(k => last(vals(points, k))).filter(v => v !== null);
  const all = keys.flatMap(k => vals(points, k));
  return { hottestNow: now.length ? Math.max(...now) : null, peak: all.length ? Math.max(...all) : null };
}

export function spreadSummary(points) {
  const v = vals(points, 'spreadMv');
  return { now: last(v), max: v.length ? Math.max(...v) : null };
}

export const hasData = (points, keys) => points.some(p => keys.some(k => p[k] !== null && p[k] !== undefined));

/* ---- axes ---- */
function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
}

/* Padded "nice" domain + ticks. opts: { floor, ceil, include: [numbers that must be inside] }. */
export function niceDomain(values, { floor = null, ceil = null, include = [], count = 4 } = {}) {
  const v = [...values.filter(x => x !== null && x !== undefined), ...include];
  if (!v.length) return { domain: [0, 1], ticks: [0, 1] };
  let lo = Math.min(...v), hi = Math.max(...v);
  if (hi === lo) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.08;
  if (!include.includes(lo)) lo -= pad;
  if (!include.includes(hi)) hi += pad;
  const step = niceStep((hi - lo) / count);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  if (floor !== null) lo = Math.max(lo, floor);
  if (ceil !== null) hi = Math.min(hi, ceil);
  const ticks = [];
  for (let t = lo; t <= hi + step / 1e6; t += step) ticks.push(Math.round(t * 1e6) / 1e6);
  return { domain: [lo, hi], ticks };
}

const STEPS = [5 * MIN, 10 * MIN, 15 * MIN, 30 * MIN, HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY];

/* Clock-aligned (local time) ticks, at most `max` of them. */
export function timeTicks(from, to, max = 6) {
  const span = to - from;
  const step = STEPS.find(s => span / s <= max) || DAY;
  const base = new Date(from); base.setHours(0, 0, 0, 0);
  const ticks = [];
  for (let t = base.getTime(); t <= to; t += step) if (t >= from) ticks.push(t);
  return ticks;
}

/* ---- fault markers ---- */
export function faultMarkers(events, from, to) {
  return (events || [])
    .map(e => ({ ts: new Date(e.activated_at).getTime(), code: e.fault_code }))
    .filter(e => !Number.isNaN(e.ts) && e.ts >= from && e.ts <= to)
    .sort((a, b) => a.ts - b.ts);
}

/* Fault codes whose activation falls in the bucket starting at `ts`. */
export function faultsAt(markers, ts, bucketMs) {
  return [...new Set(markers.filter(m => m.ts >= ts && m.ts < ts + bucketMs).map(m => m.code))];
}

/* ---- table view ---- */
export function tableRows(points, keys, cap = 50) {
  return points.filter(p => keys.some(k => p[k] !== null && p[k] !== undefined)).slice(-cap).reverse();
}
