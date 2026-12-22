import { describe, it, expect } from 'vitest';
import { currentMeaning, whToKwh, socStatus, tempZone, spreadStatus, pctOf } from './batteryModel';

describe('currentMeaning', () => {
  it('negative current is driving', () => expect(currentMeaning(-17).text).toBe('\u221217 A · driving'));
  it('positive current is charging', () => expect(currentMeaning(15).text).toBe('+15 A · charging'));
  it('near zero is idle', () => expect(currentMeaning(0.2).kind).toBe('idle'));
  it('missing is unknown', () => expect(currentMeaning(null).kind).toBe('unknown'));
  it('accepts numeric strings', () => expect(currentMeaning('-3.4').kind).toBe('driving'));
});

describe('whToKwh', () => {
  it('rounds to one decimal', () => expect(whToKwh(2450)).toBe(2.5));
  it('keeps small values', () => expect(whToKwh(2440)).toBe(2.4));
  it('null for missing', () => expect(whToKwh(undefined)).toBeNull());
});

describe('socStatus', () => {
  it('labels levels', () => {
    expect(socStatus(80).label).toBe('Good');
    expect(socStatus(30).label).toBe('Low');
    expect(socStatus(10).label).toBe('Critical');
    expect(socStatus(null)).toBeNull();
  });
});

describe('tempZone', () => {
  it('uses 70 / 90 limits', () => {
    expect(tempZone(66).label).toBe('Normal');
    expect(tempZone(70).label).toBe('Warning');
    expect(tempZone(90).label).toBe('Warning');
    expect(tempZone(91).label).toBe('Critical');
    expect(tempZone(null)).toBeNull();
  });
});

describe('spreadStatus', () => {
  it('balanced at or under 50 mV', () => expect(spreadStatus(3.95, 3.9)).toMatchObject({ mv: 50, label: 'Balanced' }));
  it('unbalanced above 50 mV', () => expect(spreadStatus(3.96, 3.9)).toMatchObject({ mv: 60, level: 'warn', label: 'Unbalanced' }));
  it('null when a cell value is missing', () => expect(spreadStatus(3.9, null)).toBeNull());
});

describe('pctOf', () => {
  it('clamps to 0-100', () => {
    expect(pctOf(60, 120)).toBe(50);
    expect(pctOf(500, 120)).toBe(100);
    expect(pctOf(-5, 120)).toBe(0);
    expect(pctOf(null, 120)).toBeNull();
  });
});
