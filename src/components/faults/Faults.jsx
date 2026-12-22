import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, AlertTriangle, ChevronDown, Clock, ShieldCheck, X } from 'lucide-react';
import GlassCard from '../../ui/GlassCard';
import ErrorBanner from '../../ui/ErrorBanner';
import useFetch from '../../ui/useFetch';
import { COLORS } from '../../ui/status';
import { AXIS, GRID, SERIES, SURFACE, TOOLTIP, fmtClock, fmtDay } from '../../ui/chartTheme';
import {
  bucketEvents, conditionText, distinctCodes, durationText, inBucket, prettyCode,
  seriesKeys, sortNewestFirst, summarize, totalTimeText,
} from './faultsModel';
import './faults.css';

const DAY = 86_400_000;
const PAGE = 50;
const RANGES = [
  { id: '24h', label: '24 h', ms: DAY },
  { id: '7d', label: '7 days', ms: 7 * DAY },
  { id: '30d', label: '30 days', ms: 30 * DAY },
];

const dateInputValue = ms => {
  const d = new Date(ms);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const parseLocalDate = (s, endOfDay) => {
  const [y, m, d] = s.split('-').map(Number);
  return endOfDay ? new Date(y, m - 1, d, 23, 59, 59, 999).getTime() : new Date(y, m - 1, d).getTime();
};
const fmtStart = iso => {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    time: d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
  };
};

function BarTip({ active, payload, unit, keys }) {
  if (!active || !payload?.length) return null;
  const b = payload[0].payload;
  const title = unit === 'hour'
    ? `${fmtDay(b.start)}, ${fmtClock(b.start)}–${fmtClock(b.end)}`
    : new Date(b.start).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <div style={TOOLTIP.contentStyle} className="fh-tip">
      <div style={TOOLTIP.labelStyle}>{title}</div>
      <b>{b.count} {b.count === 1 ? 'fault' : 'faults'}</b>
      {Object.entries(b.byCode).map(([code, n]) => (
        <div key={code} className="fh-tip-row">
          {keys && <i style={{ background: SERIES[keys.indexOf(code)] }} />}
          <span>{prettyCode(code)}</span><b>{n}</b>
        </div>
      ))}
      {b.count > 0 && <div style={TOOLTIP.labelStyle} className="fh-tip-hint">Click to filter the list</div>}
    </div>
  );
}

