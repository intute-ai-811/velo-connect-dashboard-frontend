import { COLORS, socLevel, toNum } from './status';
export default function SocBar({ soc }) {
  const v = toNum(soc);
  if (v === null) return <span className="sub">—</span>;
  const pct = Math.min(Math.max(v, 0), 100);
  const color = COLORS[socLevel(pct)];
  return (
    <div className="socbar">
      <div className="socbar-track"><i style={{ width: `${pct}%`, background: color }} /></div>
      <em style={{ color }}>{Math.round(pct)}%</em>
    </div>
  );
}
