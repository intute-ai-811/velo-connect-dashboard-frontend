// FaultsCard.jsx
import { useState } from 'react';
import GlassCard from '../../ui/GlassCard';
import ErrorBanner from '../../ui/ErrorBanner';
import useFetch from '../../ui/useFetch';
import { COLORS } from '../../ui/status';
import { fmtAgo } from '../../ui/format';
import { prettyCode } from '../faults/faultsModel';

const DAY = 86_400_000;

export default function FaultsCard({ vehicleId }) {
  const [from] = useState(() => new Date(Date.now() - DAY).toISOString());
  const { data, error, loading, retry } = useFetch(`/api/vehicles/${encodeURIComponent(vehicleId)}/fault-events`, { from, limit: 50 }, { refreshMs: 60_000 });
  const events = [...(data?.events ?? [])].sort((a, b) => Number(b.is_active) - Number(a.is_active));
  const start = Date.parse(from), now = Date.now();
  const pct = t => Math.min(Math.max(((t - start) / (now - start)) * 100, 0), 100);
  return (
    <GlassCard title="Faults" subtitle="last 24 h">
      {error && <ErrorBanner message={error} onRetry={retry} />}
      {!error && loading && !data && <div className="center"><div className="spinner" /></div>}
      {!error && data && events.length === 0 && <div className="empty"><strong>No faults in the last 24 h</strong></div>}
      {events.slice(0, 4).map(e => (
        <div key={e.fault_event_id} className="kv" style={{ alignItems: 'flex-start' }}>
          <span style={{ display: 'flex', gap: 9, color: 'var(--text)' }}>
            <i style={{ width: 8, height: 8, borderRadius: '50%', marginTop: 5, flexShrink: 0, background: e.is_active ? COLORS.warn : COLORS.off }} />
            <span><b title={e.fault_code}>{prettyCode(e.fault_code)}</b><span className="sub" style={{ display: 'block' }}>{e.is_active ? 'Active' : `Cleared after ${Math.max(1, Math.round((e.duration_seconds ?? 0) / 60))} min`}</span></span>
          </span>
          <span className="sub">{fmtAgo(e.activated_at)}</span>
        </div>
      ))}
      {events.length > 0 && (
        <div className="timeline" aria-hidden="true">
          <div className="axis" />
          {events.map(e => {
            const a = Date.parse(e.activated_at), d = e.deactivated_at ? Date.parse(e.deactivated_at) : now;
            return <div key={e.fault_event_id} className="ev" style={{ left: `${pct(a)}%`, width: `${Math.max(pct(d) - pct(a), 0.4)}%`, background: e.is_active ? COLORS.warn : COLORS.off }} />;
          })}
          <span className="tick" style={{ left: 0 }}>24 h ago</span><span className="tick" style={{ left: '46%' }}>12 h</span><span className="tick" style={{ right: 0 }}>now</span>
        </div>
      )}
    </GlassCard>
  );
}
