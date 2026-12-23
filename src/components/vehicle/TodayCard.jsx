// TodayCard.jsx
import { useMemo, useState } from 'react';
import GlassCard from '../../ui/GlassCard';
import ErrorBanner from '../../ui/ErrorBanner';
import useFetch from '../../ui/useFetch';
import { fmt, fmtMinutes, startOfTodayIso } from '../../ui/format';
import { todaySummary } from './todaySummary';
import { isDemo } from '../../demo/demoVehicle';

export default function TodayCard({ vehicleId }) {
  const [from] = useState(startOfTodayIso);
  const base = `/api/vehicles/${encodeURIComponent(vehicleId)}`;
  const a = useFetch(`${base}/analytics`, { from, interval: '5 minutes' }, { refreshMs: isDemo(vehicleId) ? 10_000 : 300_000 });
  const f = useFetch(`${base}/fault-events`, { from, limit: 1 }, { refreshMs: isDemo(vehicleId) ? 30_000 : 300_000 });
  const s = useMemo(() => todaySummary(a.data ?? []), [a.data]);
  return (
    <GlassCard title="Today">
      {a.error ? <ErrorBanner message={a.error} onRetry={a.retry} /> : (
        <>
          <div className="kv"><span>Distance</span><b>{s.distanceKm === null ? '—' : `${fmt(s.distanceKm, 1)} km`}</b></div>
          <div className="kv"><span>Drive time</span><b>{fmtMinutes(s.driveMinutes)}</b></div>
          <div className="kv"><span>Avg moving speed</span><b>{s.avgMovingSpeed === null ? '—' : `${s.avgMovingSpeed} km/h`}</b></div>
          <div className="kv"><span>Battery used</span><b>{s.socUsed === null ? '—' : `${fmt(s.socUsed)}%`}</b></div>
          <div className="kv"><span>Faults today</span><b>{f.data ? f.data.total : '—'}</b></div>
        </>
      )}
    </GlassCard>
  );
}
