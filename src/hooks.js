import { useState, useEffect, useRef } from 'react';
import api, { apiUrl } from './api';

/* Viewport width — re-renders only when the width changes. */
export function useW() {
  const [w, setW] = useState(() => window.innerWidth);
  useEffect(() => {
    const fn = () => setW(window.innerWidth);
    window.addEventListener('resize', fn, { passive: true });
    return () => window.removeEventListener('resize', fn);
  }, []);
  return w;
}

/* Live/offline flag — re-renders only when the boolean flips, not every tick.
   Live = stream connected and the newest packet is under 15 s old. */
export function useLiveStatus(connected, lastDataAt) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    function check() {
      const stale = !!lastDataAt && Date.now() - lastDataAt.getTime() > 15_000;
      setLive(connected && !!lastDataAt && !stale);
    }
    check();
    const t = setInterval(check, 2_000);
    return () => clearInterval(t);
  }, [connected, lastDataAt]);
  return live;
}

/* Subscribes to a vehicle's live telemetry: SSE stream plus a 5 s /live poll
   as fallback. Calls onData(packet) for every packet from either source.
   Returns whether the SSE stream is currently connected. */
export function useVehicleStream(vehicleId, onData, enabled = true) {
  const [connected, setConnected] = useState(false);
  const onDataRef = useRef(onData);
  onDataRef.current = onData;

  useEffect(() => {
    if (!enabled) { setConnected(false); return; }
    let dead = false;
    let es = null;
    let retryTimer = null;
    let retryMs = 2_000;
    const emit = d => { if (!dead && d) onDataRef.current(d); };

    const snap = () => api.get(`/api/vehicles/${encodeURIComponent(vehicleId)}/live`).then(r => emit(r.data)).catch(() => {});
    snap();
    const poll = setInterval(snap, 5_000);

    /* EventSource can't send the Authorization header, so trade it for a
       short-lived single-use ticket. Its built-in retry would reuse a spent
       ticket, so on error we close it and reconnect with a fresh one. */
    const connect = async () => {
      let ticket;
      try {
        ticket = (await api.post(`/api/vehicles/${encodeURIComponent(vehicleId)}/stream-ticket`)).data?.ticket;
      } catch (e) {
        if (e.response?.status === 401 || e.response?.status === 403) return; // polling surfaces the problem
      }
      if (dead) return;
      if (!ticket) { scheduleRetry(); return; }

      es = new EventSource(apiUrl(`/api/vehicles/${encodeURIComponent(vehicleId)}/stream?ticket=${encodeURIComponent(ticket)}`));
      es.onopen    = () => { retryMs = 2_000; setConnected(true); };
      es.onmessage = e => { try { emit(JSON.parse(e.data)); } catch { /* ignore */ } };
      es.onerror   = () => { setConnected(false); es?.close(); es = null; scheduleRetry(); };
    };
    const scheduleRetry = () => {
      if (dead) return;
      retryTimer = setTimeout(connect, retryMs);
      retryMs = Math.min(retryMs * 2, 30_000);
    };
    connect();

    return () => { dead = true; clearInterval(poll); clearTimeout(retryTimer); es?.close(); setConnected(false); };
  }, [vehicleId, enabled]);

  return connected;
}

/* Fleet status from last_seen: online < 15 s, idle < 5 min, else offline. */
export function statusOf(lastSeen) {
  if (!lastSeen) return 'offline';
  const age = Date.now() - new Date(lastSeen).getTime();
  if (age < 15_000)  return 'online';
  if (age < 300_000) return 'idle';
  return 'offline';
}