function FaultChart({ buckets, unit, keys, selected, onPick }) {
  const data = buckets.map(b => ({ ...b, ...Object.fromEntries((keys ?? []).map(k => [k, b.byCode[k] || 0])) }));
  const max = Math.max(1, ...data.map(d => d.count));
  const pick = d => { if (d?.count > 0) onPick(selected?.start === d.start ? null : d); };
  const dim = d => (selected && selected.start !== d.start ? 0.35 : 1);
  const tick = unit === 'hour' ? b => fmtClock(b) : fmtDay;
  const common = { cursor: 'pointer', stroke: SURFACE, strokeWidth: 2 };
  return (
    <div className="fh-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }} barCategoryGap="22%">
          <CartesianGrid {...GRID} />
          <XAxis dataKey="start" {...AXIS} tickFormatter={tick} minTickGap={24} />
          <YAxis {...AXIS} axisLine={false} allowDecimals={false} domain={[0, Math.max(max, 3)]} />
          <Tooltip content={<BarTip unit={unit} keys={keys} />} cursor={{ fill: 'rgba(255,255,255,.05)' }} />
          {keys
            ? keys.map((k, i) => (
              <Bar key={k} dataKey={k} name={prettyCode(k)} stackId="f" fill={SERIES[i]} radius={i === keys.length - 1 ? [4, 4, 0, 0] : 0} {...common} onClick={pick}>
                {data.map(d => <Cell key={d.start} fillOpacity={dim(d)} strokeOpacity={dim(d)} />)}
              </Bar>
            ))
            : (
              <Bar dataKey="count" name="Faults" fill={SERIES[0]} radius={[4, 4, 0, 0]} {...common} stroke="none" onClick={pick}>
                {data.map(d => <Cell key={d.start} fillOpacity={dim(d)} />)}
              </Bar>
            )}
          {keys && keys.length > 1 && <Legend iconType="circle" iconSize={9} wrapperStyle={{ fontSize: 12, color: COLORS.muted, paddingTop: 6 }} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Tile({ icon: Icon, label, value, sub, color }) {
  return (
    <div className="glass fh-tile">
      <div className="fh-tile-label">{Icon && <Icon size={14} color={color} />}{label}</div>
      <div className="fh-tile-value" style={color ? { color } : undefined}>{value}</div>
      {sub && <div className="fh-tile-sub">{sub}</div>}
    </div>
  );
}

function StatusPill({ active }) {
  const c = active ? COLORS.bad : COLORS.ok;
  return <span className={`fh-pill${active ? ' live' : ''}`} style={{ '--c': c }}><i />{active ? 'Active' : 'Resolved'}</span>;
}

function Row({ e }) {
  const [open, setOpen] = useState(false);
  const s = fmtStart(e.activated_at);
  const at = conditionText(e.speed_at_activation, e.soc_at_activation);
  const end = e.is_active ? '' : conditionText(e.speed_at_deactivation, e.soc_at_deactivation);
  const endTime = e.deactivated_at ? fmtStart(e.deactivated_at) : null;
  return (
    <>
      <tr className="fh-row">
        <td data-label="Status"><StatusPill active={e.is_active} /></td>
        <td data-label="Fault" className="fh-fault"><b>{prettyCode(e.fault_code)}</b><code>{e.fault_code}</code></td>
        <td data-label="Started"><b>{s.date}</b> <span className="fh-time">{s.time}</span></td>
        <td data-label="Lasted" className={e.is_active ? 'fh-ongoing' : ''}>{durationText(e.duration_seconds, e.is_active)}</td>
        <td data-label="At the time">
          <span>{at || '-'}</span>
          {end && (
            <button type="button" className="fh-more" aria-expanded={open} onClick={() => setOpen(o => !o)}>
              Ended <ChevronDown size={13} style={{ transform: open ? 'rotate(180deg)' : 'none' }} />
            </button>
          )}
          {open && end && <span className="fh-end">Ended{endTime ? ` at ${endTime.time}` : ""} · {end}</span>}
        </td>
      </tr>
    </>
  );
}

export default function Faults({ vehicleId }) {
  const [rangeId, setRangeId] = useState('7d');
  const [stamp, setStamp] = useState(() => Date.now());
  const [dates, setDates] = useState(() => ({ from: dateInputValue(Date.now() - 7 * DAY), to: dateInputValue(Date.now()) }));
  const [custom, setCustom] = useState(null); // applied { from, to } in ms
  const [code, setCode] = useState('');
  const [bucket, setBucket] = useState(null);
  const [shown, setShown] = useState(PAGE);

  const win = useMemo(() => {
    if (rangeId === 'custom' && custom) return { from: custom.from, to: custom.to };
    const r = RANGES.find(x => x.id === rangeId) ?? RANGES[1];
    return { from: stamp - r.ms, to: stamp };
  }, [rangeId, custom, stamp]);

  const params = useMemo(() => {
    const p = { from: new Date(win.from).toISOString(), limit: 500, offset: 0 };
    if (rangeId === 'custom') p.to = new Date(win.to).toISOString();
    return p;
  }, [win, rangeId]);
  const { data, error, loading, retry } = useFetch(`/api/vehicles/${encodeURIComponent(vehicleId)}/fault-events`, params);

  const all = useMemo(() => sortNewestFirst(data?.events ?? []), [data]);
  const codes = useMemo(() => distinctCodes(all), [all]);
  const events = useMemo(() => (code ? all.filter(e => e.fault_code === code) : all), [all, code]);
  const unit = rangeId === '24h' ? 'hour' : 'day';
  const buckets = useMemo(() => bucketEvents(events, win.from, win.to, unit), [events, win, unit]);
  const keys = useMemo(() => seriesKeys(events), [events]);
  const sum = useMemo(() => summarize(events, win.to), [events, win.to]);
  const rows = useMemo(() => events.filter(e => inBucket(e, bucket)), [events, bucket]);
  const truncated = (data?.total ?? 0) > all.length;

  const pickRange = id => { setRangeId(id); setBucket(null); setShown(PAGE); if (id !== 'custom') setStamp(Date.now()); };
  const applyCustom = () => {
    if (!dates.from || !dates.to) return;
    const a = parseLocalDate(dates.from, false), b = parseLocalDate(dates.to, true);
    setCustom({ from: Math.min(a, b), to: Math.max(a, b) });
    setBucket(null); setShown(PAGE);
  };
  const rangeLabel = rangeId === 'custom' ? 'selected dates' : rangeId === '24h' ? 'last 24 h' : `last ${rangeId === '7d' ? '7' : '30'} days`;
  const bucketLabel = bucket && (unit === 'hour' ? `${fmtDay(bucket.start)}, ${fmtClock(bucket.start)}` : fmtDay(bucket.start));

  return (
    <div className="fh">
      <div className="fh-filters">
        <div className="fh-seg" role="group" aria-label="Time range">
          {[...RANGES, { id: 'custom', label: 'Custom' }].map(r => (
            <button key={r.id} type="button" className={`chip${rangeId === r.id ? ' active' : ''}`} aria-pressed={rangeId === r.id} onClick={() => pickRange(r.id)}>{r.label}</button>
          ))}
        </div>
        {rangeId === 'custom' && (
          <div className="fh-custom">
            <label>From<input type="date" value={dates.from} max={dates.to || undefined} onChange={e => setDates(d => ({ ...d, from: e.target.value }))} /></label>
            <label>To<input type="date" value={dates.to} min={dates.from || undefined} onChange={e => setDates(d => ({ ...d, to: e.target.value }))} /></label>
            <button type="button" className="btn btn-primary btn-sm" onClick={applyCustom}>Apply</button>
          </div>
        )}
        {codes.length > 1 && (
          <label className="fh-code">Fault type
            <select value={code} onChange={e => { setCode(e.target.value); setBucket(null); setShown(PAGE); }}>
              <option value="">All faults</option>
              {codes.map(c => <option key={c} value={c}>{prettyCode(c)}</option>)}
            </select>
          </label>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={retry} />}

      {rangeId === 'custom' && !custom && <GlassCard><div className="empty"><strong>Pick a start and end date</strong>Then press Apply.</div></GlassCard>}

      {!(rangeId === 'custom' && !custom) && (
        <>
          <div className="fh-tiles">
            {loading
              ? [0, 1, 2, 3].map(i => <div key={i} className="glass fh-tile fh-skel" />)
              : (
                <>
                  <Tile icon={AlertTriangle} label="Faults in range" value={sum.count} sub={rangeLabel} />
                  <Tile icon={Activity} label="Active now" value={sum.active > 0 ? `${sum.active} active` : 'All clear'} color={sum.active > 0 ? COLORS.bad : COLORS.ok} sub={sum.active > 0 ? 'Needs attention' : 'No open faults'} />
                  <Tile icon={AlertTriangle} label="Most common" value={sum.top ? prettyCode(sum.top.code) : 'None'} sub={sum.top ? `${sum.top.count} ${sum.top.count === 1 ? 'time' : 'times'}` : 'Nothing to report'} />
                  <Tile icon={Clock} label="Total time in fault" value={totalTimeText(sum.totalSeconds)} sub={rangeLabel} />
                </>
              )}
          </div>

          <GlassCard title={unit === 'hour' ? 'Faults per hour' : 'Faults per day'} subtitle={rangeLabel}>
            {loading
              ? <div className="fh-chart fh-skel" />
              : <FaultChart buckets={buckets} unit={unit} keys={keys} selected={bucket} onPick={b => { setBucket(b); setShown(PAGE); }} />}
          </GlassCard>

          <GlassCard
            title="Fault events"
            subtitle={rows.length ? `${rows.length}${truncated ? '+' : ''}` : undefined}
            action={bucket && <button type="button" className="fh-clear" onClick={() => setBucket(null)}>Showing {bucketLabel} · clear <X size={12} /></button>}
            bodyClassName="fh-body"
          >
            {loading && <div className="fh-skel-rows">{[0, 1, 2, 3].map(i => <div key={i} className="fh-skel" />)}</div>}
            {!loading && data && rows.length === 0 && (
              <div className="empty"><ShieldCheck size={28} color={COLORS.ok} /><strong>No faults in this range — nice.</strong>{bucket ? 'Try clearing the day filter.' : 'Everything ran clean.'}</div>
            )}
            {rows.length > 0 && (
              <div className="table-wrap">
                <table className="table fh-table">
                  <thead><tr><th>Status</th><th>Fault</th><th>Started</th><th>Lasted</th><th>At the time</th></tr></thead>
                  <tbody>{rows.slice(0, shown).map(e => <Row key={e.fault_event_id} e={e} />)}</tbody>
                </table>
              </div>
            )}
            {rows.length > shown && (
              <div className="fh-foot">
                <span className="sub">Showing {shown} of {rows.length}</span>
                <button type="button" className="btn btn-sm" onClick={() => setShown(s => s + PAGE)}>Load {Math.min(PAGE, rows.length - shown)} more</button>
              </div>
            )}
            {truncated && rows.length <= shown && <div className="fh-foot"><span className="sub">Showing the latest {all.length} of {data.total} faults. Narrow the range to see older ones.</span></div>}
          </GlassCard>
        </>
      )}
    </div>
  );
}
