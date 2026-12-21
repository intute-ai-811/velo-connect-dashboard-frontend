export default function StatTile({ icon: Icon, label, value, total, color, sublabel }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div className="glass stat">
      <div className="stat-label">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>{Icon && <Icon size={14} color={color} />}{label}</span>
        <span className="pill" style={{ color, background: `color-mix(in srgb, ${color} 15%, transparent)` }}>{pct}%</span>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-track"><i style={{ width: `${pct}%`, background: color }} /></div>
      {sublabel && <div className="stat-sub">{sublabel}</div>}
    </div>
  );
}
