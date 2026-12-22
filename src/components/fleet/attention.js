import { faultList, toNum } from '../../ui/status';

const DAY = 86_400_000;
const RANK = { critical: 0, warning: 1, info: 2 };

/* Vehicles an operator should look at, most severe first, one item per vehicle. */
export function attentionItems(vehicles, now = Date.now()) {
  const items = [];
  for (const v of vehicles ?? []) {
    const seen = v.last_seen ? new Date(v.last_seen).getTime() : null;
    if (seen === null || Number.isNaN(seen)) continue;
    let item;
    if (now - seen > DAY) {
      item = { severity: 'info', title: 'No signal', detail: 'Offline for more than a day' };
    } else {
      const faults = faultList(v.faults);
      const soc = toNum(v.soc);
      if (faults.length) item = { severity: 'critical', title: 'Active fault', detail: faults.join(', ') };
      else if (soc !== null && soc < 10) item = { severity: 'critical', title: 'Battery critical', detail: `Battery ${Math.round(soc)}%` };
      else if (soc !== null && soc < 20) item = { severity: 'warning', title: 'Battery low', detail: `Battery ${Math.round(soc)}%` };
    }
    if (item) items.push({ vehicleNo: v.vehicle_no, ...item, since: seen });
  }
  return items.sort((a, b) => RANK[a.severity] - RANK[b.severity] || b.since - a.since);
}

const GROUPS = [
  { key: 'fault', label: 'Active fault', match: t => t === 'Active fault' },
  { key: 'battery', label: 'Battery low / critical', match: t => t.startsWith('Battery') },
  { key: 'signal', label: 'No signal > 1 day', match: t => t === 'No signal' },
];

/* Collapse attention items into one entry per issue type (fault, battery, no signal); empty groups are dropped. */
export function groupAttention(items) {
  return GROUPS.map(g => {
    const list = (items ?? []).filter(i => g.match(i.title));
    const severity = list.some(i => i.severity === 'critical') ? 'critical' : list.some(i => i.severity === 'warning') ? 'warning' : 'info';
    return { key: g.key, label: g.label, severity, items: list, count: list.length };
  }).filter(g => g.count > 0);
}
