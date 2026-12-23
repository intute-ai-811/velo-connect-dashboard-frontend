/* One simulated vehicle for showcases. Pure functions of time, so every
   screen (hero, Overview, detail tabs) agrees. Disable with VITE_DEMO_VEHICLE=false. */
export const DEMO_ID = 'DEMO-3W-001';
export const DEMO_ENABLED = import.meta.env.VITE_DEMO_VEHICLE !== 'false';
export const isDemo = id => id === DEMO_ID;

/* The demo loop is centred on the presenter's own location (browser geolocation,
   asked once by the admin fleet page, cached in localStorage). Falls back to
   Connaught Place, New Delhi, if location is denied, unavailable or slow. */
const DEFAULT_CENTER = [28.6315, 77.2167];
const CENTER_KEY = 'demoCenter';
function savedCenter() {
  try {
    const c = JSON.parse(localStorage.getItem(CENTER_KEY));
    return Array.isArray(c) && c.length === 2 && c.every(Number.isFinite) ? c : null;
  } catch { return null; }
}
let CENTER = (typeof localStorage !== 'undefined' && savedCenter()) || DEFAULT_CENTER;
export const demoCenter = () => CENTER;

let locating = null;
/* Resolves with the centre to use; never rejects; at most one prompt per page load. */
export function locateDemo(timeoutMs = 4000) {
  if (locating) return locating;
  locating = new Promise(resolve => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) { resolve(CENTER); return; }
    const timer = setTimeout(() => resolve(CENTER), timeoutMs);
    navigator.geolocation.getCurrentPosition(
      pos => {
        CENTER = [Math.round(pos.coords.latitude * 1e4) / 1e4, Math.round(pos.coords.longitude * 1e4) / 1e4];
        try { localStorage.setItem(CENTER_KEY, JSON.stringify(CENTER)); } catch { /* storage blocked */ }
        clearTimeout(timer);
        resolve(CENTER);
      },
      () => { clearTimeout(timer); resolve(CENTER); },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 3_600_000 },
    );
  });
  return locating;
}
const r1 = v => Math.round(v * 10) / 10;
const r3 = v => Math.round(v * 1000) / 1000;
const r6 = v => Math.round(v * 1e6) / 1e6;
const INTERVAL_SECONDS = { '1 minute': 60, '5 minutes': 300, '15 minutes': 900, '1 hour': 3600, '1 day': 86400 };

/* A believable working day (local time): two shifts, 08:00–13:00 and 14:00–20:00,
   with a lunch break between. Every 2.5 minutes it drives ~110 s and stops ~40 s
   for passengers; traffic slows it down and speeds it up over the hour. One battery lasts the day (95% → 18%, ~119 km); it charges
   20:00–23:00 and sits at 95% overnight. Motor over-temp at 10:30, 15:30 and 18:30. */
const SHIFTS = [[8 * 3600, 13 * 3600], [14 * 3600, 20 * 3600]];
const CYCLE = 150, DRIVE = 110, KMH_AVG = 15;
const SOC_FULL = 95, SOC_EMPTY = 18, CHARGE_START = 20 * 3600, CHARGE_S = 3 * 3600;
const FAULT_HOURS = [10, 15, 18];
const EPOCH_DAY = new Date(2026, 0, 1).getTime();
function realSecOfDay(t) {
  const d = new Date(t);
  return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000;
}

/* Showcase clock: the demo runs on its own clock, shifted once per page load so
   "now" always lands inside a shift with a few hours of driving left, whatever
   the real time. History stays consistent (same shift), and Today stays realistic. */
