// VehicleHero.jsx
import { lazy, Suspense } from 'react';
import { ArrowLeft } from 'lucide-react';
import { COLORS, socLevel, faultList, toNum } from '../../ui/status';
import { fmt, fmtAgo } from '../../ui/format';
import { isDemo } from '../../demo/demoVehicle';
import { prettyCode } from '../faults/faultsModel';
import { isCharging } from '../vehicle3d/vehicleState';

const Vehicle3D = lazy(() => import('../vehicle3d/Vehicle3D'));

export default function VehicleHero({ id, vehicle, packet, live, onBack, show3D, onOpenTab, tabIds }) {
  const soc = toNum(packet?.battery?.soc ?? vehicle?.soc);
  const speed = packet?.general?.speed;
  const faults = faultList(packet?.general?.faults);
  const lastSeen = packet?.recorded_at ?? vehicle?.last_seen;
  const model = [vehicle?.make, vehicle?.model].filter(Boolean).join(' ');
  return (
    <section className={`glass hero ${show3D ? '' : 'hero-compact'}`}>
      <div className="hero-col">
        <button type="button" className="btn btn-sm" style={{ width: 'max-content' }} onClick={onBack}><ArrowLeft size={14} />Fleet</button>
        <div>
          <h1>{id}</h1>
          <div style={{ marginTop: 8 }}>
            <span className="tag" style={{ color: live ? COLORS.ok : COLORS.off, fontWeight: 700 }}>
              {live ? `● Live · ${fmtAgo(lastSeen)}` : `Offline · last seen ${fmtAgo(lastSeen)}`}
            </span>
            {isDemo(id) && <span className="tag" style={{ color: COLORS.accent }}>Demo · simulated data</span>}
            {vehicle?.company_name && <span className="tag">{vehicle.company_name}</span>}
            {model && <span className="tag">{model}</span>}
          </div>
        </div>
        <div className="hero-stats">
          <div className="mini-stat"><span>Battery</span><b style={{ color: COLORS[socLevel(soc) ?? 'off'] }}>{soc === null ? '—' : `${Math.round(soc)}%`}</b></div>
          <div className="mini-stat"><span>Speed</span><b>{fmt(live ? speed : 0)} <small className="sub">km/h</small></b></div>
          <div className="mini-stat"><span>Odometer</span><b>{fmt(packet?.general?.odometer)} <small className="sub">km</small></b></div>
        </div>
      </div>
      {show3D && (
        <div className="hero-3d">
          <Suspense fallback={<div className="center"><div className="spinner" /></div>}>
            <Vehicle3D soc={soc} speed={live ? speed : 0} motorTemp={packet?.motor?.motor_temp}
              hasFault={faults.length > 0} faults={faults} charging={live && isCharging(packet?.battery?.current)}
              onOpenTab={onOpenTab} tabs={tabIds} />
          </Suspense>
        </div>
      )}
      {show3D && (
        <div className="hero-col hero-right">
          <div className="mini-stat">
            <span>Active faults</span>
            <b style={{ color: faults.length ? COLORS.bad : COLORS.ok }}>{faults.length}</b>
            {faults.length > 0 && <div className="sub" style={{ marginTop: 4 }}>{faults.map(prettyCode).join(', ')}</div>}
          </div>
          <div className="legend">
            <div><i style={{ background: COLORS.ok }} />Healthy</div>
            <div><i style={{ background: COLORS.warn }} />Warning</div>
            <div><i style={{ background: COLORS.bad }} />Critical / fault</div>
          </div>
        </div>
      )}
    </section>
  );
}
