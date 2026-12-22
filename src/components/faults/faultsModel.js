/* Pure helpers for the Faults tab: no React, no DOM. */

const KNOWN = {
  MOTOR_OVER_TEMP: 'Motor over-temperature',
  BATTERY_OVER_TEMP: 'Battery over-temperature',
  BATTERY_LOW: 'Battery low',
  OVER_VOLTAGE: 'Over-voltage',
  UNDER_VOLTAGE: 'Under-voltage',
  OVER_CURRENT: 'Over-current',
  CONTROLLER_FAULT: 'Controller fault',
  BMS_COMM_LOSS: 'BMS communication lost',
};

const HOUR = 3_600_000;
const DAY = 86_400_000;

/* MOTOR_OVER_TEMP -> "Motor over-temperature"; unknown codes: split on _ and sentence-case. */
export function prettyCode(code) {
  if (!code) return 'Unknown fault';
  const key = String(code).trim();
  if (KNOWN[key.toUpperCase()]) return KNOWN[key.toUpperCase()];
  const words = key.split(/[_\s]+/).filter(Boolean).map(w => w.toLowerCase());
  if (!words.length) return 'Unknown fault';
  const s = words.join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* 45 -> "45 s", 60 -> "1 min", 7500 -> "2 h 5 min", active -> "Ongoing". */
export function durationText(seconds, isActive = false) {
  if (isActive) return 'Ongoing';
  if (seconds == null || Number.isNaN(Number(seconds))) return '-';
  const s = Math.round(Number(seconds));
  if (s < 60) return `${Math.max(s, 0)} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/* Seconds a fault has lasted; open faults run until `nowMs`. */
export function eventSeconds(e, nowMs) {
  if (e.duration_seconds != null && !e.is_active) return Number(e.duration_seconds) || 0;
  const a = Date.parse(e.activated_at);
  if (Number.isNaN(a)) return 0;
  const d = e.deactivated_at ? Date.parse(e.deactivated_at) : nowMs;
  return Math.max(0, Math.round((d - a) / 1000));
}

export function startOfDay(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
export function startOfHour(ms) {
  const d = new Date(ms);
  d.setMinutes(0, 0, 0);
  return d.getTime();
}

/* Distinct codes, alphabetical. */
export function distinctCodes(events) {
  return [...new Set(events.map(e => e.fault_code))].sort();
}

/* Fixed code -> series slot. At most 3 codes get their own slot, the rest fold into "Other". */
export function seriesKeys(events, max = 3) {
  const codes = distinctCodes(events);
  return codes.length <= max ? codes : null; // null = do not stack
}

/* One bucket per day (or hour) from `fromMs` to `toMs`, zero buckets included. */
export function bucketEvents(events, fromMs, toMs, unit = 'day') {
  const step = unit === 'hour' ? HOUR : DAY;
  const first = unit === 'hour' ? startOfHour(fromMs) : startOfDay(fromMs);
  const buckets = [];
  // Step by calendar so DST days stay aligned.
  for (let t = first; t <= toMs; ) {
    buckets.push({ start: t, end: 0, count: 0, byCode: {} });
    const next = unit === 'hour' ? t + step : (() => { const d = new Date(t); d.setDate(d.getDate() + 1); d.setHours(0, 0, 0, 0); return d.getTime(); })();
    buckets[buckets.length - 1].end = next;
    t = next;
  }
  for (const e of events) {
    const a = Date.parse(e.activated_at);
    if (Number.isNaN(a)) continue;
    const b = buckets.find(x => a >= x.start && a < x.end);
    if (!b) continue;
    b.count += 1;
    b.byCode[e.fault_code] = (b.byCode[e.fault_code] || 0) + 1;
  }
  return buckets;
}

export function inBucket(e, bucket) {
  if (!bucket) return true;
  const a = Date.parse(e.activated_at);
  return a >= bucket.start && a < bucket.end;
}

export function summarize(events, nowMs = Date.now()) {
  const counts = {};
  let seconds = 0;
  let active = 0;
  for (const e of events) {
    counts[e.fault_code] = (counts[e.fault_code] || 0) + 1;
    seconds += eventSeconds(e, nowMs);
    if (e.is_active) active += 1;
  }
  const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return {
    count: events.length,
    active,
    top: ranked.length ? { code: ranked[0][0], count: ranked[0][1] } : null,
    totalSeconds: seconds,
  };
}

/* Total time in fault: "45 min", "3 h 10 min", "-" when none. */
export function totalTimeText(seconds) {
  if (!seconds) return '0 min';
  if (seconds < 60) return `${Math.round(seconds)} s`;
  return durationText(seconds);
}

export function sortNewestFirst(events) {
  return [...events].sort((a, b) => Date.parse(b.activated_at) - Date.parse(a.activated_at));
}

/* "18 km/h · battery 77%"; missing parts are left out. */
export function conditionText(speed, soc) {
  const parts = [];
  if (speed != null && speed !== '' && !Number.isNaN(Number(speed))) parts.push(`${Math.round(Number(speed))} km/h`);
  if (soc != null && soc !== '' && !Number.isNaN(Number(soc))) parts.push(`battery ${Math.round(Number(soc))}%`);
  return parts.join(' · ');
}