export function showcaseOffset(now = Date.now()) {
  const sd = realSecOfDay(now);
  const target = sd < 8.5 * 3600 ? 10 * 3600 : sd >= 13 * 3600 && sd < 14 * 3600 ? 14 * 3600 + 300 : sd > 16 * 3600 ? 16 * 3600 : sd;   // ≥ 4 h of driving left
  return Math.round((sd - target) / 60) * 60_000;
}
let CLOCK_OFFSET = typeof window === 'undefined' ? 0 : showcaseOffset();
export const setDemoClockOffset = ms => { CLOCK_OFFSET = ms; };
const vclock = t => t - CLOCK_OFFSET;
const secOfDay = t => realSecOfDay(vclock(t));
/* Small deterministic wobble so live numbers never sit perfectly still. */
const wob = (t, periodS) => Math.sin((2 * Math.PI * t) / (periodS * 1000));
const onDuty = sd => SHIFTS.some(([a, b]) => sd >= a && sd < b);
const driving = sd => onDuty(sd) && sd % CYCLE < DRIVE;
/* Seconds spent driving since midnight. */
function drivenSeconds(sd) {
  let total = 0;
  for (const [a, b] of SHIFTS) {
    const s = Math.min(Math.max(sd, a), b) - a;
    total += Math.floor(s / CYCLE) * DRIVE + Math.min(s % CYCLE, DRIVE);
  }
  return total;
}
const DAY_DRIVE = drivenSeconds(24 * 3600);
const DAY_KM = (DAY_DRIVE * KMH_AVG) / 3600;
const traffic = sd => 1 + 0.3 * Math.sin((2 * Math.PI * sd) / 5400);   // 90-min ebb and flow
const speedAt = sd => (driving(sd) ? r1(Math.max(4, KMH_AVG * traffic(sd) + 5 * Math.sin((2 * Math.PI * sd) / 55))) : 0);
const faultAt = sd => onDuty(sd) && FAULT_HOURS.includes(Math.floor(sd / 3600)) && sd % 3600 >= 1800 && sd % 3600 < 1860;
function socAt(sd) {
  if (sd < CHARGE_START) return { soc: SOC_FULL - ((SOC_FULL - SOC_EMPTY) * drivenSeconds(sd)) / DAY_DRIVE, charging: false };
  const c = sd - CHARGE_START;
  return c < CHARGE_S ? { soc: SOC_EMPTY + ((SOC_FULL - SOC_EMPTY) * c) / CHARGE_S, charging: true } : { soc: SOC_FULL, charging: false };
}
function odoAt(t, sd) {
  const d = new Date(vclock(t)); d.setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.round((d.getTime() - EPOCH_DAY) / 86_400_000));
  return 12480 + days * DAY_KM + (drivenSeconds(sd) * KMH_AVG) / 3600;
}

export function demoPacket(t = Date.now()) {
  const sd = secOfDay(t);
  const speed = speedAt(sd);
  const { soc, charging } = socAt(sd);
  const fault = faultAt(sd);
  const ang = (2 * Math.PI * (drivenSeconds(sd) % 1600)) / 1600;   // ~8 km loop, only moves while driving
  // Warms up through a shift, cools to ambient when parked.
  const motorTemp = fault ? 92 : onDuty(sd) ? r1(48 + 0.6 * speed + 6 * Math.sin((2 * Math.PI * sd) / 5400) + 0.4 * wob(t, 17)) : 32;
  const cell = 3.2 + 0.0045 * soc + 0.0015 * wob(t, 23);
  return {
    recorded_at: new Date(t).toISOString(), is_live: true, status: 'live', age_seconds: 0,
    battery: {
      soc: r1(soc), current: charging ? r1(15 + 0.3 * wob(t, 11)) : speed ? r1(-(8 + speed * 0.6) + 0.5 * wob(t, 7)) : -0.5,
      max_cell_voltage: r3(cell + 0.009 + 0.001 * wob(t, 13)), min_cell_voltage: r3(cell - 0.009),
      max_cell_temp: r1(31 + speed / 12 + 0.2 * wob(t, 29)), min_cell_temp: r1(29 + speed / 14 + 0.2 * wob(t, 31)),
      available_energy: Math.round(soc * 72), drive_current_limit: 120, regen_current_limit: 40,
    },
    motor: { controller_temp: r1(motorTemp - 8), motor_temp: motorTemp, rpm: Math.round(speed * 82), rms_current: r1(speed * 1.4), capacitor_voltage: r1(48 + soc * 0.06 + 0.1 * wob(t, 19)) },
    general: { faults: fault ? ['MOTOR_OVER_TEMP'] : null, throttle: speed ? Math.round(30 + speed) : 0, brake: speed ? 0 : 100, speed, odometer: r1(odoAt(t, sd)) },
    location: { latitude: r6(CENTER[0] + 0.012 * Math.sin(ang)), longitude: r6(CENTER[1] + 0.016 * Math.cos(ang)) },
  };
}

export function demoRow(t = Date.now()) {
  const p = demoPacket(t);
  return {
    vehicle_no: DEMO_ID, make: 'Demo', model: 'E-Rickshaw (simulated)', company_name: 'Demo fleet', date_of_deployment: null,
    last_seen: p.recorded_at, soc: p.battery.soc, speed: p.general.speed, faults: p.general.faults,
    latitude: p.location.latitude, longitude: p.location.longitude, is_live: true, status: 'live', age_seconds: 0,
  };
}

