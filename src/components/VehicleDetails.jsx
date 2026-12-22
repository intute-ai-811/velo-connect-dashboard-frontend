// src/components/VehicleDetails.jsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LayoutGrid, Radio, BarChart2, MapPin, AlertTriangle } from 'lucide-react';
import { fetchAllPages } from '../api';
import { isDemo, demoRow, DEMO_ENABLED } from '../demo/demoVehicle';
import { useW, useVehicleStreamHub, useLiveStatus, VehicleStreamContext } from '../hooks';
import AppShell from '../ui/AppShell';
import Tabs from '../ui/Tabs';
import VehicleHero from './vehicle/VehicleHero';
import Overview from './vehicle/Overview';
import { pushSample, sampleFrom } from './vehicle/buffer';
import LiveView from './tabs/LiveView';
import Trends from './trends/Trends';
import FaultHistory from './tabs/FaultHistory';
import MapView from './tabs/MapView';

const TABS = [
  { id: 'overview', label: 'Overview',        icon: LayoutGrid },
  { id: 'battery',  label: 'Battery & Motor', icon: Radio },
  { id: 'charts',   label: 'Charts',          icon: BarChart2 },
  { id: 'map',      label: 'Map & Trips',     icon: MapPin },
  { id: 'faults',   label: 'Faults',          icon: AlertTriangle },
];
const CUSTOMER_TABS = new Set(['overview', 'battery']);

/* The demo vehicle is admin-only: for anyone else its id is treated like an
   unknown vehicle and never reaches the demo row or the demo stream. */
export default function VehicleDetails({ user, onLogout }) {
  const { id } = useParams();
  if (DEMO_ENABLED && isDemo(id) && user?.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <VehiclePage user={user} onLogout={onLogout} />;
}

function VehiclePage({ user, onLogout }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const isAdmin = user?.role === 'admin';
  const tabs = isAdmin ? TABS : TABS.filter(t => CUSTOMER_TABS.has(t.id));
  const tab = tabs.some(t => t.id === params.get('tab')) ? params.get('tab') : 'overview';
  const setTab = t => setParams(t === 'overview' ? {} : { tab: t }, { replace: true });
  const wide = useW() >= 900;

  /* Use the vehicle cached by the dashboard click; on a direct link (or a stale
     cache for another vehicle) look it up from the user's vehicle list instead. */
  const [vehicle, setVehicle] = useState(() => {
    if (DEMO_ENABLED && isDemo(id)) return demoRow();
    try {
      const v = JSON.parse(localStorage.getItem('selectedVehicle'));
      return v?.vehicle_no === id ? v : null;
    } catch { return null; }
  });
  useEffect(() => {
    if (DEMO_ENABLED && isDemo(id)) {
      if (vehicle?.vehicle_no !== id) setVehicle(demoRow());
      return;
    }
    if (vehicle?.vehicle_no === id) return;
    let dead = false;
    const url = isAdmin ? '/api/vehicles/admin-summary' : '/api/vehicles/my';
    fetchAllPages(url).then(list => {
      const v = list.find(x => x.vehicle_no === id);
      if (!dead) {
        setVehicle(v || null);
        if (v) { try { localStorage.setItem('selectedVehicle', JSON.stringify(v)); } catch { /* ignore */ } }
      }
    }).catch(e => { if (!dead && e.response?.status === 401) onLogout(); });
    return () => { dead = true; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* The page's one live stream: it feeds the hero and Overview, and the tabs
     subscribe to it through VehicleStreamContext instead of opening their own. */
  const [packet, setPacket] = useState(null);
  const [samples, setSamples] = useState([]);
  useEffect(() => { setPacket(null); setSamples([]); }, [id]);
  const onData = useCallback(p => {
    setPacket(p);
    const s = sampleFrom(p);
    if (s) setSamples(b => pushSample(b, s));
  }, []);
  const stream = useVehicleStreamHub(id, onData);
  const connected = stream.connected;
  const lastDataAt = useMemo(() => (packet?.recorded_at ? new Date(packet.recorded_at) : null), [packet?.recorded_at]);
  const live = useLiveStatus(connected, lastDataAt);

  return (
    <AppShell user={user} onLogout={onLogout}>
      <div className="page">
        <VehicleHero id={id} vehicle={vehicle} packet={packet} live={live} show3D={wide}
          onOpenTab={setTab} tabIds={tabs.map(t => t.id)}
          onBack={() => navigate(isAdmin ? '/admin' : '/dashboard')} />
        <Tabs className="glass" tabs={tabs} value={tab} onChange={setTab} />
        <VehicleStreamContext.Provider value={stream}>
          <div style={{ marginTop: 16 }}>
            {tab === 'overview' && <Overview vehicleId={id} packet={packet} samples={samples} />}
            {tab === 'battery' && <LiveView vehicleId={id} />}
            {tab === 'charts' && <Trends vehicleId={id} />}
            {tab === 'map' && <MapView vehicleId={id} />}
            {tab === 'faults' && <FaultHistory vehicleId={id} />}
          </div>
        </VehicleStreamContext.Provider>
      </div>
    </AppShell>
  );
}
