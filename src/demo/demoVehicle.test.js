import { describe, it, expect } from 'vitest';
import { DEMO_ID, isDemo, demoPacket, demoRow, demoResponse } from './demoVehicle';

const T = new Date(2026, 11, 21, 12, 5).getTime(); // local 12:05, inside operating hours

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
    expect(p.battery.soc).toBeLessThanOrEqual(92);
    expect(Math.abs(p.location.latitude - 28.6315)).toBeLessThan(0.02);
  });
  it('stops every 5 min, faults at hh:30, parks overnight', () => {
    const at = (h, m, s = 0) => new Date(2026, 11, 21, h, m, s).getTime();
    expect(demoPacket(at(12, 30, 10)).general.faults).toEqual(['MOTOR_OVER_TEMP']);
    expect(demoPacket(at(12, 30, 10)).motor.motor_temp).toBe(92);
    expect(demoPacket(at(12, 45)).general.faults).toBe(null);
    expect(demoPacket(at(12, 5, 10)).general.speed).toBe(0);
    expect(demoPacket(at(12, 7)).general.speed).toBeGreaterThan(0);
    expect(demoPacket(at(23, 0)).general.speed).toBe(0);
    expect(demoPacket(at(23, 30, 10)).general.faults).toBe(null);
    expect(demoPacket(at(23, 0)).battery.soc).toBe(92);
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
    expect(fe.total).toBe(14);   // 07:30–20:30, one per operating hour
    expect(fe.events).toHaveLength(5);
    expect(Date.parse(fe.events[0].activated_at)).toBeGreaterThan(Date.parse(fe.events[1].activated_at));
    expect(demoResponse(`${base}/faults`, {}, T)).toEqual([]);
    expect(demoResponse(`${base}/unknown`, {}, T)).toBe(null);
  });
});