function analytics(from, to, interval) {
  const step = (INTERVAL_SECONDS[interval] || 300) * 1000;
  const rows = [];
  for (let b = Math.floor(from / step) * step; b < to && rows.length < 2000; b += step) {
    /* Real buckets are averages; sample the bucket every 30 s so the demo history
       looks like the real thing instead of aliasing the drive/stop cycle. */
    const end = Math.min(b + step, to), ts = [];
    for (let t = b + 15_000; t < end; t += 30_000) ts.push(t);
    if (!ts.length) ts.push(Math.min(b + step / 2, to));
    const ps = ts.map(t => demoPacket(t));
    const avg = f => r1(ps.reduce((s, q) => s + f(q), 0) / ps.length);
    const p = ps[ps.length - 1];
    rows.push({
      time_bucket: new Date(b).toISOString(), soc: avg(q => q.battery.soc), battery_current: avg(q => q.battery.current),
      max_cell_voltage: p.battery.max_cell_voltage, min_cell_voltage: p.battery.min_cell_voltage,
      max_cell_temp: avg(q => q.battery.max_cell_temp), min_cell_temp: avg(q => q.battery.min_cell_temp),
      controller_temp: avg(q => q.motor.controller_temp), motor_temp: avg(q => q.motor.motor_temp), motor_rpm: Math.round(avg(q => q.motor.rpm)),
      rms_current: avg(q => q.motor.rms_current), speed: avg(q => q.general.speed), odometer: p.general.odometer,
    });
  }
  return rows;
}

function location(from, to, limit) {
  const n = Math.min(Math.max(parseInt(limit, 10) || 500, 1), 5000);
  const start = Math.max(from, to - (n - 1) * 10_000);
  const out = [];
  for (let t = start; t <= to && out.length < n; t += 10_000) {
    const p = demoPacket(t);
    out.push({ recorded_at: p.recorded_at, latitude: p.location.latitude, longitude: p.location.longitude, speed: p.general.speed });
  }
  return out;
}

function faultEvents(from, to, limit, offset) {
  const events = [];
  // Faults happen at hh:30 on the demo clock; walk its hours, report real times.
  const top = new Date(vclock(to)); top.setMinutes(0, 0, 0);
  for (let h = top.getTime() + CLOCK_OFFSET; h + 1_800_000 >= from; h -= 3_600_000) {
    const a = h + 1_800_000, d = a + 60_000;
    if (a > to || a < from || !faultAt(secOfDay(a))) continue;
    const pa = demoPacket(a), active = d > to;
    events.push({
      fault_event_id: `demo-${a}`, fault_code: 'MOTOR_OVER_TEMP',
      activated_at: new Date(a).toISOString(), deactivated_at: active ? null : new Date(d).toISOString(),
      duration_seconds: active ? null : 60, is_active: active,
      speed_at_activation: pa.general.speed, soc_at_activation: pa.battery.soc,
      speed_at_deactivation: active ? null : demoPacket(d).general.speed, soc_at_deactivation: active ? null : demoPacket(d).battery.soc,
    });
  }
  const lim = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500), off = Math.max(parseInt(offset, 10) || 0, 0);
  return { events: events.slice(off, off + lim), total: events.length, limit: lim, offset: off };
}

/* Response body for a GET on /api/vehicles/DEMO-3W-001/<kind>, or null if unknown. */
export function demoResponse(url, params = {}, now = Date.now()) {
  const kind = url.match(/\/api\/vehicles\/[^/]+\/([a-z-]+)/)?.[1];
  const to = params.to ? Date.parse(params.to) : now;
  const fromOr = ms => (params.from ? Date.parse(params.from) : to - ms);
  switch (kind) {
    case 'live': return demoPacket(now);
    case 'analytics': return analytics(fromOr(86_400_000), to, params.interval);
    case 'location': return location(fromOr(86_400_000), to, params.limit);
    case 'fault-events': return faultEvents(fromOr(30 * 86_400_000), to, params.limit, params.offset);
    case 'faults': return [];
    default: return null;
  }
}

export const isDemoUrl = url => typeof url === 'string' && url.includes(`/api/vehicles/${DEMO_ID}/`);

/* axios adapter: answers demo URLs locally, never touching the network. */
export async function demoAdapter(config) {
  const data = demoResponse(config.url, config.params || {});
  if (data === null) {
    const err = new Error('Not found');
    err.response = { status: 404, data: { error: 'Not found' } };
    throw err;
  }
  return { data, status: 200, statusText: 'OK', headers: {}, config, request: {} };
}
