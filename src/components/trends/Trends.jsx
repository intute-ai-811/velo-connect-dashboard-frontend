import { useState, useMemo, useCallback, useEffect } from 'react';
import { ResponsiveContainer, LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from 'recharts';
import GlassCard from '../../ui/GlassCard';
import ErrorBanner from '../../ui/ErrorBanner';
import Tabs from '../../ui/Tabs';
import useFetch from '../../ui/useFetch';
import { fmt } from '../../ui/format';
import { COLORS } from '../../ui/status';
import { SERIES, SURFACE, AXIS, GRID, LIMIT, LIMITS, TOOLTIP, fmtClock, fmtDay } from '../../ui/chartTheme';
import { useVehicleStream } from '../../hooks';
import {
  RANGES, rangeFrom, rowsToPoints, packetToPoint, mergePoints, insertGaps, hasData, niceDomain, timeTicks,
  faultMarkers, faultsAt, tableRows, speedSummary, socSummary, currentSummary, tempSummary, spreadSummary, MIN,
} from './trendsData';
import './trends.css';

const RANGE_TABS = Object.entries(RANGES).map(([id, r]) => ({ id, label: r.label }));
const ACTIVE_DOT = { r: 5, stroke: SURFACE, strokeWidth: 2 };
const MARGIN = { top: 8, right: 80, left: 0, bottom: 0 };
const signed = v => (v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v), 1)}`);

/* ---------- tooltip ---------- */
function Tip({ active, payload, label, series, markers, bucketMs, day }) {
  if (!active || !payload?.length) return null;
  const faults = faultsAt(markers, label, bucketMs);
  const when = day ? `${fmtDay(label)}, ${fmtClock(label)}` : fmtClock(label);
  return (
    <div className="tr-tip">
      <div className="tr-tip-time">{when}</div>
      {series.map(s => {
        const p = payload.find(x => x.dataKey === s.key);
        const v = p?.value;
        return (
          <div key={s.key} className="tr-tip-row">
            <i style={{ background: s.color }} />
            <span>{s.name}</span>
            <b>{v === null || v === undefined ? 'no data' : `${s.signed ? signed(v) : fmt(v, s.digits ?? 1)} ${s.unit}`}</b>
          </div>
        );
      })}
      {faults.length > 0 && <div className="tr-tip-fault">Fault: {faults.join(', ')}</div>}
    </div>
  );
}

/* ---------- shared chart pieces (plain functions, so recharts sees the elements) ---------- */
function xy(ax, y, formatY) {
  return [
    <CartesianGrid key="g" {...GRID} />,
    <XAxis key="x" dataKey="ts" type="number" scale="time" domain={[ax.from, ax.to]} ticks={ax.ticks} allowDataOverflow
      tickFormatter={ax.day ? fmtDay : fmtClock} stroke={AXIS.stroke} tick={AXIS.tick} tickLine={AXIS.tickLine} interval={0} />,
    <YAxis key="y" domain={y.domain} ticks={y.ticks} width={44} stroke={AXIS.stroke} tick={AXIS.tick} tickLine={AXIS.tickLine} axisLine={false}
      tickFormatter={formatY} allowDataOverflow />,
  ];
}
const faultLines = (ax) => ax.markers.map(m => (
  <ReferenceLine key={`f${m.ts}`} x={m.ts} stroke={COLORS.bad} strokeWidth={1} strokeOpacity={0.4} />
));
const tip = (ax, series) => (
  <Tooltip key="tip" cursor={TOOLTIP.cursor} isAnimationActive={false}
    content={<Tip series={series} markers={ax.markers} bucketMs={ax.bucketMs} day={ax.day} />} />
);
const limitLine = (y, kind, text) => (
  <ReferenceLine key={`l${y}`} y={y} {...LIMIT[kind]} label={{ value: text, position: 'insideTopLeft', fill: LIMIT[kind].stroke, fontSize: 11 }} />
);
function endLabel(points, key, text, color) {
  let idx = -1;
  points.forEach((p, i) => { if (p[key] !== null && p[key] !== undefined) idx = i; });
  return function EndLabel({ x, y, index }) {
    if (index !== idx || x == null) return null;
    return <text x={x + 8} y={y} dy={4} fill={color} fontSize={12} fontWeight={600}>{text}</text>;
  };
}

/* ---------- card ---------- */
function TrendCard({ title, subtitle, big, unit, takeaway, points, columns, label, height = 200, className = '', children, overlay, legend }) {
  const [table, setTable] = useState(false);
  const keys = columns.map(c => c.key);
  const empty = !hasData(points, keys);
  const rows = useMemo(() => (table ? tableRows(points, keys) : []), [table, points]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <GlassCard className={`tr-card ${className}`} bodyClassName="tr-body">
      <div className="tr-head">
        <div>
          <h3 className="tr-title">{title}</h3>
          {subtitle && <p className="tr-sub">{subtitle}</p>}
        </div>
        <div className="tr-big" aria-label={`${title} now`}><strong>{big}</strong>{unit && <span>{unit}</span>}</div>
      </div>
      <p className="tr-take">{empty ? 'No readings in this range.' : takeaway}</p>
      {empty ? (
        <div className="tr-empty" style={{ height }}>No data in this range</div>
      ) : table ? (
        <div className="tr-tablewrap" style={{ maxHeight: height + 30 }}>
          <table className="tr-table">
            <thead><tr><th>Time</th>{columns.map(c => <th key={c.key}>{c.label} ({c.unit})</th>)}</tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.ts}>
                  <td>{new Date(r.ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                  {columns.map(c => <td key={c.key}>{c.signed ? signed(r[c.key]) : fmt(r[c.key], c.digits ?? 1)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (<>
        {legend}
        <div className="tr-chart" role="img" aria-label={label} style={{ height }}>
          {overlay}
          <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
        </div>
      </>)}
      <div className="tr-foot">
        <button type="button" className="tr-link" aria-pressed={table} onClick={() => setTable(t => !t)} disabled={empty}>
          {table ? 'Show chart' : 'Table'}
        </button>
      </div>
    </GlassCard>
  );
}

function Skeleton() {
  return (
    <div className="tr-grid" aria-busy="true" aria-label="Loading charts">
      {[0, 1, 2, 3, 4].map(i => (
        <div key={i} className={`glass tr-card tr-skel ${i > 2 ? 'tr-half' : ''}`}>
          <span className="tr-skel-bar" style={{ width: '40%' }} />
          <span className="tr-skel-bar" style={{ width: '65%', height: 10 }} />
          <span className="tr-skel-block" />
        </div>
      ))}
    </div>
  );
}

/* ---------- one range ---------- */
function RangeView({ vehicleId, range, onRange }) {
  const cfg = RANGES[range];
  const live = range === 'live';
  const [anchor, setAnchor] = useState(() => Date.now());
  useEffect(() => {
    if (live) return undefined;
    const t = setInterval(() => setAnchor(Date.now()), 5 * MIN);
    return () => clearInterval(t);
  }, [live]);

  const from = useMemo(() => rangeFrom(range, anchor), [range, anchor]);
  const fromIso = useMemo(() => new Date(from).toISOString(), [from]);
  const base = `/api/vehicles/${encodeURIComponent(vehicleId)}`;
  const series = useFetch(`${base}/analytics`, { from: fromIso, interval: cfg.interval }, { refreshMs: live ? 0 : 60_000 });
  const faults = useFetch(`${base}/fault-events`, { from: fromIso, limit: 200 }, { refreshMs: 60_000 });

  const [buffer, setBuffer] = useState([]);
  const onData = useCallback(p => {
    const pt = packetToPoint(p);
    if (pt) setBuffer(prev => mergePoints(prev, [pt], pt.ts));
  }, []);
  const connected = useVehicleStream(vehicleId, onData, live);

  const seed = useMemo(() => rowsToPoints(series.data), [series.data]);
  const points = useMemo(() => {
    let pts = seed;
    if (live && buffer.length) pts = mergePoints(seed, buffer, buffer[buffer.length - 1].ts);
    return insertGaps(pts, cfg.bucketMs);
  }, [seed, buffer, live, cfg.bucketMs]);

  const lastTs = points.length ? points.reduce((m, p) => Math.max(m, p.ts), 0) : null;
  const to = live ? Math.max(lastTs ?? anchor, anchor) : Math.max(anchor, lastTs ?? 0);
  const axFrom = live ? to - 10 * MIN : from;
  const markers = useMemo(() => faultMarkers(faults.data?.events, axFrom, to), [faults.data, axFrom, to]);
  const ax = useMemo(() => ({
    from: axFrom, to, day: cfg.day, bucketMs: cfg.bucketMs, markers, ticks: timeTicks(axFrom, to),
  }), [axFrom, to, cfg, markers]);

  const sp = speedSummary(points), so = socSummary(points), cu = currentSummary(points), te = tempSummary(points), sd = spreadSummary(points);
  const spreadDom = useMemo(() => niceDomain(points.map(p => p.spreadMv), { floor: 0, include: [0, LIMITS.cellSpreadMv.warn + 10] }), [points]);
  const tempDom = useMemo(() => niceDomain(points.flatMap(p => [p.motorTemp, p.controllerTemp, p.cellTemp]), { floor: 0, include: [LIMITS.temp.warn + 5] }), [points]);
  const speedDom = useMemo(() => niceDomain(points.map(p => p.speed), { floor: 0, include: [0, 10] }), [points]);
  const curDom = useMemo(() => niceDomain(points.map(p => p.current), { include: [0] }), [points]);
  const socDom = { domain: [0, 100], ticks: [0, 25, 50, 75, 100] };

  const whole = points.length === 0 && !series.loading;
  const updated = lastTs ? new Date(lastTs).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : null;
  const rangeName = cfg.label.toLowerCase();
  const T = LIMITS.temp;

  const speedSeries = [{ key: 'speed', name: 'Speed', color: SERIES[0], unit: 'km/h' }];
  const socSeries = [{ key: 'soc', name: 'Battery', color: SERIES[0], unit: '%', digits: 0 }];
  const curSeries = [{ key: 'current', name: 'Current', color: SERIES[0], unit: 'A', signed: true }];
  const tempSeries = [
    { key: 'motorTemp', name: 'Motor', color: SERIES[0], unit: '°C' },
    { key: 'controllerTemp', name: 'Controller', color: SERIES[1], unit: '°C' },
    { key: 'cellTemp', name: 'Battery cell max', color: SERIES[2], unit: '°C' },
  ];
  const spreadSeries = [{ key: 'spreadMv', name: 'Spread', color: SERIES[0], unit: 'mV', digits: 0 }];
  const col = s => ({ key: s.key, label: s.name, unit: s.unit, digits: s.digits, signed: s.signed });
  const lineProps = { type: 'monotone', strokeWidth: 2, dot: false, activeDot: ACTIVE_DOT, connectNulls: false, isAnimationActive: false };

  return (
    <div className="tr-root">
      <div className="tr-bar">
        <Tabs className="glass" tabs={RANGE_TABS} value={range} onChange={onRange} />
        <div className="tr-bar-info">
          <span className="tr-key"><i className="tr-key-fault" />fault</span>
          {live && connected ? <span className="live-dot">Live</span> : updated && <span className="tr-updated">Updated {updated}</span>}
        </div>
      </div>

      {series.error && <ErrorBanner message={series.error} onRetry={series.retry} />}
      {series.loading && !series.data ? <Skeleton /> : whole ? (
        <GlassCard><div className="empty"><strong>No data in this range</strong>Try a longer range, or check that the vehicle has been online.</div></GlassCard>
      ) : (
        <div className="tr-grid">
          <TrendCard title="Speed" subtitle="How fast the vehicle was moving" big={fmt(sp.now)} unit="km/h"
            takeaway={`Now ${fmt(sp.now)} km/h · avg moving ${fmt(sp.avgMoving)} km/h · max ${fmt(sp.max)} km/h`}
            points={points} columns={[col(speedSeries[0])]} label={`Line chart of speed in km/h over ${rangeName}`}>
            <LineChart data={points} syncId="trends" margin={MARGIN}>
              {xy(ax, speedDom)}{faultLines(ax)}{tip(ax, speedSeries)}
              <Line dataKey="speed" stroke={SERIES[0]} {...lineProps} />
            </LineChart>
          </TrendCard>

          <TrendCard title="Battery level" subtitle="Charge left in the battery" big={fmt(so.now)} unit="%"
            takeaway={`${fmt(so.now)}% now · used ${fmt(so.used)}% in this range`}
            points={points} columns={[col(socSeries[0])]} label={`Area chart of battery percentage over ${rangeName}, with low at 50 and critical at 20`}>
            <AreaChart data={points} syncId="trends" margin={MARGIN}>
              <defs>
                <linearGradient id="tr-soc" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={SERIES[0]} stopOpacity={0.35} /><stop offset="100%" stopColor={SERIES[0]} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              {xy(ax, socDom)}{faultLines(ax)}
              {limitLine(LIMITS.soc.warn, 'warn', 'Low')}{limitLine(LIMITS.soc.bad, 'bad', 'Critical')}
              {tip(ax, socSeries)}
              <Area dataKey="soc" stroke={SERIES[0]} fill="url(#tr-soc)" {...lineProps} />
            </AreaChart>
          </TrendCard>

          <TrendCard title="Battery current" subtitle="Power flowing into or out of the battery" big={signed(cu.now)} unit="A"
            takeaway={`${cu.now === null ? '—' : cu.now > 0 ? 'Charging' : cu.now < 0 ? 'Driving' : 'Idle'} now · peak charge ${fmt(cu.peakCharge, 1)} A · peak draw ${fmt(cu.peakDraw, 1)} A`}
            points={points} columns={[col(curSeries[0])]} label={`Line chart of battery current in amps over ${rangeName}; above zero is charging, below zero is driving`}
            overlay={<><span className="tr-side tr-side-top">Charging ↑</span><span className="tr-side tr-side-bot">Driving ↓</span></>}>
            <LineChart data={points} syncId="trends" margin={MARGIN}>
              {xy(ax, curDom)}{faultLines(ax)}
              <ReferenceLine y={0} stroke="rgba(255,255,255,.55)" strokeWidth={1.5} />
              {tip(ax, curSeries)}
              <Line dataKey="current" stroke={SERIES[0]} {...lineProps} />
            </LineChart>
          </TrendCard>

          <TrendCard title="Temperatures" subtitle="Keep below 70 °C" big={fmt(te.hottestNow)} unit="°C"
            takeaway={`Hottest now ${fmt(te.hottestNow)} °C · peak ${fmt(te.peak)} °C in this range`}
            className="tr-half" height={220}
            legend={<div className="tr-legend">{tempSeries.map(s => <span key={s.key}><i style={{ background: s.color }} />{s.name}</span>)}</div>}
            points={points} columns={tempSeries.map(col)} label={`Line chart of motor, controller and battery cell temperatures in degrees Celsius over ${rangeName}`}>
            <LineChart data={points} syncId="trends" margin={MARGIN}>
              {xy(ax, tempDom)}{faultLines(ax)}
              {limitLine(T.warn, 'warn', 'Warning')}{limitLine(T.bad, 'bad', 'Critical')}
              {tip(ax, tempSeries)}
              {tempSeries.map(s => (
                <Line key={s.key} dataKey={s.key} name={s.name} stroke={s.color} {...lineProps} label={endLabel(points, s.key, s.name.replace('Battery cell max', 'Battery'), s.color)} />
              ))}
            </LineChart>
          </TrendCard>

          <TrendCard title="Cell voltage balance" subtitle="Healthy below 50 mV" big={fmt(sd.now)} unit="mV"
            takeaway={`${fmt(sd.now)} mV now · worst ${fmt(sd.max)} mV${sd.max !== null && sd.max > LIMITS.cellSpreadMv.warn ? ' (unbalanced)' : ''}`}
            className="tr-half" height={220}
            points={points} columns={[col(spreadSeries[0])]} label={`Line chart of the voltage difference between the highest and lowest battery cell in millivolts over ${rangeName}`}>
            <LineChart data={points} syncId="trends" margin={MARGIN}>
              {xy(ax, spreadDom)}{faultLines(ax)}
              {limitLine(LIMITS.cellSpreadMv.warn, 'warn', 'Unbalanced')}
              {tip(ax, spreadSeries)}
              <Line dataKey="spreadMv" stroke={SERIES[0]} {...lineProps} />
            </LineChart>
          </TrendCard>
        </div>
      )}
    </div>
  );
}

export default function Trends({ vehicleId }) {
  const [range, setRange] = useState('today');
  /* remount per vehicle + range so no data from another range is ever shown */
  return <RangeView key={`${vehicleId}|${range}`} vehicleId={vehicleId} range={range} onRange={setRange} />;
}
