import { AlertCircle, RefreshCcw } from 'lucide-react';
export default function ErrorBanner({ message, onRetry }) {
  return (
    <div className="banner-error" role="alert">
      <AlertCircle size={15} /><span>{message}</span>
      {onRetry && <button type="button" className="btn btn-sm" onClick={onRetry}><RefreshCcw size={13} />Retry</button>}
    </div>
  );
}
