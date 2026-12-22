/* One chart look for every vehicle tab. Validated (dataviz validator, dark,
   surface #0d1528, all-pairs): SERIES[0..2] pass CVD and contrast checks.
   - A single-series chart always uses SERIES[0].
   - Multi-series charts take SERIES in order, never more than three.
   - Status colours (ok / warn / bad from status.js) are only for state, never for a series. */
import { COLORS } from './status';

export const SERIES = ['#338ced', '#e76624', '#00a888'];
export const SURFACE = '#0d1528';

export const AXIS = {
  stroke: 'rgba(255,255,255,.10)',
  tick: { fill: '#8d9bbd', fontSize: 12 },
  tickLine: false,
};
export const GRID = { stroke: 'rgba(255,255,255,.06)', vertical: false };

/* Threshold lines: dashed, coloured by the state they mark, always labelled. */
export const LIMIT = {
  warn: { stroke: COLORS.warn, strokeDasharray: '4 4', strokeWidth: 1 },
  bad: { stroke: COLORS.bad, strokeDasharray: '4 4', strokeWidth: 1 },
};

export const TOOLTIP = {
  contentStyle: { background: SURFACE, border: '1px solid rgba(255,255,255,.14)', borderRadius: 10, color: '#eef4ff', fontSize: 12 },
  labelStyle: { color: '#8d9bbd', marginBottom: 4 },
  itemStyle: { color: '#eef4ff', padding: 0 },
  cursor: { stroke: 'rgba(255,255,255,.35)', strokeWidth: 1 },
};

/* Limits used for reference lines and status tags (match status.js rules). */
export const LIMITS = {
  temp: { warn: 70, bad: 90, unit: '°C' },
  soc: { warn: 50, bad: 20, unit: '%' },
  cellSpreadMv: { warn: 50, unit: 'mV' },
};

export const fmtClock = ts => new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
export const fmtDay = ts => new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
