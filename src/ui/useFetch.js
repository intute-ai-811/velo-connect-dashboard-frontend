// useFetch.js — GET with params, optional auto-refresh; keeps the last data on a failed refresh.
// A null url skips the request. 401s are handled by the api.js interceptor.
import { useEffect, useState } from 'react';
import api from '../api';

export default function useFetch(url, params, { refreshMs = 0 } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: !!url });
  const [nonce, setNonce] = useState(0);
  const key = url ? url + JSON.stringify(params ?? {}) : null;

  useEffect(() => {
    if (!key) { setState({ data: null, error: null, loading: false }); return undefined; }
    let dead = false;
    const run = () => api.get(url, { params })
      .then(r => { if (!dead) setState({ data: r.data, error: null, loading: false }); })
      .catch(e => { if (!dead) setState(s => ({ data: s.data, error: e.response?.data?.error || 'Could not load data.', loading: false })); });
    setState(s => ({ ...s, loading: true }));
    run();
    const t = refreshMs ? setInterval(run, refreshMs) : null;
    return () => { dead = true; if (t) clearInterval(t); };
  }, [key, nonce, refreshMs]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ...state, retry: () => setNonce(n => n + 1) };
}
