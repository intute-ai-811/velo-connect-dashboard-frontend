import SocBar from '../../ui/SocBar';
import StatusBadge from '../../ui/StatusBadge';
import { fmtAgo } from '../../ui/format';

export default function VehicleTable({ rows, showCustomer, loading, emptyText, onOpen }) {
  return (
    <div className="table-wrap">
      <table className="fl-table">
        <thead>
          <tr><th>Vehicle</th><th>Battery</th><th>Status</th></tr>
        </thead>
        <tbody>
          {loading ? (
            Array.from({ length: 6 }, (_, i) => (
              <tr key={i} aria-hidden="true">
                <td><span className="fl-skel" style={{ width: 90 }} /></td>
                <td><span className="fl-skel" style={{ width: 110 }} /></td>
                <td><span className="fl-skel" style={{ width: 70 }} /></td>
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr><td colSpan={3}><div className="empty">{emptyText}</div></td></tr>
          ) : rows.map(v => {
            const below = showCustomer ? v.company_name : [v.make, v.model].filter(Boolean).join(' ');
            return (
              <tr key={v.vehicle_no} className="clickable" tabIndex={0}
                onClick={() => onOpen(v.vehicle_no)}
                onKeyDown={e => { if (e.key === 'Enter') onOpen(v.vehicle_no); }}>
                <td>
                  <span className="vid">{v.vehicle_no}</span>
                  {below && <span className="fl-cell-sub">{below}</span>}
                </td>
                <td><SocBar soc={v.soc} /></td>
                <td>
                  <StatusBadge status={v.status} />
                  <span className="fl-seen" title={v.last_seen ? new Date(v.last_seen).toLocaleString('en-IN') : undefined}>
                    {v.last_seen ? fmtAgo(v.last_seen) : 'Never seen'}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
