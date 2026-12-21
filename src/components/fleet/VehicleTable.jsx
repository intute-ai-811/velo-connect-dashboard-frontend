import SocBar from '../../ui/SocBar';
import StatusBadge from '../../ui/StatusBadge';
import { fmtAgo } from '../../ui/format';

export default function VehicleTable({ rows, showCustomer, loading, emptyText, onOpen }) {
  const cols = showCustomer ? 5 : 4;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr><th>Vehicle</th>{showCustomer && <th>Customer</th>}<th>Battery</th><th>Last seen</th><th>Status</th></tr>
        </thead>
        <tbody>
          {loading ? (
            <tr><td colSpan={cols}><div className="center"><div className="spinner" />Loading fleet…</div></td></tr>
          ) : rows.length === 0 ? (
            <tr><td colSpan={cols}><div className="empty">{emptyText}</div></td></tr>
          ) : rows.map(v => (
            <tr key={v.vehicle_no} className="clickable" tabIndex={0}
              onClick={() => onOpen(v.vehicle_no)}
              onKeyDown={e => { if (e.key === 'Enter') onOpen(v.vehicle_no); }}>
              <td><div className="vid">{v.vehicle_no}</div><div className="sub">{[v.make, v.model].filter(Boolean).join(' ') || '—'}</div></td>
              {showCustomer && <td>{v.company_name || <span className="sub">—</span>}</td>}
              <td><SocBar soc={v.soc} /></td>
              <td className="sub" title={v.last_seen ? new Date(v.last_seen).toLocaleString('en-IN') : undefined}>
                {v.last_seen ? fmtAgo(v.last_seen) : 'Never'}
              </td>
              <td><StatusBadge status={v.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
