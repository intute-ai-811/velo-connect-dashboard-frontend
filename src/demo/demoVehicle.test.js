import { describe, it, expect } from 'vitest';
import { DEMO_ID, isDemo, demoPacket, demoRow, demoResponse } from './demoVehicle';

const T = Date.parse('2026-12-21T06:35:00Z'); // 5-min aligned, not on a fault boundary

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
  it('stops, then raises a fault once per 20-minute cycle', () => {
    const cycle = Math.floor(T / 1_200_000) * 1_200_000;
    expect(demoPacket(cycle + 610_000).general.faults).toEqual(['MOTOR_OVER_TEMP']);
    expect(demoPacket(cycle + 610_000).motor.motor_temp).toBe(92);
    expect(demoPacket(cycle + 700_000).general.faults).toBe(null);
    const lap = Math.floor(T / 300_000) * 300_000;
    expect(demoPacket(lap + 10_000).general.speed).toBe(0);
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
    expect(fe.total).toBe(72);
    expect(fe.events).toHaveLength(5);
    expect(Date.parse(fe.events[0].activated_at)).toBeGreaterThan(Date.parse(fe.events[1].activated_at));
    expect(demoResponse(`${base}/faults`, {}, T)).toEqual([]);
    expect(demoResponse(`${base}/unknown`, {}, T)).toBe(null);
  });
});
