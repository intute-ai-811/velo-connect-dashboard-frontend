import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, RefreshCcw, Activity, Wifi, Clock, WifiOff } from 'lucide-react';
import AppShell from '../../ui/AppShell';
import GlassCard from '../../ui/GlassCard';
import StatTile from '../../ui/StatTile';
import ErrorBanner from '../../ui/ErrorBanner';
import { COLORS } from '../../ui/status';
import { statusOf } from '../../hooks';
import { useFleet } from './useFleet';
import { attentionItems } from './attention';
import { vehiclePoint } from './geo';
import VehicleTable from './VehicleTable';
import FleetMap from './FleetMap';
import NeedsAttention from './NeedsAttention';
import { isDemo } from '../../demo/demoVehicle';

const PAGE_SIZE = 10;
const FILTERS = [['all', 'All'], ['online', 'Online'], ['idle', 'Idle'], ['offline', 'Offline'], ['attention', 'Needs attention']];

export default function FleetDashboard({ user, onLogout, mode }) {
  const isAdmin = mode === 'admin';
  const navigate = useNavigate();
  const { vehicles: raw, loading, error, refresh } = useFleet(isAdmin ? '/api/vehicles/admin-summary' : '/api/vehicles/my', onLogout, isAdmin);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);

  const vehicles = useMemo(() => raw.map(v => ({ ...v, status: statusOf(v.last_seen) })), [raw]);
  /* The demo vehicle is shown (table under "All", map) but never counted or alerted. */
  const real = useMemo(() => vehicles.filter(v => !isDemo(v.vehicle_no)), [vehicles]);
  const attention = useMemo(() => attentionItems(real), [real]);
  const attentionIds = useMemo(() => new Set(attention.map(a => a.vehicleNo)), [attention]);
  const counts = useMemo(() => {
    const c = { all: real.length, online: 0, idle: 0, offline: 0, attention: attention.length };
    real.forEach(v => { c[v.status] += 1; });
    return c;
  }, [real, attention]);
  const located = useMemo(() => vehicles.filter(vehiclePoint).length, [vehicles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter(v =>
      (filter === 'all' || (!isDemo(v.vehicle_no) && (filter === 'attention' ? attentionIds.has(v.vehicle_no) : v.status === filter))) &&
      (!q || [v.vehicle_no, v.company_name, v.make, v.model].some(f => f?.toLowerCase().includes(q))));
  }, [vehicles, search, filter, attentionIds]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const open = vehicleNo => {
    const v = raw.find(x => x.vehicle_no === vehicleNo);
    try { if (v) localStorage.setItem('selectedVehicle', JSON.stringify(v)); } catch { /* storage blocked */ }
    navigate(`/vehicle/${encodeURIComponent(vehicleNo)}`);
  };
  const onRefresh = async () => { setRefreshing(true); await refresh(); setRefreshing(false); };
  const pickFilter = f => { setFilter(f); setPage(1); };

  return (
    <AppShell user={user} onLogout={onLogout}>
      <div className="page">
        <div className="page-head">
          <div>
            <p className="eyebrow">Velo Connect · {isAdmin ? 'Admin' : 'My fleet'}</p>
            <h1 className="page-title">{isAdmin ? 'Fleet Overview' : 'My Vehicles'}<span className={`live-dot ${error ? 'off' : ''}`}>{error ? 'Offline' : 'Live'}</span></h1>
          </div>
          <div className="toolbar">
            <label className="search">
              <Search size={15} />
              <input className="input" placeholder="Search vehicle, customer…" aria-label="Search vehicles"
                value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
            </label>
            <button type="button" className="btn" onClick={onRefresh} disabled={refreshing}>
              <RefreshCcw size={14} style={refreshing ? { animation: 'spin .8s linear infinite' } : undefined} />Refresh
            </button>
          </div>
        </div>

        {error && <div style={{ marginBottom: 16 }}><ErrorBanner message={error} onRetry={onRefresh} /></div>}

        <div className="stat-grid">
          <StatTile icon={Activity} label="Total fleet" value={counts.all} total={counts.all} color={COLORS.accent} sublabel="vehicles registered" />
          <StatTile icon={Wifi} label="Online" value={counts.online} total={counts.all} color={COLORS.ok} sublabel="active right now" />
          <StatTile icon={Clock} label="Idle" value={counts.idle} total={counts.all} color={COLORS.warn} sublabel="inactive < 5 min" />
          <StatTile icon={WifiOff} label="Offline" value={counts.offline} total={counts.all} color={COLORS.off} sublabel="no recent signal" />
        </div>

        <div className="fleet-grid">
          <GlassCard title="Vehicles" bodyClassName="card-flush" action={
            <div className="chips">
              {FILTERS.map(([id, label]) => (
                <button key={id} type="button" className={`chip ${filter === id ? 'active' : ''}`} onClick={() => pickFilter(id)}>{label} {counts[id]}</button>
              ))}
            </div>
          }>
            <VehicleTable rows={rows} showCustomer={isAdmin} loading={loading && raw.length === 0}
              emptyText={search ? `No vehicles match "${search}".` : 'No vehicles in this view.'} onOpen={open} />
            <div className="pager">
              <span>{filtered.length === 0 ? '0 vehicles' : `${(current - 1) * PAGE_SIZE + 1}–${Math.min(current * PAGE_SIZE, filtered.length)} of ${filtered.length}`}</span>
              {totalPages > 1 && (
                <span className="toolbar">
                  <button type="button" className="btn btn-sm" disabled={current === 1} onClick={() => setPage(current - 1)}>‹ Prev</button>
                  <button type="button" className="btn btn-sm" disabled={current === totalPages} onClick={() => setPage(current + 1)}>Next ›</button>
                </span>
              )}
            </div>
          </GlassCard>

          <div className="fleet-side">
            <GlassCard title="Fleet map" subtitle={`${located} located`} bodyClassName="card-flush">
              <FleetMap vehicles={vehicles} onOpen={open} />
            </GlassCard>
            <NeedsAttention items={attention} onOpen={open} onViewAll={() => pickFilter('attention')} />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
