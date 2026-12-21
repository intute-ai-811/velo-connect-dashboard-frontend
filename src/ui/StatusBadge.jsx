import { STATUS_COLOR } from './status';
const LABEL = { online: 'Online', idle: 'Idle', offline: 'Offline', fault: 'Fault' };
export default function StatusBadge({ status }) {
  const s = LABEL[status] ? status : 'offline';
  return <span className="status-badge" style={{ '--c': STATUS_COLOR[s] }}>{LABEL[s]}</span>;
}
