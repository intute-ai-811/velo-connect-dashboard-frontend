import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useLiveStatus, useVehicleStream } from '../../hooks';
import GlassCard from '../../ui/GlassCard';
import { COLORS, toNum, faultList } from '../../ui/status';
import { fmt, fmtAgo } from '../../ui/format';
import {
  currentMeaning, whToKwh, socStatus, tempZone, spreadStatus, pctOf,
  SPREAD_LIMIT_MV, SPREAD_SCALE_MV, TEMP_WARN, TEMP_CRIT, TEMP_SCALE_MAX,
} from './batteryModel';
import './battery.css';

const R = 56, C = 2 * Math.PI * R;
const SPEED_MAX = 120, RPM_MAX = 8000;
const colorOf = level => COLORS[level ?? 'off'];

function Tag({ level, children }) {
  return <span className="bm-tag" style={{ '--c': colorOf(level) }}>{children}</span>;
}

function Bar({ pct, color, label }) {
  return (
    <div className="bm-bar" role="img" aria-label={label}>
      <i style={{ width: `${pct ?? 0}%`, background: color }} />
    </div>
  );
}

function SocRing({ soc }) {
  const st = socStatus(soc);
  const n = toNum(soc);
  const filled = n === null ? 0 : (C * Math.min(Math.max(n, 0), 100)) / 100;
  const color = colorOf(st?.level);
  return (
    <div className="bm-ring">
      <svg viewBox="0 0 132 132" width="132" height="132" aria-hidden="true">
        <circle cx="66" cy="66" r={R} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="11" />
        <circle cx="66" cy="66" r={R} fill="none" stroke={color} strokeWidth="11" strokeLinecap="round"
          strokeDasharray={`${filled} ${C}`} transform="rotate(-90 66 66)" style={{ transition: 'stroke-dasharray .6s' }} />
      </svg>
      <div className="bm-ring-in"><div><b>{n === null ? '—' : `${Math.round(n)}%`}</b><span>Charge</span></div></div>
    </div>
  );
}

/* Temperature bar with normal / warning / critical zones and a marker. */
function TempBar({ label, value }) {
  const z = tempZone(value);
  const pct = pctOf(value, TEMP_SCALE_MAX);
  const w = TEMP_WARN / TEMP_SCALE_MAX * 100, c = TEMP_CRIT / TEMP_SCALE_MAX * 100;
  return (
    <div className="bm-sec">
      <div className="bm-temp-head">
        <span className="bm-label">{label}</span>
        {z && <Tag level={z.level}>{z.label}</Tag>}
      </div>
      <div className="bm-val">{fmt(value)}<small>°C</small></div>
      <div className="bm-zones" role="img" aria-label={`${label} ${fmt(value)} degrees, ${z?.label ?? 'no data'}`}>
        <span style={{ width: `${w}%`, background: COLORS.ok }} />
        <span style={{ width: `${c - w}%`, background: COLORS.warn }} />
        <span style={{ flex: 1, background: COLORS.bad }} />
        {pct !== null && <i className="bm-mark" style={{ left: `${pct}%` }} />}
      </div>
      <div className="bm-scale"><span>0</span><span>warning at {TEMP_WARN}</span><span>critical {TEMP_CRIT}</span></div>
      {z && <div className="bm-note"><b>{fmt(value)} °C · {z.label}</b> · warning at {TEMP_WARN}</div>}
    </div>
  );
}

function Reading({ label, value, unit, max, color }) {
  const n = toNum(value);
  return (
    <div className="bm-sec">
      <span className="bm-label">{label}</span>
      <div className="bm-val lg">{fmt(n, n !== null && n % 1 ? 1 : 0)}<small>{unit}</small></div>
      <Bar pct={pctOf(n, max)} color={color} label={`${label} ${fmt(n)} ${unit}`} />
      <div className="bm-scale"><span>0</span><span>{fmt(max)} {unit}</span></div>
    </div>
  );
}

