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
