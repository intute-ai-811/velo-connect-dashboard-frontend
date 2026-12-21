import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchAllPages } from '../../api';
import { DEMO_ENABLED, demoRow, locateDemo } from '../../demo/demoVehicle';

export function useFleet(endpoint, onLogout, includeDemo = false) {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const logoutRef = useRef(onLogout);
  logoutRef.current = onLogout;

  const load = useCallback(async () => {
    try {
      const withDemo = includeDemo && DEMO_ENABLED;
      const [list] = await Promise.all([fetchAllPages(endpoint), withDemo ? locateDemo() : null]);
      setVehicles(withDemo ? [demoRow(), ...list] : list);
      setError('');
    } catch (e) {
      if (e.response?.status === 401) { logoutRef.current(); return; }
      setError('Failed to load fleet data.');
    } finally {
      setLoading(false);
    }
  }, [endpoint, includeDemo]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  return { vehicles, loading, error, refresh: load };
}
