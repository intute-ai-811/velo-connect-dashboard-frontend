import { describe, it, expect } from 'vitest';
import { fmt, fmtAgo, fmtMinutes, startOfTodayIso } from './format';

describe('format', () => {
  it('fmt', () => {
    expect(fmt(null)).toBe('—');
    expect(fmt('abc')).toBe('—');
    expect(fmt(12480)).toBe('12,480');
    expect(fmt(3.14159, 1)).toBe('3.1');
  });
  it('fmtAgo', () => {
    const now = Date.parse('2026-12-21T12:00:00Z');
    expect(fmtAgo(null, now)).toBe('never');
    expect(fmtAgo('2026-12-21T11:59:58Z', now)).toBe('2 s ago');
    expect(fmtAgo('2026-12-21T11:55:00Z', now)).toBe('5 min ago');
    expect(fmtAgo('2026-12-21T09:00:00Z', now)).toBe('3 h ago');
    expect(fmtAgo('2026-12-18T12:00:00Z', now)).toBe('3 d ago');
  });
  it('fmtMinutes', () => {
    expect(fmtMinutes(null)).toBe('—');
    expect(fmtMinutes(45)).toBe('45 m');
    expect(fmtMinutes(192)).toBe('3 h 12 m');
  });
  it('startOfTodayIso is local midnight', () => {
    const d = new Date(startOfTodayIso(new Date(2026, 11, 21, 15, 30)));
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 21, 0, 0]);
  });
});