function BatteryCard({ b }) {
  const soc = socStatus(b?.soc);
  const cur = currentMeaning(b?.current);
  const kwh = whToKwh(b?.available_energy);
  const sp = spreadStatus(b?.max_cell_voltage, b?.min_cell_voltage);
  const tMax = toNum(b?.max_cell_temp), tMin = toNum(b?.min_cell_temp);
  const tz = tempZone(tMax);
  return (
    <GlassCard title="Battery" bodyClassName="bm-body">
      <div className="bm-soc">
        <SocRing soc={b?.soc} />
        <div className="bm-soc-side">
          {soc ? <Tag level={soc.level}>{soc.label}</Tag> : <span className="bm-note">No charge data</span>}
          <div>
            <span className="bm-label">Energy available</span>
            <div className="bm-val">{kwh === null ? '—' : fmt(kwh, 1)}<small>kWh</small></div>
          </div>
        </div>
      </div>

      <div className="bm-sec">
        <span className="bm-label">Battery current</span>
        <div className="bm-val">{cur.text}</div>
      </div>

      <div className="bm-sec">
        <div className="bm-temp-head">
          <span className="bm-label">Cell voltage balance</span>
          {sp && <Tag level={sp.level}>{sp.label}</Tag>}
        </div>
        <div className="bm-val">{sp ? sp.mv : '—'}<small>mV spread</small></div>
        <div className="bm-bar" role="img" aria-label={`Cell voltage spread ${sp?.mv ?? 'unknown'} millivolts, limit ${SPREAD_LIMIT_MV}`}>
          <i style={{ width: `${pctOf(sp?.mv, SPREAD_SCALE_MV) ?? 0}%`, background: colorOf(sp?.level) }} />
          <u className="bm-limit" style={{ left: `${SPREAD_LIMIT_MV / SPREAD_SCALE_MV * 100}%` }} />
        </div>
        <div className="bm-scale"><span>0</span><span>limit {SPREAD_LIMIT_MV} mV</span><span>{SPREAD_SCALE_MV}</span></div>
        <div className="bm-kv">
          <div className="kv"><span>Lowest cell</span><b>{fmt(b?.min_cell_voltage, 3)} V</b></div>
          <div className="kv"><span>Highest cell</span><b>{fmt(b?.max_cell_voltage, 3)} V</b></div>
        </div>
      </div>

      <div className="bm-sec">
        <div className="bm-temp-head">
          <span className="bm-label">Cell temperature</span>
          {tz && <Tag level={tz.level}>{tz.label}</Tag>}
        </div>
        <div className="bm-val">{tMin === null || tMax === null ? '—' : `${fmt(tMin)}–${fmt(tMax)}`}<small>°C</small></div>
        <div className="bm-note">Warning at {TEMP_WARN} °C</div>
      </div>
    </GlassCard>
  );
}

function MotorCard({ m, g }) {
  return (
    <GlassCard title="Motor & controller" bodyClassName="bm-body">
      <div className="bm-pair">
        <Reading label="Speed" value={g?.speed} unit="km/h" max={SPEED_MAX} color={COLORS.accent} />
        <Reading label="Motor speed" value={m?.rpm} unit="rpm" max={RPM_MAX} color={COLORS.ok} />
      </div>
      <TempBar label="Motor temperature" value={m?.motor_temp} />
      <TempBar label="Controller temperature" value={m?.controller_temp} />
      <div className="bm-kv">
        <div className="kv"><span>RMS current</span><b>{fmt(m?.rms_current, 1)} A</b></div>
        <div className="kv"><span>Capacitor voltage</span><b>{fmt(m?.capacitor_voltage, 1)} V</b></div>
      </div>
    </GlassCard>
  );
}

function Input({ label, value, color }) {
  const n = toNum(value);
  return (
    <div className="bm-sec">
      <div className="bm-row"><span className="bm-label">{label}</span><span className="bm-val">{n === null ? '—' : fmt(n)}<small>%</small></span></div>
      <Bar pct={pctOf(n, 100)} color={color} label={`${label} ${fmt(n)} percent`} />
    </div>
  );
}

function DriverCard({ g }) {
  return (
    <GlassCard title="Driver inputs" bodyClassName="bm-body">
      <Input label="Throttle" value={g?.throttle} color={COLORS.accent} />
      <Input label="Brake" value={g?.brake} color={COLORS.bad} />
      <div className="bm-kv">
        <div className="kv"><span>Odometer</span><b>{fmt(g?.odometer)} km</b></div>
      </div>
    </GlassCard>
  );
}

function LimitsCard({ b }) {
  return (
    <GlassCard title="Current limits" subtitle="set by the battery" bodyClassName="bm-body">
      <div className="bm-kv">
        <div className="kv"><span>Drive current limit</span><b>{fmt(b?.drive_current_limit)} A</b></div>
        <div className="kv"><span>Regen current limit</span><b>{fmt(b?.regen_current_limit)} A</b></div>
      </div>
      <span className="bm-note">The most current the battery allows for driving and for energy recovery when braking.</span>
    </GlassCard>
  );
}

export default function BatteryMotor({ vehicleId }) {
  const [packet, setPacket] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const onPacket = useCallback(p => setPacket(p), []);
  const connected = useVehicleStream(vehicleId, onPacket);
  const lastAt = packet ? (packet.recorded_at ? new Date(packet.recorded_at) : new Date()) : null;
  const live = useLiveStatus(connected, lastAt);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const faults = faultList(packet?.general?.faults);
  const state = live
    ? <><b>Live</b> · updated {fmtAgo(lastAt, now)}</>
    : lastAt ? <><b>Offline</b> · last seen {fmtAgo(lastAt, now)}</>
    : connected ? 'Waiting for the first reading…' : 'Connecting…';

  return (
    <div className="bm">
      <div className="glass bm-strip" role="status">
        <span className={`bm-dot${live ? ' on' : ''}`} aria-hidden="true" />
        <span>{state}</span>
        {faults.length > 0 && (
          <span className="bm-faults"><AlertTriangle size={15} aria-hidden="true" />{faults.length} active {faults.length === 1 ? 'fault' : 'faults'}: {faults.join(', ')}</span>
        )}
      </div>
      <div className="bm-grid">
        <BatteryCard b={packet?.battery} />
        <MotorCard m={packet?.motor} g={packet?.general} />
        <DriverCard g={packet?.general} />
        <LimitsCard b={packet?.battery} />
      </div>
    </div>
  );
}
