export default function Sparkline({ values, color = 'var(--accent)', height = 26 }) {
  const nums = values.filter(v => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
  if (nums.length < 2) return <svg width="100%" height={height} aria-hidden="true" />;
  const min = Math.min(...nums), max = Math.max(...nums), span = max - min || 1;
  const pts = nums.map((v, i) => `${(i / (nums.length - 1)) * 100},${height - 2 - ((v - min) / span) * (height - 4)}`).join(' ');
  return (
    <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" width="100%" height={height} aria-hidden="true">
      <polyline fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" points={pts} />
    </svg>
  );
}
