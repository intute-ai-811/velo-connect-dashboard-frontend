import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import { MapPin } from 'lucide-react';
import { COLORS, STATUS_COLOR, faultList } from '../../ui/status';
import { vehiclePoint } from './geo';

function FitOnce({ points }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !points.length) return;
    done.current = true;
    if (points.length === 1) map.setView(points[0], 13);
    else map.fitBounds(points, { padding: [24, 24] });
  }, [points, map]);
  return null;
}

export default function FleetMap({ vehicles, onOpen }) {
  const markers = useMemo(
    () => vehicles.map(v => ({ v, p: vehiclePoint(v) })).filter(m => m.p),
    [vehicles],
  );
  const points = useMemo(() => markers.map(m => m.p), [markers]);

  if (!markers.length) {
    return <div className="empty fleet-map"><MapPin size={20} /><strong>No locations reported yet</strong>Vehicles appear here once they send GPS data.</div>;
  }
  return (
    <MapContainer className="fleet-map" center={points[0]} zoom={11} scrollWheelZoom={false}>
      <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" attribution='&copy; <a href="https://carto.com/">CARTO</a>' />
      <FitOnce points={points} />
      {markers.map(({ v, p }) => {
        const color = faultList(v.faults).length && v.status !== 'offline' ? COLORS.bad : STATUS_COLOR[v.status] ?? COLORS.off;
        return (
          <CircleMarker key={v.vehicle_no} center={p} radius={6}
            pathOptions={{ color, fillColor: color, fillOpacity: 0.9, weight: 6, opacity: 0.25 }}>
            <Popup>
              <strong>{v.vehicle_no}</strong><br />
              {v.soc != null ? `Battery ${Math.round(v.soc)}% · ` : ''}{v.status}<br />
              <button type="button" className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => onOpen(v.vehicle_no)}>Open</button>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
