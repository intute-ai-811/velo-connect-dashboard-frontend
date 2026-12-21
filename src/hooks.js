import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DEMO_ENABLED, isDemo, demoPacket } from './demo/demoVehicle';
import api, { apiUrl, refreshAccessToken, signalLogout } from './api';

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

/* Subscribes to a vehicle's live telemetry. Calls onData(packet) for every
   packet. The SSE stream authenticates with the HttpOnly cookie. While the
   stream is down, /live is polled every 5 s as a fallback. On a stream error
   the access cookie is refreshed before reconnecting (EventSource can't see
   the HTTP status, and an expired cookie is the usual cause); if the refresh
   is rejected the session is over. Reconnects back off 1 s → 30 s.
   Returns whether the stream is currently connected.
   Inside a VehicleStreamContext provider for the same vehicle it opens no
   stream of its own: it subscribes to the provider's (while enabled) and
   returns the provider's connected flag. */
export function useVehicleStream(vehicleId, onData, enabled = true) {
  const hub = useContext(VehicleStreamContext);
  const shared = !!hub && hub.vehicleId === vehicleId;
  const own = useOwnStream(vehicleId, onData, enabled && !shared);
  const onDataRef = useRef(onData);
  onDataRef.current = onData;
  const subscribe = shared ? hub.subscribe : null;
  useEffect(() => {
    if (!subscribe || !enabled) return;
    return subscribe(p => onDataRef.current(p));
  }, [subscribe, enabled]);
  if (shared) return enabled && hub.connected;
  return own;
}

/* Shared stream for one vehicle page: a VehicleStreamContext provider value
   { vehicleId, connected, subscribe(fn) → unsubscribe }. The page component
   owns the one real stream; useVehicleStream() below it subscribes instead of
   opening another (the backend caps concurrent streams per user). A new
   subscriber gets the latest packet at once so a tab opened later isn't blank. */
export const VehicleStreamContext = createContext(null);

export function useVehicleStreamHub(vehicleId, onData) {
  const subs = useRef(new Set());
  const latest = useRef(null); // { id, packet }
  const idRef = useRef(vehicleId);
  idRef.current = vehicleId;
  const onDataRef = useRef(onData);
  onDataRef.current = onData;
  const fanOut = useCallback(p => {
    latest.current = { id: idRef.current, packet: p };
    onDataRef.current?.(p);
    subs.current.forEach(fn => fn(p));
  }, []);
  const connected = useOwnStream(vehicleId, fanOut, true);
  const subscribe = useCallback(fn => {
    subs.current.add(fn);
    if (latest.current?.id === vehicleId) fn(latest.current.packet);
    return () => { subs.current.delete(fn); };
  }, [vehicleId]);
  return useMemo(() => ({ vehicleId, connected, subscribe }), [vehicleId, connected, subscribe]);
}

/* The real stream (or the demo adapter). */
function useOwnStream(vehicleId, onData, enabled) {
  const [connected, setConnected] = useState(false);
  const onDataRef = useRef(onData);
  onDataRef.current = onData;

  useEffect(() => {
    if (!enabled) { setConnected(false); return; }
    let dead = false;
    let es = null;
    let open = false;
    let retryTimer = null;
    let retryMs = 1_000;
    const id = encodeURIComponent(vehicleId);
    const emit = d => { if (!dead && d) onDataRef.current(d); };
    if (DEMO_ENABLED && isDemo(vehicleId)) {
      setConnected(true);
      emit(demoPacket());
      const tick = setInterval(() => emit(demoPacket()), 1_000);
      return () => { dead = true; clearInterval(tick); setConnected(false); };
    }

    const snap = () => api.get(`/api/vehicles/${id}/live`).then(r => emit(r.data)).catch(() => { /* next tick */ });
    snap();
    const poll = setInterval(() => { if (!open) snap(); }, 5_000);

    const setOpen = v => { open = v; setConnected(v); };

    const connect = () => {
      if (dead) return;
      es = new EventSource(apiUrl(`/api/vehicles/${id}/stream`), { withCredentials: true });
      es.onopen    = () => { retryMs = 1_000; setOpen(true); };
      es.onmessage = e => { try { emit(JSON.parse(e.data)); } catch { /* bad packet */ } };
      es.onerror   = () => {
        es?.close(); es = null; setOpen(false);
        if (dead) return;
        // Back off on every failure (403 / 429 / 5xx would otherwise reconnect
        // and rotate the session every second); only onopen resets retryMs.
        const scheduleRetry = () => {
          if (dead) return;
          retryTimer = setTimeout(connect, retryMs);
          retryMs = Math.min(retryMs * 2, 30_000);
        };
        refreshAccessToken()
          .then(scheduleRetry)
          .catch(e => {
            if (dead) return;
            if (e.response?.status === 401 || e.response?.status === 400) { signalLogout(); return; }
            scheduleRetry();
          });
      };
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
