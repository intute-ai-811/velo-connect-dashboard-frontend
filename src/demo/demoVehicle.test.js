import { describe, it, expect } from 'vitest';
import { DEMO_ID, isDemo, demoPacket, demoRow, demoResponse, setDemoClockOffset, showcaseOffset } from './demoVehicle';
import { todaySummary } from '../components/vehicle/todaySummary';

const T = new Date(2026, 11, 21, 12, 5).getTime(); // local 12:05, inside operating hours

setDemoClockOffset(0);   // tests use the plain working-day clock

describe('showcase clock', () => {
  const at = (h, m) => new Date(2026, 11, 21, h, m).getTime();
  it('keeps real time inside a shift, shifts it otherwise', () => {
    expect(showcaseOffset(at(11, 0))).toBe(0);
    expect(showcaseOffset(at(23, 0))).toBe(7 * 3_600_000);         // shows 16:00
    expect(showcaseOffset(at(2, 0))).toBe(-8 * 3_600_000);         // shows 10:00
    expect(showcaseOffset(at(13, 30))).toBe(-(35 * 60_000));       // shows 14:05
  });
  it('at 11 pm the demo is on shift and Today still looks like one working day', () => {
    setDemoClockOffset(showcaseOffset(at(23, 0)));
    try {
      const now = at(23, 0);
      const moving = Array.from({ length: 10 }, (_, i) => demoPacket(now + i * 30_000).general.speed).filter(v => v > 0);
      expect(moving.length).toBeGreaterThan(5);
      const rows = demoResponse(`/api/vehicles/${DEMO_ID}/analytics`, { from: new Date(at(0, 0)).toISOString(), interval: '5 minutes' }, now);
      const s = todaySummary(rows);
      expect(s.distanceKm).toBeGreaterThan(60);
      expect(s.distanceKm).toBeLessThan(130);
      expect(s.socUsed).toBeLessThan(100);
      const fe = demoResponse(`/api/vehicles/${DEMO_ID}/fault-events`, { from: new Date(now - 86_400_000).toISOString() }, now);
      expect(fe.total).toBe(3);
    } finally { setDemoClockOffset(0); }
  });
});

describe('demo vehicle', () => {
  it('identifies the demo id', () => {
    expect(isDemo(DEMO_ID)).toBe(true);
    expect(isDemo('KA01')).toBe(false);
  });
  it('packets are deterministic and complete', () => {
    const p = demoPacket(T);
    expect(demoPacket(T)).toEqual(p);
    expect(Object.keys(p)).toEqual(expect.arrayContaining(['recorded_at', 'battery', 'motor', 'general', 'location']));
    expect(p.battery.soc).toBeGreaterThanOrEqual(18);
    expect(p.battery.soc).toBeLessThanOrEqual(95);
    expect(Math.abs(p.location.latitude - 28.6315)).toBeLessThan(0.02);
  });
  it('drives in shifts, stops for passengers, faults 3x a day, charges overnight', () => {
    const at = (h, m, s = 0) => new Date(2026, 11, 21, h, m, s).getTime();
    expect(demoPacket(at(10, 30, 10)).general.faults).toEqual(['MOTOR_OVER_TEMP']);
    expect(demoPacket(at(10, 30, 10)).motor.motor_temp).toBe(92);
    expect(demoPacket(at(12, 30, 10)).general.faults).toBe(null);
    expect(demoPacket(at(12, 3)).general.speed).toBeGreaterThan(0);
    expect(demoPacket(at(12, 7)).general.speed).toBe(0);       // passenger stop
    expect(demoPacket(at(13, 30)).general.speed).toBe(0);      // lunch
    expect(demoPacket(at(23, 0)).general.speed).toBe(0);
    expect(demoPacket(at(21, 0)).battery.current).toBeGreaterThan(0);   // charging
    expect(demoPacket(at(23, 30)).battery.soc).toBe(95);
    expect(demoPacket(at(7, 0)).battery.soc).toBe(95);
  });
  it('a full day adds up to a realistic Today card', () => {
    const from = new Date(2026, 11, 21, 0, 0).getTime();
    const end = new Date(2026, 11, 21, 23, 59).getTime();
    const rows = demoResponse(`/api/vehicles/${DEMO_ID}/analytics`, { from: new Date(from).toISOString(), interval: '5 minutes' }, end);
    const s = todaySummary(rows);
    expect(s.distanceKm).toBeGreaterThan(100);
    expect(s.distanceKm).toBeLessThan(130);
    expect(s.socUsed).toBeGreaterThan(70);
    expect(s.socUsed).toBeLessThan(78);   // 95% → 18%, one battery, no swap
    expect(s.driveMinutes).toBeLessThanOrEqual(11 * 60);   // two shifts, lunch excluded
    expect(s.avgMovingSpeed).toBeGreaterThan(8);
    expect(s.avgMovingSpeed).toBeLessThan(30);
  });
  it('row has fleet fields', () => {
    expect(demoRow(T)).toMatchObject({ vehicle_no: DEMO_ID, make: 'Demo', last_seen: new Date(T).toISOString() });
  });
  it('answers the vehicle API', () => {
    const base = `/api/vehicles/${DEMO_ID}`;
    expect(demoResponse(`${base}/live`, {}, T).recorded_at).toBe(new Date(T).toISOString());
    const from = new Date(T - 3_600_000).toISOString();
    expect(demoResponse(`${base}/analytics`, { from, interval: '5 minutes' }, T)).toHaveLength(12);
    expect(demoResponse(`${base}/location`, { from, limit: 50 }, T)).toHaveLength(50);
    const fe = demoResponse(`${base}/fault-events`, { from: new Date(T - 86_400_000).toISOString(), limit: 5 }, T);
    expect(fe.total).toBe(3);   // yesterday 15:30, 18:30; today 10:30
    expect(fe.events).toHaveLength(3);
    expect(Date.parse(fe.events[0].activated_at)).toBeGreaterThan(Date.parse(fe.events[1].activated_at));
    expect(demoResponse(`${base}/faults`, {}, T)).toEqual([]);
    expect(demoResponse(`${base}/unknown`, {}, T)).toBe(null);
  });
});
