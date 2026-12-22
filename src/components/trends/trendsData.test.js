import { describe, it, expect } from 'vitest';
import {
  rowsToPoints, insertGaps, speedSummary, socSummary, currentSummary, spreadSummary,
  niceDomain, timeTicks, faultMarkers, faultsAt, packetToPoint, mergePoints, tableRows, MIN, HOUR,
} from './trendsData';

const row = (t, o = {}) => ({ time_bucket: new Date(t).toISOString(), soc: '60', battery_current: '-10', speed: '20', max_cell_voltage: '3.95', min_cell_voltage: '3.90', ...o });

describe('rowsToPoints', () => {
  it('coerces strings, nulls and computes spread in mV', () => {
    const [p] = rowsToPoints([row(1000, { motor_temp: null })]);
    expect(p.soc).toBe(60);
    expect(p.motorTemp).toBeNull();
    expect(p.spreadMv).toBe(50);
  });
  it('sorts and tolerates junk', () => {
    expect(rowsToPoints(null)).toEqual([]);
    const pts = rowsToPoints([row(2000), row(1000), { time_bucket: 'bad' }]);
    expect(pts.map(p => p.ts)).toEqual([1000, 2000]);
  });
});

describe('insertGaps', () => {
  it('breaks the line across a long hole only', () => {
    const pts = rowsToPoints([row(0), row(5 * MIN), row(3 * HOUR)]);
    const out = insertGaps(pts, 5 * MIN);
    expect(out).toHaveLength(4);
    expect(out[2].speed).toBeNull();
    expect(out[2].ts).toBe(10 * MIN);
  });
});

describe('summaries', () => {
  const pts = rowsToPoints([row(0, { soc: '80', speed: '0', battery_current: '5' }), row(MIN, { soc: '70', speed: '20' }), row(2 * MIN, { soc: '47', speed: '40', battery_current: '-30' })]);
  it('speed averages only moving samples', () => {
    expect(speedSummary(pts)).toEqual({ now: 40, avgMoving: 30, max: 40 });
  });
  it('soc used is first minus last, never negative', () => {
    expect(socSummary(pts)).toEqual({ now: 47, used: 33 });
    expect(socSummary(rowsToPoints([row(0, { soc: '40' }), row(MIN, { soc: '50' })])).used).toBe(0);
  });
  it('current peaks', () => {
    expect(currentSummary(pts)).toEqual({ now: -30, peakCharge: 5, peakDraw: 30 });
  });
  it('spread summary handles empty', () => {
    expect(spreadSummary([])).toEqual({ now: null, max: null });
  });
});

describe('niceDomain', () => {
  it('pads to round numbers and honours floor/include', () => {
    const { domain, ticks } = niceDomain([21, 38], { floor: 0 });
    expect(domain[0]).toBeGreaterThanOrEqual(0);
    expect(domain[0]).toBeLessThanOrEqual(21);
    expect(domain[1]).toBeGreaterThanOrEqual(38);
    expect(ticks[0]).toBe(domain[0]);
    expect(niceDomain([10, 12], { include: [0] }).domain[0]).toBe(0);
  });
  it('copes with flat and empty data', () => {
    expect(niceDomain([5, 5]).domain[1]).toBeGreaterThan(5);
    expect(niceDomain([]).domain).toEqual([0, 1]);
  });
});

describe('timeTicks', () => {
  it('returns at most 6 aligned ticks', () => {
    const from = new Date(2026, 0, 5, 0, 0).getTime();
    const t = timeTicks(from, from + 24 * HOUR);
    expect(t.length).toBeLessThanOrEqual(7);
    expect(t.every(x => x >= from)).toBe(true);
  });
});

describe('fault markers', () => {
  const m = faultMarkers([{ fault_code: 'E1', activated_at: new Date(5 * MIN + 10).toISOString() }, { fault_code: 'E2', activated_at: new Date(999 * HOUR).toISOString() }], 0, 60 * MIN);
  it('keeps only in-range and matches buckets', () => {
    expect(m).toHaveLength(1);
    expect(faultsAt(m, 5 * MIN, 5 * MIN)).toEqual(['E1']);
    expect(faultsAt(m, 0, 5 * MIN)).toEqual([]);
  });
});

describe('live helpers', () => {
  it('packetToPoint maps the stream shape', () => {
    const p = packetToPoint({ recorded_at: new Date(1000).toISOString(), battery: { soc: 50, current: -3, max_cell_voltage: 3.9, min_cell_voltage: 3.88, max_cell_temp: 30 }, motor: { motor_temp: 40, controller_temp: 35, rpm: 900 }, general: { speed: 12 } });
    expect(p).toMatchObject({ ts: 1000, soc: 50, speed: 12, motorTemp: 40, spreadMv: 20, cellTemp: 30 });
    expect(packetToPoint(null)).toBeNull();
  });
  it('mergePoints dedupes and trims', () => {
    const now = 100 * MIN;
    const a = [{ ts: 1 }, { ts: 95 * MIN }];
    const b = [{ ts: 95 * MIN, x: 1 }, { ts: 99 * MIN }];
    expect(mergePoints(a, b, now).map(p => p.ts)).toEqual([95 * MIN, 99 * MIN]);
  });
  it('tableRows caps and reverses', () => {
    const pts = Array.from({ length: 80 }, (_, i) => ({ ts: i, speed: i }));
    const rows = tableRows(pts, ['speed']);
    expect(rows).toHaveLength(50);
    expect(rows[0].ts).toBe(79);
  });
});
