import { describe, it, expect } from 'vitest';
import { socLevel, tempLevel, cellSpread, faultList, STATUS_COLOR, COLORS } from './status';

describe('status', () => {
  it('socLevel', () => {
    expect(socLevel(null)).toBe(null);
    expect(socLevel('')).toBe(null);
    expect(socLevel(51)).toBe('ok');
    expect(socLevel(50)).toBe('warn');
    expect(socLevel(20)).toBe('warn');
    expect(socLevel(19.9)).toBe('bad');
    expect(socLevel('80')).toBe('ok');
  });
  it('tempLevel', () => {
    expect(tempLevel(undefined)).toBe(null);
    expect(tempLevel(69)).toBe('ok');
    expect(tempLevel(70)).toBe('warn');
    expect(tempLevel(90)).toBe('warn');
    expect(tempLevel(91)).toBe('bad');
  });
  it('cellSpread', () => {
    expect(cellSpread(null, 3.3)).toBe(null);
    expect(cellSpread(3.330, 3.312)).toEqual({ mv: 18, level: 'ok' });
    expect(cellSpread(3.40, 3.33)).toEqual({ mv: 70, level: 'warn' });
  });
  it('faultList', () => {
    expect(faultList(null)).toEqual([]);
    expect(faultList('')).toEqual([]);
    expect(faultList('OVT')).toEqual(['OVT']);
    expect(faultList(['A', '', 'B'])).toEqual(['A', 'B']);
    expect(faultList({ active: ['X'] })).toEqual(['X']);
    expect(faultList({ active: [] })).toEqual([]);
    expect(faultList({})).toEqual([]);
    expect(faultList({ code: 1 })).toEqual(['{"code":1}']);
  });
  it('status colours', () => {
    expect(STATUS_COLOR.online).toBe(COLORS.ok);
    expect(STATUS_COLOR.offline).toBe(COLORS.off);
  });
});
