// BatteryCard.jsx
import GlassCard from '../../ui/GlassCard';
import { COLORS, socLevel, cellSpread, toNum } from '../../ui/status';
import { fmt } from '../../ui/format';

const R = 56, C = 2 * Math.PI * R;

export default function BatteryCard({ battery: b }) {
  const soc = toNum(b?.soc);
  const color = COLORS[socLevel(soc) ?? 'off'];
  const filled = soc === null ? 0 : (C * Math.min(Math.max(soc, 0), 100)) / 100;
  const spread = cellSpread(b?.max_cell_voltage, b?.min_cell_voltage);
  const lo = toNum(b?.min_cell_voltage), hi = toNum(b?.max_cell_voltage);
  const pos = v => `${Math.min(Math.max(((v - 2.8) / 1.4) * 100, 0), 100)}%`;   // 2.8–4.2 V scale
  const temps = b?.min_cell_temp != null && b?.max_cell_temp != null ? `${fmt(b.min_cell_temp)}–${fmt(b.max_cell_temp)} °C` : '—';
  return (
    <GlassCard title="Battery">
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <div style={{ position: 'relative', width: 132, height: 132, flexShrink: 0 }}>
          <svg viewBox="0 0 132 132" width="132" height="132" aria-hidden="true">
            <circle cx="66" cy="66" r={R} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="10" />
            <circle cx="66" cy="66" r={R} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
              strokeDasharray={`${filled} ${C}`} transform="rotate(-90 66 66)" style={{ transition: 'stroke-dasharray .6s' }} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
            <div><b style={{ fontSize: 30, fontWeight: 800, display: 'block', lineHeight: 1 }}>{soc === null ? '—' : `${Math.round(soc)}%`}</b><span className="sub">State of charge</span></div>
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="kv"><span>Current</span><b>{fmt(b?.current, 1)} A</b></div>
          <div className="kv"><span>Available</span><b>{fmt(b?.available_energy)} Wh</b></div>
          <div className="kv"><span>Cell temp</span><b>{temps}</b></div>
        </div>
      </div>
      <div style={{ marginTop: 14 }}>
        <div className="kv" style={{ border: 0, paddingBottom: 4 }}>
          <span>Cell voltage spread</span>
          <b style={{ color: spread ? COLORS[spread.level] : undefined }}>{spread ? `${spread.mv} mV · ${spread.level === 'ok' ? 'healthy' : 'high'}` : '—'}</b>
        </div>
        <div style={{ position: 'relative', height: 10, borderRadius: 6, background: 'rgba(255,255,255,.06)' }}>
          {lo !== null && hi !== null && (
            <i style={{ position: 'absolute', top: 0, bottom: 0, left: pos(lo), width: `calc(${pos(hi)} - ${pos(lo)} + 4px)`, borderRadius: 6, background: 'linear-gradient(90deg,var(--accent),var(--accent-2))' }} />
          )}
        </div>
        <div className="sub" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
          <span>2.8 V</span><span>min {fmt(lo, 3)} · max {fmt(hi, 3)}</span><span>4.2 V</span>
        </div>
      </div>
    </GlassCard>
  );
}
