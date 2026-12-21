// todaySummary.js — "Today" card numbers from /analytics rows (5-minute buckets).
import { toNum } from '../../ui/status';

export function todaySummary(rows, bucketMinutes = 5) {
  const pts = (rows ?? []).map(r => ({ soc: toNum(r.soc), speed: toNum(r.speed), odo: toNum(r.odometer) }));
  const odos = pts.map(p => p.odo).filter(v => v !== null && v > 0);
  const distanceKm = odos.length ? Math.round((Math.max(...odos) - Math.min(...odos)) * 10) / 10 : null;
  const moving = pts.filter(p => p.speed !== null && p.speed > 1);
  const avgMovingSpeed = moving.length ? Math.round(moving.reduce((s, p) => s + p.speed, 0) / moving.length) : null;
  let socUsed = null, prev = null;
  for (const p of pts) {
    if (p.soc === null) continue;
    if (socUsed === null) socUsed = 0;
    if (prev !== null && p.soc < prev) socUsed += prev - p.soc;
    prev = p.soc;
  }
  return { distanceKm, driveMinutes: moving.length * bucketMinutes, avgMovingSpeed, socUsed };
}
