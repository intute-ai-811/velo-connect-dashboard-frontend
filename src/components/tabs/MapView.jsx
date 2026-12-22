import { useState, useEffect, useRef, useCallback, memo, useMemo } from 'react';
import { useW, useLiveStatus, useVehicleStream } from '../../hooks';
import api, { toApiTime } from '../../api';
import { MapContainer, Polyline, CircleMarker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Radio, History, RefreshCw, Wifi, WifiOff, MapPin, Navigation } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import Basemap from '../../ui/Basemap';

/* ── THEME ── */
const G = {
  card:   'var(--surface)',
  border: 'var(--line)',
  blur:   'var(--blur)',
  text:   'var(--text)',
  sub:    'var(--muted)',
  dim:    'var(--muted)',
  btnGrad:'var(--accent)',
  radius: 'var(--radius)',
  glass:  { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius)', backdropFilter: 'var(--blur)', WebkitBackdropFilter: 'var(--blur)', boxShadow: 'var(--shadow-inset)' },
};

/* ── Stable Leaflet pathOptions (defined once, never recreated) ── */
const PATH_LIVE_TRAIL  = { color: '#22d3ee', weight: 3, opacity: 0.7 };
const PATH_HIST_ROUTE  = { color: '#0891b2', weight: 3, opacity: 0.85 };
const PATH_HIST_START  = { color: '#4ade80', fillColor: '#4ade80', fillOpacity: 1 };
const PATH_HIST_END    = { color: '#f97316', fillColor: '#f97316', fillOpacity: 1 };
const HISTORY_LIMIT = 5000; // backend maximum


/* ── Auto-pan the map ── */
function MapController({ center, shouldPan }) {
  const map  = useMap();
  const prev = useRef(null);
  useEffect(() => {
    if (!shouldPan || !center) return;
    const key = center.join(',');
    if (key !== prev.current) {
      map.panTo(center, { animate: true, duration: 0.6 });
      prev.current = key;
    }
  }, [center, shouldPan, map]);
  return null;
}

