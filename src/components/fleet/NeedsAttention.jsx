import { useState } from 'react';
import { CheckCircle2, AlertTriangle, BatteryLow, WifiOff, ChevronRight } from 'lucide-react';
import GlassCard from '../../ui/GlassCard';
import { COLORS } from '../../ui/status';
import { groupAttention } from './attention';

const SEV = { critical: COLORS.bad, warning: COLORS.warn, info: COLORS.off };
const ICON = { fault: AlertTriangle, battery: BatteryLow, signal: WifiOff };

export default function NeedsAttention({ items, onOpen, onViewAll, perGroup = 5 }) {
  const [openKey, setOpenKey] = useState(null);
  const groups = groupAttention(items);
  return (
    <GlassCard bodyClassName="fl-att-body">
      <div className="fl-att-head">
        <h3>Needs attention</h3>
        {items.length > 0 && <button type="button" onClick={onViewAll}>Show all {items.length}</button>}
      </div>
      {groups.length === 0 ? (
        <div className="fl-ok"><CheckCircle2 size={20} />All vehicles healthy</div>
      ) : (
        <div style={{ paddingBottom: 8 }}>
          {groups.map(g => {
            const Icon = ICON[g.key];
            const expanded = openKey === g.key;
            return (
              <div key={g.key} style={{ '--c': SEV[g.severity] }}>
                <button type="button" className="fl-group-btn" aria-expanded={expanded}
                  onClick={() => setOpenKey(expanded ? null : g.key)}>
                  <span className="fl-dot" />
                  <Icon size={16} />
                  <span className="fl-lbl">{g.label}</span>
                  <b>{g.count} {g.count === 1 ? 'vehicle' : 'vehicles'}</b>
                  <ChevronRight size={14} className="fl-chev" />
                </button>
                {expanded && (
                  <div className="fl-chips">
                    {g.items.slice(0, perGroup).map(it => (
                      <button key={it.vehicleNo} type="button" className="fl-vchip" title={it.detail} onClick={() => onOpen(it.vehicleNo)}>{it.vehicleNo}</button>
                    ))}
                    {g.count > perGroup && <button type="button" className="fl-more" onClick={onViewAll}>+{g.count - perGroup} more · Show all</button>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </GlassCard>
  );
}
