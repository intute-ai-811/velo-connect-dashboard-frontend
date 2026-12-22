import { describe, it, expect } from 'vitest';
import { prettyCode, durationText, bucketEvents, summarize, seriesKeys, conditionText, inBucket, eventSeconds } from './faultsModel';

const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).toISOString();
const ev = (code, iso, extra = {}) => ({ fault_code: code, activated_at: iso, is_active: false, duration_seconds: 60, ...extra });

describe('prettyCode', () => {
  it('maps known codes', () => expect(prettyCode('MOTOR_OVER_TEMP')).toBe('Motor over-temperature'));
  it('sentence-cases unknown codes', () => expect(prettyCode('ABS_SENSOR_FAIL')).toBe('Abs sensor fail'));
  it('handles empty', () => expect(prettyCode('')).toBe('Unknown fault'));
});

describe('durationText', () => {
  it('formats', () => {
    expect(durationText(60)).toBe('1 min');
    expect(durationText(7500)).toBe('2 h 5 min');
    expect(durationText(7200)).toBe('2 h');
    expect(durationText(30)).toBe('30 s');
    expect(durationText(null, true)).toBe('Ongoing');
    expect(durationText(null)).toBe('-');
  });
});

describe('bucketEvents', () => {
  it('includes zero days', () => {
    const from = new Date(2026, 11, 18, 12).getTime();
    const to = new Date(2026, 11, 22, 9).getTime();
    const events = [ev('A', at(18, 13)), ev('A', at(18, 14)), ev('B', at(21, 10))];
    const b = bucketEvents(events, from, to, 'day');
    expect(b).toHaveLength(5);
    expect(b.map(x => x.count)).toEqual([2, 0, 0, 1, 0]);
    expect(b[0].byCode).toEqual({ A: 2 });
  });
  it('buckets hours', () => {
    const from = new Date(2026, 11, 21, 10, 30).getTime();
    const to = new Date(2026, 11, 21, 13, 10).getTime();
    const b = bucketEvents([ev('A', at(21, 12, 5))], from, to, 'hour');
    expect(b.map(x => x.count)).toEqual([0, 0, 1, 0]);
    expect(inBucket(ev('A', at(21, 12, 5)), b[2])).toBe(true);
    expect(inBucket(ev('A', at(21, 12, 5)), b[1])).toBe(false);
  });
});

describe('summarize', () => {
  it('counts, ranks and totals', () => {
    const now = Date.parse(at(22, 12));
    const s = summarize([ev('B', at(22, 1)), ev('A', at(22, 2)), ev('A', at(22, 3), { is_active: true, duration_seconds: null })], now);
    expect(s.count).toBe(3);
    expect(s.active).toBe(1);
    expect(s.top).toEqual({ code: 'A', count: 2 });
    expect(s.totalSeconds).toBe(60 + 60 + 9 * 3600);
  });
  it('is empty-safe', () => expect(summarize([]).top).toBeNull());
});

describe('seriesKeys', () => {
  it('stacks up to 3 codes alphabetically', () => expect(seriesKeys([ev('B', at(1, 1)), ev('A', at(1, 2))])).toEqual(['A', 'B']));
  it('does not stack beyond 3', () => expect(seriesKeys(['A', 'B', 'C', 'D'].map(c => ev(c, at(1, 1))))).toBeNull());
});

describe('misc', () => {
  it('conditionText', () => {
    expect(conditionText(18.2, 77.4)).toBe('18 km/h · battery 77%');
    expect(conditionText(null, 50)).toBe('battery 50%');
  });
  it('eventSeconds for open faults', () => {
    const now = Date.parse(at(22, 12));
    expect(eventSeconds({ activated_at: at(22, 11), is_active: true }, now)).toBe(3600);
  });
});
