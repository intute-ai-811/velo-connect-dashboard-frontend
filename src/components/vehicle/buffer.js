// buffer.js — rolling window of live samples for the Overview sparklines.
export const WINDOW_MS = 10 * 60_000;
export const MAX_SAMPLES = 600;

export function sampleFrom(p) {
  if (!p) return null;
  const t = Date.parse(p.recorded_at);
  if (!Number.isFinite(t)) return null;
  return { t, speed: p.general?.speed ?? null, rpm: p.motor?.rpm ?? null, motorTemp: p.motor?.motor_temp ?? null, throttle: p.general?.throttle ?? null };
}

export function pushSample(buf, s, windowMs = WINDOW_MS, max = MAX_SAMPLES) {
  if (!s || !Number.isFinite(s.t)) return buf;
  if (buf.length && buf[buf.length - 1].t >= s.t) return buf;
  const next = buf.filter(x => x.t >= s.t - windowMs);
  next.push(s);
  return next.length > max ? next.slice(next.length - max) : next;
}
