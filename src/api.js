import axios from 'axios';
import { DEMO_ENABLED, isDemoUrl, demoAdapter } from './demo/demoVehicle';

const rawBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
const baseURL = rawBaseUrl || undefined;

if (import.meta.env.PROD && !baseURL) {
  console.error('VITE_API_BASE_URL is not set. API requests will use the frontend origin.');
}

/* Auth lives in HttpOnly cookies set by the API; withCredentials sends them. */
const api = axios.create({ baseURL, withCredentials: true });

export function apiUrl(path) {
  if (!baseURL) return path;
  return new URL(path, baseURL).toString();
}

/* Tell the app the session is over (App listens and goes to login). */
export function signalLogout() {
  window.dispatchEvent(new CustomEvent('auth:logout'));
}

/* The server rotates the refresh token on every refresh and treats reuse of an
   already-rotated token as theft (revoking ALL the user's sessions). Two tabs
   refreshing at once would send the stale cookie from the second tab, so
   refreshes are serialised across tabs (Web Locks) and skipped if another tab
   refreshed in the last 10 s — the browser already holds the new cookies. */
export const AUTH_REFRESHED_AT = 'authRefreshedAt';
const REFRESH_SKIP_MS = 10_000;

async function refreshOnce() {
  let last = 0;
  try { last = Number(localStorage.getItem(AUTH_REFRESHED_AT)) || 0; } catch { /* storage unavailable */ }
  const age = Date.now() - last;
  if (last && age >= 0 && age < REFRESH_SKIP_MS) return; // ignore future (clock-skewed) stamps
  // Timeout so a stalled request can't hold the cross-tab lock forever. A
  // timeout has no response status, so callers treat it as transient (retry).
  await api.post('/api/auth/token/refresh', undefined, { _noRefresh: true, timeout: 15_000 });
  try { localStorage.setItem(AUTH_REFRESHED_AT, String(Date.now())); } catch { /* storage unavailable */ }
}

/* One refresh at a time in this tab: many requests / streams can hit 401 together. */
let inflightRefresh = null;
export function refreshAccessToken() {
  if (!inflightRefresh) {
    const run = navigator.locks?.request
      ? navigator.locks.request('velo-auth-refresh', refreshOnce)
      : refreshOnce();
    inflightRefresh = run.finally(() => { inflightRefresh = null; });
  }
  return inflightRefresh;
}

/* Resolves once any in-flight refresh in this tab settles (errors swallowed). */
function waitForRefresh() {
  return (inflightRefresh ?? Promise.resolve()).catch(() => { /* outcome irrelevant */ });
}

/* Logout takes the refresh lock so a refresh in ANY tab can't land its
   Set-Cookie after the logout has cleared the cookies. The same-tab wait comes
   first and runs outside the lock, so logout never waits on itself. */
export function logoutSession() {
  const post = () => api.post('/api/auth/logout', undefined, { _noRefresh: true, timeout: 15_000 });
  return waitForRefresh()
    .then(() => (navigator.locks?.request ? navigator.locks.request('velo-auth-refresh', post) : post()))
    .finally(() => {
      try { localStorage.removeItem(AUTH_REFRESHED_AT); } catch { /* storage unavailable */ }
    });
}

api.interceptors.request.use(config => {
  if (DEMO_ENABLED && isDemoUrl(config.url)) config.adapter = demoAdapter;
  return config;
});

const NO_REFRESH = ['/api/auth/login', '/api/auth/token/refresh', '/api/auth/logout'];

api.interceptors.response.use(
  r => r,
  async error => {
    const cfg = error.config;
    const is401 = error.response?.status === 401;
    if (!cfg || !is401 || cfg._retry || cfg._noRefresh || NO_REFRESH.some(p => cfg.url?.includes(p))) {
      return Promise.reject(error);
    }
    cfg._retry = true;
    try {
      await refreshAccessToken();
    } catch (e) {
      if (e.response?.status === 401 || e.response?.status === 400) signalLogout();
      return Promise.reject(error);
    }
    return api(cfg);
  }
);

/* Load every page of a { data, total } list endpoint (server max 500/page). */
export async function fetchAllPages(url, pageSize = 500) {
  const all = [];
  for (let offset = 0, page = 0; page < 100; page++, offset += pageSize) {
    const r = await api.get(url, { params: { limit: pageSize, offset } });
    const rows = Array.isArray(r.data?.data) ? r.data.data : Array.isArray(r.data) ? r.data : [];
    all.push(...rows);
    const total = Number(r.data?.total ?? rows.length);
    if (rows.length < pageSize || all.length >= total) break;
  }
  return all;
}

/* <input type="datetime-local"> gives local time without a zone; send UTC ISO. */
export function toApiTime(value) {
  if (!value) return undefined;
  const d = new Date(value);
  return isNaN(d) ? undefined : d.toISOString();
}

export default api;
