// DriveCard.jsx
import GlassCard from '../../ui/GlassCard';
import Sparkline from '../../ui/Sparkline';
import { COLORS, tempLevel } from '../../ui/status';
import { fmt } from '../../ui/format';

function Gauge({ label, value, unit, color, series }) {
  return (
    <div className="gauge">
      <span>{label}</span>
      <b style={color ? { color } : undefined}>{value}{unit && <small>{unit}</small>}</b>
      <Sparkline values={series} color={color ?? COLORS.muted} />
    </div>
  );
}

export default function DriveCard({ packet, samples }) {
  const g = packet?.general, m = packet?.motor;
  const col = k => samples.map(s => s[k]);
  const tl = tempLevel(m?.motor_temp);
  return (
    <GlassCard title="Drive" subtitle="last 10 min">
      <div className="gauges">
        <Gauge label="Speed" value={fmt(g?.speed)} unit="km/h" color={COLORS.accent} series={col('speed')} />
        <Gauge label="Motor RPM" value={fmt(m?.rpm)} color={COLORS.ok} series={col('rpm')} />
        <Gauge label="Motor temp" value={fmt(m?.motor_temp)} unit="°C" color={tl && tl !== 'ok' ? COLORS[tl] : COLORS.accent} series={col('motorTemp')} />
        <Gauge label="Throttle / Brake" value={`${fmt(g?.throttle)}%`} unit={`/ ${fmt(g?.brake)}%`} series={col('throttle')} />
      </div>
    </GlassCard>
  );
}
