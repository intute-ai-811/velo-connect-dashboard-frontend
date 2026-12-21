import { CheckCircle2 } from 'lucide-react';
import GlassCard from '../../ui/GlassCard';
import { COLORS } from '../../ui/status';
import { fmtAgo } from '../../ui/format';

const SEV = { critical: COLORS.bad, warning: COLORS.warn, info: COLORS.off };

export default function NeedsAttention({ items, onOpen, onViewAll, limit = 6 }) {
  return (
    <GlassCard title="Needs attention" subtitle={items.length ? String(items.length) : undefined} bodyClassName="card-flush">
      {items.length === 0 ? (
        <div className="empty"><CheckCircle2 size={22} color={COLORS.ok} /><strong>All vehicles healthy</strong></div>
      ) : (
        <>
          {items.slice(0, limit).map(it => (
            <button key={it.vehicleNo} type="button" className="att-item" onClick={() => onOpen(it.vehicleNo)}>
              <span className="att-dot" style={{ background: SEV[it.severity] }} />
              <span>
                <b className="vid">{it.vehicleNo}</b>
                <span className="sub" style={{ display: 'block' }}>{it.title} · {it.detail}</span>
              </span>
              <span className="att-when">{fmtAgo(it.since)}</span>
            </button>
          ))}
          {items.length > limit && (
            <div className="att-foot"><button type="button" className="btn btn-sm" onClick={onViewAll}>View all {items.length}</button></div>
          )}
        </>
      )}
    </GlassCard>
  );
}