/* ── Live vehicle marker (Leaflet DivIcon, managed via ref) ── */
function LiveMarker({ position, speed, live }) {
  const map       = useRef(null);
  const markerRef = useRef(null);
  map.current     = useMap();

  useEffect(() => {
    if (!position) return;
    const icon = L.divIcon({
      className: '',
      html: `<div style="position:relative;width:24px;height:24px;">
        ${live ? '<div style="position:absolute;inset:-8px;border-radius:50%;background:rgba(34,211,238,0.25);animation:liveRingA 1.8s ease-out infinite;"></div>' : ''}
        ${live ? '<div style="position:absolute;inset:-3px;border-radius:50%;background:rgba(34,211,238,0.18);animation:liveRingB 1.8s ease-out 0.6s infinite;"></div>' : ''}
        <div style="position:absolute;inset:0;border-radius:50%;background:${live ? 'linear-gradient(135deg,#0891b2,#22d3ee)' : '#64748b'};border:2.5px solid rgba(238,244,255,0.9);box-shadow:${live ? '0 0 12px rgba(34,211,238,0.7)' : 'none'};"></div>
      </div>`,
      iconSize: [24, 24], iconAnchor: [12, 12],
    });
    const speedLabel = speed != null ? `${parseFloat(speed).toFixed(1)} km/h` : '—';
    const popup      = `<b>${live ? 'Live Position' : 'Last Position'}</b><br/>Speed: ${speedLabel}`;
    if (markerRef.current) {
      markerRef.current.setLatLng(position);
      markerRef.current.setIcon(icon);
      markerRef.current.setPopupContent(popup);
    } else {
      markerRef.current = L.marker(position, { icon }).addTo(map.current).bindPopup(popup);
    }
    return () => {
      if (markerRef.current) { markerRef.current.remove(); markerRef.current = null; }
    };
  }, [position, speed, live]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/* ── Legend row ── */
const LegendRow = memo(function LegendRow({ color, type, label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {type === 'dot'
        ? <span style={{ width: 9, height: 9, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />
        : <span style={{ width: 20, height: 3, background: color, display: 'inline-block', borderRadius: 2, flexShrink: 0 }} />}
      <span style={{ fontSize: 12, color: 'var(--muted)' }}>{label}</span>
    </div>
  );
});

/* ════════════════════════════════════════════ */
export default function MapView({ vehicleId }) {
  const [mode, setMode] = useState('live');

  /* live */
  const [livePos,   setLivePos]   = useState(null);
  const [liveSpeed, setLiveSpeed] = useState(null);
  const [liveTrail, setLiveTrail] = useState([]);
  const [liveTs,    setLiveTs]    = useState(null);

  /* history */
  const [points,      setPoints]      = useState([]);
  const [histLoading, setHistLoading] = useState(false);
  const [from,        setFrom]        = useState('');
  const [to,          setTo]          = useState('');

  /* map */
  const [center, setCenter] = useState([20.5937, 78.9629]);
  const [mapKey, setMapKey] = useState(0);

  /* ── live SSE + polling ── */
  const apply = useCallback(d => {
    const lat = d.location?.latitude, lng = d.location?.longitude;
    const ts  = d.recorded_at ? new Date(d.recorded_at) : new Date();
    if (lat != null && lng != null) {
      /* Only update livePos if the coordinates actually changed */
      setLivePos(prev => (prev && prev[0] === lat && prev[1] === lng) ? prev : [lat, lng]);
      setLiveSpeed(d.general?.speed ?? null);
      setLiveTs(ts);
      setCenter(prev => (prev[0] === lat && prev[1] === lng) ? prev : [lat, lng]);
      setLiveTrail(prev => {
        const last = prev[prev.length - 1];
        if (last && last[0] === lat && last[1] === lng) return prev;
        const n = [...prev, [lat, lng]];
        return n.length > 200 ? n.slice(-200) : n;
      });
    }
  }, []);

  const connected = useVehicleStream(vehicleId, apply, mode === 'live');

  /* ── history load ── */
  const loadHistory = useCallback(async () => {
    setHistLoading(true);
    try {
      const params = { limit: HISTORY_LIMIT };
      if (from) params.from = toApiTime(from);
      if (to)   params.to   = toApiTime(to);
      const res = await api.get(`/api/vehicles/${encodeURIComponent(vehicleId)}/location`, { params });
      setPoints(res.data);
      if (res.data.length > 0) {
        const last = res.data[res.data.length - 1];
        setCenter([last.latitude, last.longitude]);
        setMapKey(k => k + 1);
      }
    } catch { setPoints([]); }
    finally { setHistLoading(false); }
  }, [vehicleId, from, to]);

  useEffect(() => { if (mode === 'history') loadHistory(); }, [mode]); // eslint-disable-line

  function switchMode(m) {
    setMode(m);
    setMapKey(k => k + 1);
    if (m === 'live') { setLiveTrail([]); setLivePos(null); }
  }

  /* ── live status ── */
  const w = useW();
  const sm = w < 640;
  const live = useLiveStatus(connected, liveTs);

  /* ── stable date string ── */
  const liveTsStr = useMemo(() => {
    if (!liveTs) return null;
    return `${liveTs.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · ${liveTs.toLocaleTimeString('en-IN')}`;
  }, [liveTs]);

  /* ── stable history polyline ── */
  const histPoly = useMemo(
    () => points.map(p => [p.latitude, p.longitude]),
    [points]
  );

  /* ── stable coordinate string ── */
  const coordStr = useMemo(
    () => livePos ? `${livePos[0].toFixed(5)}, ${livePos[1].toFixed(5)}` : null,
    [livePos]
  );

  return (
    <div style={{ fontFamily: 'inherit', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <style>{`
        @keyframes liveRingA { 0%{transform:scale(1);opacity:0.7} 100%{transform:scale(2.6);opacity:0} }
        @keyframes liveRingB { 0%{transform:scale(1);opacity:0.5} 100%{transform:scale(2.2);opacity:0} }
        @keyframes spin       { to{transform:rotate(360deg)} }
        .leaflet-container { background:#0a101e !important; }
        .leaflet-popup-content-wrapper { background:#0d1528!important;border:1px solid var(--line-strong)!important;border-radius:var(--radius-sm)!important;color:var(--text)!important;box-shadow:0 8px 32px rgba(0,0,0,0.7)!important; }
        .leaflet-popup-tip { background:#0d1528!important; }
        .leaflet-popup-content { color:rgba(238,244,255,0.85)!important;font-size:13px!important; }
        .leaflet-control-zoom a { background:rgba(255,255,255,0.045)!important;border-color:rgba(34,211,238,0.28)!important;color:var(--muted)!important; }
        .leaflet-control-zoom a:hover { background:rgba(34,211,238,0.18)!important; }
      `}</style>

      {/* ── TOP CONTROLS ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>

        {/* Mode toggle */}
        <div style={{ display: 'flex', gap: 0, ...G.glass, padding: 4 }}>
          {[
            { id: 'live',    label: 'Live Tracking', icon: Radio   },
            { id: 'history', label: 'Route History',  icon: History },
          ].map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => switchMode(id)} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 16px', borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 700, background: mode === id ? 'color-mix(in srgb, var(--accent) 16%, transparent)' : 'transparent', color: mode === id ? 'var(--accent)' : 'var(--muted)', boxShadow: mode === id ? 'inset 0 0 0 1px var(--accent)' : 'none', transition: 'all 0.2s' }}>
              <Icon style={{ width: 15, height: 15 }} />{label}
            </button>
          ))}
        </div>

        {/* Live status pill */}
        {mode === 'live' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, ...G.glass, padding: '9px 16px', borderColor: live ? 'color-mix(in srgb, var(--ok) 35%, transparent)' : 'var(--line)', flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
              {live
                ? <Wifi    style={{ width: 15, height: 15, color: 'var(--ok)', flexShrink: 0 }} />
                : <WifiOff style={{ width: 15, height: 15, color: 'var(--muted)', flexShrink: 0 }} />}
              <span style={{ fontSize: 13, fontWeight: 600, color: live ? 'var(--ok)' : G.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {live ? 'Streaming live location' : liveTs ? 'Offline — last known position shown' : connected ? 'Waiting for location data…' : 'Connecting to live feed…'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
              {liveSpeed != null && (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
                  <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent)' }}>{parseFloat(liveSpeed).toFixed(1)}</span>
                  <span style={{ fontSize: 12, color: G.sub }}>km/h</span>
                </div>
              )}
              {liveTsStr && <span style={{ fontSize: 12, color: 'var(--muted)' }}>{liveTsStr}</span>}
            </div>
          </div>
        )}
      </div>

      {/* History controls */}
      {mode === 'history' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 14, ...G.glass, padding: '14px 18px' }}>
          {[['From', from, setFrom], ['To', to, setTo]].map(([lbl, val, set]) => (
            <div key={lbl} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>{lbl}</span>
              <input type="datetime-local" value={val} onChange={e => set(e.target.value)}
                style={{ padding: '9px 13px', borderRadius: 'var(--radius-sm)', border: `1px solid ${G.border}`, background: 'var(--surface-2)', color: G.text, fontSize: 13, outline: 'none', fontFamily: 'inherit', colorScheme: 'dark', minWidth: 210 }}
                onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
                onBlur={e  => (e.target.style.borderColor = G.border)}
              />
            </div>
          ))}
          <button onClick={loadHistory} disabled={histLoading}
            style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 'var(--radius-sm)', border: 'none', background: G.btnGrad, color: 'var(--accent-ink)', fontSize: 13, fontWeight: 700, cursor: 'pointer', opacity: histLoading ? 0.6 : 1, fontFamily: 'inherit' }}>
            <RefreshCw style={{ width: 15, height: 15, animation: histLoading ? 'spin 0.6s linear infinite' : 'none' }} />
            Apply
          </button>
          {points.length > 0 && (
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, padding: '6px 13px', background: 'var(--surface-2)', border: `1px solid ${G.border}`, borderRadius: 999 }}>
              <Navigation style={{ width: 13, height: 13, color: G.sub }} />
              <span style={{ fontSize: 12, fontWeight: 700, color: points.length >= HISTORY_LIMIT ? 'var(--warn)' : G.sub }}>
                {points.length >= HISTORY_LIMIT
                  ? `First ${HISTORY_LIMIT} points only — narrow the date range to see the rest`
                  : `${points.length} points`}
              </span>
            </div>
          )}
        </div>
      )}

      {/* ── MAP ── */}
      <div style={{ borderRadius: G.radius, overflow: 'hidden', border: `1px solid ${G.border}`, height: sm ? 420 : 560, position: 'relative', isolation: 'isolate' }}>

        {mode === 'live' && !livePos && !liveTrail.length ? (
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', gap: 14 }}>
            <div style={{ width: 34, height: 34, borderRadius: '50%', border: '2px solid rgba(34,211,238,0.2)', borderTopColor: '#0891b2', animation: 'spin 0.7s linear infinite' }} />
            <p style={{ color: G.sub, fontSize: 14, margin: 0 }}>Waiting for live location data…</p>
          </div>
        ) : mode === 'history' && histLoading ? (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', flexDirection: 'column', gap: 14 }}>
            <div style={{ width: 30, height: 30, borderRadius: '50%', border: '2px solid rgba(34,211,238,0.2)', borderTopColor: '#0891b2', animation: 'spin 0.7s linear infinite' }} />
            <p style={{ color: G.sub, fontSize: 14, margin: 0 }}>Loading route…</p>
          </div>
        ) : mode === 'history' && points.length === 0 ? (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', flexDirection: 'column', gap: 12 }}>
            <MapPin style={{ width: 32, height: 32, color: 'var(--muted)' }} />
            <p style={{ color: G.sub, fontSize: 14, margin: 0 }}>No location data for this period.</p>
          </div>
        ) : (
          <MapContainer attributionControl={false} key={mapKey} center={center} zoom={14} style={{ height: '100%', width: '100%' }}>
            <Basemap />

            {mode === 'live' && (
              <>
                <MapController center={livePos} shouldPan={!!livePos} />
                {liveTrail.length > 1 && <Polyline positions={liveTrail} pathOptions={PATH_LIVE_TRAIL} />}
                {livePos && <LiveMarker position={livePos} speed={liveSpeed} live={live} />}
              </>
            )}

            {mode === 'history' && histPoly.length > 0 && (() => {
              const first = points[0];
              const last  = points[points.length - 1];
              return (
                <>
                  {histPoly.length > 1 && <Polyline positions={histPoly} pathOptions={PATH_HIST_ROUTE} />}
                  {first && (
                    <CircleMarker center={[first.latitude, first.longitude]} radius={7} pathOptions={PATH_HIST_START}>
                      <Popup><strong>Start</strong><br />{new Date(first.recorded_at).toLocaleString('en-IN')}</Popup>
                    </CircleMarker>
                  )}
                  {last && last !== first && (
                    <CircleMarker center={[last.latitude, last.longitude]} radius={9} pathOptions={PATH_HIST_END}>
                      <Popup><strong>End</strong><br />{new Date(last.recorded_at).toLocaleString('en-IN')}<br />Speed: {last.speed != null ? `${parseFloat(last.speed).toFixed(1)} km/h` : '—'}</Popup>
                    </CircleMarker>
                  )}
                </>
              );
            })()}
          </MapContainer>
        )}

        {/* Legend overlay (bottom-left) */}
        <div style={{ position: 'absolute', bottom: 16, left: 16, zIndex: 999, ...G.glass, background: 'color-mix(in srgb, var(--bg) 78%, transparent)', borderRadius: 'var(--radius-sm)', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 7, pointerEvents: 'none' }}>
          {mode === 'live' ? (
            <>
              <LegendRow color="#0891b2" type="dot"  label="Live position" />
              <LegendRow color="#22d3ee" type="line" label="Trail" />
            </>
          ) : points.length > 0 ? (
            <>
              <LegendRow color="#4ade80" type="dot"  label="Start" />
              <LegendRow color="#f97316" type="dot"  label="End"   />
              <LegendRow color="#0891b2" type="line" label="Route" />
            </>
          ) : null}
        </div>

        {/* Coordinate overlay (bottom-right) */}
        {mode === 'live' && coordStr && (
          <div style={{ position: 'absolute', bottom: 16, right: 16, zIndex: 999, ...G.glass, background: 'color-mix(in srgb, var(--bg) 78%, transparent)', borderRadius: 'var(--radius-sm)', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 5, pointerEvents: 'none' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <MapPin style={{ width: 13, height: 13, color: 'var(--accent)' }} />
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>Position</span>
            </div>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{coordStr}</span>
          </div>
        )}
      </div>
    </div>
  );
}
