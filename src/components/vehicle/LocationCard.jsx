// LocationCard.jsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, useMap } from 'react-leaflet';
import GlassCard from '../../ui/GlassCard';
import useFetch from '../../ui/useFetch';
import { COLORS } from '../../ui/status';
import { startOfTodayIso } from '../../ui/format';
import { vehiclePoint } from '../fleet/geo';
import { TILE_URL, TILE_ATTRIBUTION } from '../../ui/mapTiles';

const INDIA = [20.59, 78.96];

function Follow({ pos, route }) {
  const map = useMap();
  const fitted = useRef(false);
  const zoomed = useRef(false);
  useEffect(() => {
    if (!pos || route) return;
    // The map mounts before the first packet (India-wide view): zoom in once, then just follow.
    if (!zoomed.current) { zoomed.current = true; map.setView(pos, 15); }
    else map.panTo(pos);
  }, [pos, route, map]);
  useEffect(() => {
    if (route?.length > 1 && !fitted.current) { fitted.current = true; map.fitBounds(route, { padding: [20, 20] }); }
    if (!route) fitted.current = false;
  }, [route, map]);
  return null;
}

export default function LocationCard({ vehicleId, packet, className }) {
  const [showRoute, setShowRoute] = useState(false);
  const [from] = useState(startOfTodayIso);
  const pos = vehiclePoint(packet?.location);
  const posKey = pos ? pos.join(',') : null;
  const stablePos = useMemo(() => pos, [posKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data } = useFetch(showRoute ? `/api/vehicles/${encodeURIComponent(vehicleId)}/location` : null, { from, limit: 5000 });
  const route = useMemo(() => (showRoute && data ? data.map(vehiclePoint).filter(Boolean) : null), [showRoute, data]);
  return (
    <GlassCard className={className} title="Location" action={
      <div className="chips">
        <button type="button" className={`chip ${!showRoute ? 'active' : ''}`} onClick={() => setShowRoute(false)}>Live</button>
        <button type="button" className={`chip ${showRoute ? 'active' : ''}`} onClick={() => setShowRoute(true)}>Today&apos;s route</button>
      </div>
    }>
      <MapContainer className="mini-map" center={stablePos ?? INDIA} zoom={stablePos ? 15 : 4} scrollWheelZoom={false}>
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        <Follow pos={stablePos} route={route} />
        {route?.length > 1 && <Polyline positions={route} pathOptions={{ color: COLORS.accent, weight: 3, opacity: 0.85 }} />}
        {stablePos && <CircleMarker center={stablePos} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: COLORS.accent, fillOpacity: 1 }} />}
      </MapContainer>
      {!stablePos && <p className="sub" style={{ margin: '10px 0 0' }}>No live position yet.</p>}
    </GlassCard>
  );
}
