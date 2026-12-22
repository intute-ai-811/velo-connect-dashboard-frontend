import { describe, it, expect } from 'vitest';
import { attentionItems, groupAttention } from './attention';

const NOW = Date.parse('2026-12-21T12:00:00Z');
const ago = min => new Date(NOW - min * 60_000).toISOString();
const v = (no, extra) => ({ vehicle_no: no, soc: 80, faults: null, last_seen: ago(1), ...extra });

describe('attentionItems', () => {
  it('returns nothing for healthy or empty fleets', () => {
    expect(attentionItems([], NOW)).toEqual([]);
    expect(attentionItems(undefined, NOW)).toEqual([]);
    expect(attentionItems([v('A')], NOW)).toEqual([]);
    expect(attentionItems([v('A', { faults: { active: [] } })], NOW)).toEqual([]);
  });
  it('flags faults and battery', () => {
    const items = attentionItems([v('F', { faults: ['OVT'] }), v('C', { soc: 8 }), v('W', { soc: 15 }), v('OK', { soc: 20 })], NOW);
    expect(items.map(i => [i.vehicleNo, i.severity])).toEqual([['F', 'critical'], ['C', 'critical'], ['W', 'warning']]);
    expect(items[0]).toMatchObject({ title: 'Active fault', detail: 'OVT' });
    expect(items[2]).toMatchObject({ title: 'Battery low', detail: 'Battery 15%' });
  });
  it('a stale vehicle only gets No signal, never-reported is skipped', () => {
    const items = attentionItems([v('S', { last_seen: ago(60 * 30), faults: ['OVT'], soc: 5 }), v('N', { last_seen: null })], NOW);
    expect(items).toEqual([{ vehicleNo: 'S', severity: 'info', title: 'No signal', detail: 'Offline for more than a day', since: NOW - 60 * 30 * 60_000 }]);
  });
  it('sorts by severity then most recent first', () => {
    const items = attentionItems([v('W', { soc: 15 }), v('C1', { soc: 5, last_seen: ago(10) }), v('C2', { soc: 5, last_seen: ago(2) })], NOW);
    expect(items.map(i => i.vehicleNo)).toEqual(['C2', 'C1', 'W']);
  });
});

describe('groupAttention', () => {
  it('groups by issue type and drops empty groups', () => {
    expect(groupAttention([])).toEqual([]);
    const items = attentionItems([v('F1', { faults: ['A'] }), v('F2', { faults: ['B'] }), v('C', { soc: 5 }), v('W', { soc: 15 }), v('S', { last_seen: ago(60 * 30) })], NOW);
    const g = groupAttention(items);
    expect(g.map(x => [x.key, x.count, x.severity])).toEqual([['fault', 2, 'critical'], ['battery', 2, 'critical'], ['signal', 1, 'info']]);
    expect(groupAttention(attentionItems([v('W', { soc: 15 })], NOW))[0].severity).toBe('warning');
  });
});
