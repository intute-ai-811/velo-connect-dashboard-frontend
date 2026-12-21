// buffer.test.js
import { describe, it, expect } from 'vitest';
import { pushSample, sampleFrom } from './buffer';

describe('buffer', () => {
  it('sampleFrom reads a live packet', () => {
    expect(sampleFrom(null)).toBe(null);
    expect(sampleFrom({ recorded_at: '2026-12-21T12:00:00Z', general: { speed: 30, throttle: 40 }, motor: { rpm: 2000, motor_temp: 60 } }))
      .toEqual({ t: Date.parse('2026-12-21T12:00:00Z'), speed: 30, rpm: 2000, motorTemp: 60, throttle: 40 });
    expect(sampleFrom({ recorded_at: 'bad' })).toBe(null);
  });
  it('pushSample drops repeats, old samples and overflow', () => {
    let b = [];
    b = pushSample(b, { t: 1000 });
    expect(pushSample(b, { t: 1000 })).toBe(b);        // repeat packet (poll fallback)
    expect(pushSample(b, null)).toBe(b);
    b = pushSample(b, { t: 2000 }, 1500);
    b = pushSample(b, { t: 4000 }, 1500);
    expect(b.map(s => s.t)).toEqual([4000]);            // window 1.5 s
    let c = [];
    for (let t = 1; t <= 5; t++) c = pushSample(c, { t }, 1e9, 3);
    expect(c.map(s => s.t)).toEqual([3, 4, 5]);          // max 3
  });
});
