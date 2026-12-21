// RickshawFallback.jsx — static side view when WebGL is unavailable.
export default function RickshawFallback({ batteryColor }) {
  return (
    <svg viewBox="0 0 320 200" role="img" aria-label="E-rickshaw" style={{ width: '100%', height: '100%' }}>
      <rect x="40" y="38" width="230" height="10" rx="4" fill="#16a34a" />
      <path d="M60 48v80M150 48v80M245 48l-10 60" stroke="#cbd5e1" strokeWidth="3" />
      <path d="M235 108 L285 112 L292 140 L240 150 Z" fill="#dfe6ee" />
      <rect x="40" y="128" width="200" height="12" rx="3" fill="#1b2233" />
      <rect x="70" y="112" width="70" height="16" rx="3" fill={batteryColor} />
      <circle cx="80" cy="160" r="22" fill="#0f1422" stroke="#64748b" strokeWidth="4" />
      <circle cx="270" cy="162" r="18" fill="#0f1422" stroke="#64748b" strokeWidth="4" />
    </svg>
  );
}
