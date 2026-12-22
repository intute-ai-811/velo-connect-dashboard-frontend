import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, RefreshCcw, AlertTriangle } from 'lucide-react';
import AppShell from '../../ui/AppShell';
import GlassCard from '../../ui/GlassCard';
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
import './fleet.css';

const PAGE_SIZE = 10;
const STATES = [['online', 'Online', COLORS.ok], ['idle', 'Idle', COLORS.warn], ['offline', 'Offline', COLORS.off]];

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
  const toggleFilter = f => pickFilter(filter === f ? 'all' : f);

  return (
    <AppShell user={user} onLogout={onLogout}>
      <div className="page">
        <div className="fl-head">
          <h1>{isAdmin ? 'Fleet Overview' : 'My Vehicles'}<span className={`live-dot ${error ? 'off' : ''}`}>{error ? 'Offline' : 'Live'}</span></h1>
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

        <GlassCard className="fl-status" bodyClassName="">
          <div className="fl-total"><b>{counts.all}</b><span>{counts.all === 1 ? 'vehicle' : 'vehicles'}</span></div>
          <div className={`fl-bar ${counts.all === 0 ? 'empty-bar' : ''} ${STATES.some(([id]) => id === filter) ? 'has-active' : ''}`} role="group" aria-label="Fleet status">
            {STATES.filter(([id]) => counts[id] > 0).map(([id, label, color]) => (
              <button key={id} type="button" className={`fl-seg ${filter === id ? 'on' : ''}`}
                style={{ flex: counts[id], '--c': color }} title={`${label}: ${counts[id]}`} aria-label={`${label}: ${counts[id]}`}
                aria-pressed={filter === id} onClick={() => toggleFilter(id)} />
            ))}
          </div>
          <div className="fl-legend">
            {STATES.map(([id, label, color]) => (
              <button key={id} type="button" className={`fl-filter ${filter === id ? 'on' : ''}`} style={{ '--c': color }}
                aria-pressed={filter === id} onClick={() => toggleFilter(id)}><i />{label}<em>{counts[id]}</em></button>
            ))}
            <button type="button" className={`fl-filter ${filter === 'attention' ? 'on' : ''}`} style={{ '--c': COLORS.bad }}
              aria-pressed={filter === 'attention'} onClick={() => toggleFilter('attention')}><AlertTriangle size={13} />Needs attention<em>{counts.attention}</em></button>
          </div>
        </GlassCard>

        <div className="fl-layout">
          <GlassCard bodyClassName="">
            <div className="fl-head-card">
              <h3>Vehicles</h3>
              <span>{filter === 'all' ? 'All vehicles' : filter === 'attention' ? 'Needs attention' : STATES.find(s => s[0] === filter)?.[1]}</span>
            </div>
            <VehicleTable rows={rows} showCustomer={isAdmin} loading={loading && raw.length === 0}
              emptyText={search ? `No vehicles match "${search}".` : 'No vehicles in this view.'} onOpen={open} />
            <div className="fl-pager">
              <span>{filtered.length === 0 ? '0 vehicles' : `${(current - 1) * PAGE_SIZE + 1}–${Math.min(current * PAGE_SIZE, filtered.length)} of ${filtered.length}`}</span>
              {totalPages > 1 && (
                <span className="toolbar">
                  <button type="button" className="btn btn-sm" aria-label="Previous page" disabled={current === 1} onClick={() => setPage(current - 1)}>‹</button>
                  <button type="button" className="btn btn-sm" aria-label="Next page" disabled={current === totalPages} onClick={() => setPage(current + 1)}>›</button>
                </span>
              )}
            </div>
          </GlassCard>

          <div className="fl-side">
            <GlassCard className="fl-map" bodyClassName="card-flush">
              <div className="fl-head-card"><h3>Fleet map</h3><span>{located} located</span></div>
              <FleetMap vehicles={vehicles} onOpen={open} />
            </GlassCard>
            <NeedsAttention items={attention} onOpen={open} onViewAll={() => pickFilter('attention')} />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
