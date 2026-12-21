import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchAllPages } from '../../api';

export function useFleet(endpoint, onLogout) {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const logoutRef = useRef(onLogout);
  logoutRef.current = onLogout;

  const load = useCallback(async () => {
    try {
      const list = await fetchAllPages(endpoint);
      setVehicles(list);
      setError('');
    } catch (e) {
      if (e.response?.status === 401) { logoutRef.current(); return; }
      setError('Failed to load fleet data.');
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  return { vehicles, loading, error, refresh: load };
}
