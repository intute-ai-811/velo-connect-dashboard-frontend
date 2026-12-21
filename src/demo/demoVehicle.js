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

/* A working day: drives 07:00–21:00 local time, parked and charged overnight. */
const DAY_START = 7 * 3600, DAY_END = 21 * 3600, KMH_AVG = 18;
const EPOCH_DAY = new Date(2026, 0, 1).getTime();
function secOfDay(t) {
  const d = new Date(t);
  return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000;
}
const operating = sd => sd >= DAY_START && sd < DAY_END;
const speedAt = sd => (!operating(sd) || sd % 300 < 40 ? 0 : r1(24 + 12 * Math.sin((2 * Math.PI * sd) / 120)));
const faultAt = sd => operating(sd) && sd % 3600 >= 1800 && sd % 3600 < 1860;   // 60 s at hh:30
function socAt(sd) {
  if (!operating(sd)) return { soc: 92, charging: false };
  const c = (sd - DAY_START) % 18600;         // 5 h drain, then a 10-min battery swap
  return c < 18000 ? { soc: 92 - (72 * c) / 18000, charging: false } : { soc: 20 + (72 * (c - 18000)) / 600, charging: true };
}
function odoAt(t, sd) {
  const d = new Date(t); d.setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.round((d.getTime() - EPOCH_DAY) / 86_400_000));
  const today = Math.min(Math.max(sd - DAY_START, 0), DAY_END - DAY_START) / 3600;
  return 12480 + (days * 14 + today) * KMH_AVG;
}

export function demoPacket(t = Date.now()) {
  const sd = secOfDay(t);
  const speed = speedAt(sd);
  const { soc, charging } = socAt(sd);
  const fault = faultAt(sd);
  const ang = operating(sd) ? (2 * Math.PI * (sd % 900)) / 900 : 0;
  const motorTemp = fault ? 92 : r1(45 + 0.8 * speed + 10 * Math.sin(sd / 600));
  const cell = 3.2 + 0.0045 * soc;
  return {
    recorded_at: new Date(t).toISOString(), is_live: true, status: 'live', age_seconds: 0,
    battery: {
      soc: r1(soc), current: charging ? 15 : speed ? r1(-(8 + speed * 0.6)) : -0.5,
      max_cell_voltage: r3(cell + 0.009), min_cell_voltage: r3(cell - 0.009),
      max_cell_temp: r1(31 + speed / 12), min_cell_temp: r1(29 + speed / 14),
      available_energy: Math.round(soc * 72), drive_current_limit: 120, regen_current_limit: 40,
    },
    motor: { controller_temp: r1(motorTemp - 8), motor_temp: motorTemp, rpm: Math.round(speed * 82), rms_current: r1(speed * 1.4), capacitor_voltage: r1(48 + soc * 0.06) },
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
    const p = demoPacket(Math.min(b + step / 2, to));
    rows.push({
      time_bucket: new Date(b).toISOString(), soc: p.battery.soc, battery_current: p.battery.current,
      max_cell_voltage: p.battery.max_cell_voltage, min_cell_voltage: p.battery.min_cell_voltage,
      max_cell_temp: p.battery.max_cell_temp, min_cell_temp: p.battery.min_cell_temp,
      controller_temp: p.motor.controller_temp, motor_temp: p.motor.motor_temp, motor_rpm: p.motor.rpm,
      rms_current: p.motor.rms_current, speed: p.general.speed, odometer: p.general.odometer,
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
  const top = new Date(to); top.setMinutes(0, 0, 0);
  for (let h = top.getTime(); h + 1_800_000 >= from; h -= 3_600_000) {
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
