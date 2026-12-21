# Aurora Glass Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the whole Velo Connect web app as "Aurora Glass" and add three features:
- a fleet map;
- a "Needs attention" panel;
- a vehicle Overview tab with a live 3D e-rickshaw.

**Spec:** `docs/superpowers/specs/2026-12-21-aurora-redesign-design.md`

**Architecture:**
- **Styling:** global CSS variables (`src/theme/tokens.css`) plus utility classes (`src/theme/ui.css`), consumed by small presentational components in `src/ui/`.
- **Pure logic is unit-tested with Vitest:** attention rules, today summary, status levels, sample buffer, map points and the 3D geometry.
- **Screens:**
  - the two dashboards collapse into one `FleetDashboard`;
  - `VehicleDetails` gets a hero and an Overview tab;
  - existing detail tabs and master screens are re-coloured by a one-off script.
- **3D:** plain `three`, lazy-loaded so it never enters the main bundle.

**Tech stack:**
- Frontend: React 18, Vite 5, react-router 6, react-leaflet 4, Recharts, lucide-react, three, and Vitest 2 (new).
- Backend: Express, pg, Jest.

**Repos:**
- Frontend: `c:\Users\Rahul\OneDrive\Desktop\Projects\3w\Frontend` (called FE).
- Backend: `..\Backend` (called BE).
- Work on branch `redesign-aurora` in both repos. Never push.

**Live packet shape** (from `/live` and the SSE stream, built by `Backend/utils/formatLiveData.js`):

```js
{ recorded_at, is_live, status, age_seconds,
  battery: { soc, current, max_cell_voltage, min_cell_voltage, max_cell_temp, min_cell_temp, available_energy, drive_current_limit, regen_current_limit },
  motor:   { controller_temp, motor_temp, rpm, rms_current, capacitor_voltage },
  general: { faults, throttle, brake, speed, odometer },   // odometer in km
  location:{ latitude, longitude } }
```

**Fleet list row** (from `/api/vehicles/admin-summary` and `/api/vehicles/my`, fetched with `fetchAllPages`): `vehicle_no, make, model, company_name (admin only), last_seen, soc, speed, faults, is_live, status, age_seconds`. Task 1 adds `latitude` and `longitude`.

---

## Task 1 (BE): latitude/longitude in the fleet lists

**Files:** modify `routes/vehicle.js` (the `/admin-summary` and `/my` handlers); test in `tests/vehicleRoutes.test.js`.

- [ ] **Step 1: create the branch**

  `cd ../Backend && git checkout -b redesign-aurora`

- [ ] **Step 2: add the failing tests** at the end of `tests/vehicleRoutes.test.js`:

```js
describe('fleet lists include last known location', () => {
  const row = { vehicle_no: 'KA01', make: 'M', model: 'T', company_name: 'C', last_seen: null,
    soc: '80', speed: '0', faults: null, latitude: '12.97', longitude: '77.59', total_count: '1' };

  beforeEach(() => {
    pool.query.mockImplementation(async (sql) => {
      if (sql.includes('FROM customer_master WHERE user_id')) return { rows: [{ customer_id: 7 }] };
      if (sql.includes('FROM vehicle_master vm')) return { rows: [row] };
      return { rows: [] };
    });
  });

  const listSql = () => pool.query.mock.calls.map(c => c[0]).find(s => s.includes('FROM vehicle_master vm'));

  it('admin-summary returns latitude and longitude from the latest located row', async () => {
    const res = await request(app).get('/api/vehicles/admin-summary').set('Cookie', `${AC()}=${admin}`);
    expect(res.status).toBe(200);
    expect(res.body.data[0]).toMatchObject({ latitude: '12.97', longitude: '77.59' });
    expect(listSql()).toMatch(/latitude IS NOT NULL AND longitude IS NOT NULL/);
  });

  it('/my returns latitude and longitude from the latest located row', async () => {
    const res = await request(app).get('/api/vehicles/my').set('Cookie', `${AC()}=${customer}`);
    expect(res.status).toBe(200);
    expect(res.body.data[0]).toMatchObject({ latitude: '12.97', longitude: '77.59' });
    expect(listSql()).toMatch(/latitude IS NOT NULL AND longitude IS NOT NULL/);
  });
});
```

- [ ] **Step 3: check that the tests fail**

  Run `npx jest tests/vehicleRoutes.test.js --runInBand`. The two new tests should fail on the SQL match.

- [ ] **Step 4: change the SQL in both handlers**
  - In the `/admin-summary` SELECT list, after `lv.soc, lv.speed, lv.faults,`, add `loc.latitude, loc.longitude,`.
  - In the `/my` SELECT list, change `lv.recorded_at as last_seen, lv.soc, lv.speed, lv.faults,` to `lv.recorded_at as last_seen, lv.soc, lv.speed, lv.faults, loc.latitude, loc.longitude,`.
  - In both queries, directly after the `) lv ON true` line, add:

```sql
       LEFT JOIN LATERAL (
         SELECT latitude, longitude
         FROM live_values
         WHERE vehicle_no = vm.vehicle_no AND latitude IS NOT NULL AND longitude IS NOT NULL
         ORDER BY recorded_at DESC, id DESC LIMIT 1
       ) loc ON true
```

- [ ] **Step 5: run the full suite**

  Run `npx jest --runInBand`. Everything should pass (previously 70 tests, now 72).

- [ ] **Step 6: commit**

  `git commit -am "Fleet lists return last known latitude/longitude"`

---

## Task 2 (FE): branch, dependencies, Vitest

- [ ] **Step 1: create the branch**

  `git checkout -b redesign-aurora`

- [ ] **Step 2: install the dependencies**

  `npm i three@^0.188.0 && npm i -D vitest@^2.1.9`

  If you get ERESOLVE, add `--legacy-peer-deps`.

- [ ] **Step 3: add the test script.** In `package.json` `"scripts"`, add `"test": "vitest run"`.

- [ ] **Step 4: configure Vitest.** In `vite.config.js`, add `test: { environment: 'node', include: ['src/**/*.test.js'] }` to the object passed to `defineConfig`. Keep all existing keys.

- [ ] **Step 5: add a smoke test** in `src/smoke.test.js`:

```js
import { it, expect } from 'vitest';
it('vitest runs', () => { expect(1 + 1).toBe(2); });
```

- [ ] **Step 6: check, clean up and commit**
  - Run `npm test`. It should report 1 passed.
  - Delete `src/smoke.test.js`.
  - Commit: `git add -A && git commit -m "Add three and vitest"`.

---

## Task 3 (FE): status and format helpers

**Files:**
- Create: `src/ui/status.js`, `src/ui/format.js`
- Test: `src/ui/status.test.js`, `src/ui/format.test.js`

- [ ] **Step 1: write the tests**

`src/ui/status.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { socLevel, tempLevel, cellSpread, faultList, STATUS_COLOR, COLORS } from './status';

describe('status', () => {
  it('socLevel', () => {
    expect(socLevel(null)).toBe(null);
    expect(socLevel('')).toBe(null);
    expect(socLevel(51)).toBe('ok');
    expect(socLevel(50)).toBe('warn');
    expect(socLevel(20)).toBe('warn');
    expect(socLevel(19.9)).toBe('bad');
    expect(socLevel('80')).toBe('ok');
  });
  it('tempLevel', () => {
    expect(tempLevel(undefined)).toBe(null);
    expect(tempLevel(69)).toBe('ok');
    expect(tempLevel(70)).toBe('warn');
    expect(tempLevel(90)).toBe('warn');
    expect(tempLevel(91)).toBe('bad');
  });
  it('cellSpread', () => {
    expect(cellSpread(null, 3.3)).toBe(null);
    expect(cellSpread(3.330, 3.312)).toEqual({ mv: 18, level: 'ok' });
    expect(cellSpread(3.40, 3.33)).toEqual({ mv: 70, level: 'warn' });
  });
  it('faultList', () => {
    expect(faultList(null)).toEqual([]);
    expect(faultList('')).toEqual([]);
    expect(faultList('OVT')).toEqual(['OVT']);
    expect(faultList(['A', '', 'B'])).toEqual(['A', 'B']);
    expect(faultList({ active: ['X'] })).toEqual(['X']);
    expect(faultList({ active: [] })).toEqual([]);
    expect(faultList({})).toEqual([]);
    expect(faultList({ code: 1 })).toEqual(['{"code":1}']);
  });
  it('status colours', () => {
    expect(STATUS_COLOR.online).toBe(COLORS.ok);
    expect(STATUS_COLOR.offline).toBe(COLORS.off);
  });
});
```

`src/ui/format.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { fmt, fmtAgo, fmtMinutes, startOfTodayIso } from './format';

describe('format', () => {
  it('fmt', () => {
    expect(fmt(null)).toBe('—');
    expect(fmt('abc')).toBe('—');
    expect(fmt(12480)).toBe('12,480');
    expect(fmt(3.14159, 1)).toBe('3.1');
  });
  it('fmtAgo', () => {
    const now = Date.parse('2026-12-21T12:00:00Z');
    expect(fmtAgo(null, now)).toBe('never');
    expect(fmtAgo('2026-12-21T11:59:58Z', now)).toBe('2 s ago');
    expect(fmtAgo('2026-12-21T11:55:00Z', now)).toBe('5 min ago');
    expect(fmtAgo('2026-12-21T09:00:00Z', now)).toBe('3 h ago');
    expect(fmtAgo('2026-12-18T12:00:00Z', now)).toBe('3 d ago');
  });
  it('fmtMinutes', () => {
    expect(fmtMinutes(null)).toBe('—');
    expect(fmtMinutes(45)).toBe('45 m');
    expect(fmtMinutes(192)).toBe('3 h 12 m');
  });
  it('startOfTodayIso is local midnight', () => {
    const d = new Date(startOfTodayIso(new Date(2026, 11, 21, 15, 30)));
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 21, 0, 0]);
  });
});
```

- [ ] **Step 2: check that the tests fail.** Run `npm test`; it should fail because the modules don't exist yet.

- [ ] **Step 3: implement the helpers**

`src/ui/status.js`:

```js
/* Thresholds and colours, shared by every screen and the 3D model. */
export const COLORS = { accent: '#22d3ee', ok: '#4ade80', warn: '#fbbf24', bad: '#fb7185', off: '#64748b', muted: '#8d9bbd' };
export const STATUS_COLOR = { online: COLORS.ok, idle: COLORS.warn, offline: COLORS.off, fault: COLORS.bad };

export const toNum = v => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

export function socLevel(soc) {
  const s = toNum(soc);
  if (s === null) return null;
  return s > 50 ? 'ok' : s >= 20 ? 'warn' : 'bad';
}

export function tempLevel(temp) {
  const t = toNum(temp);
  if (t === null) return null;
  return t < 70 ? 'ok' : t <= 90 ? 'warn' : 'bad';
}

/* Cell voltage spread in mV; above 50 mV is "high" (same rule as LiveView). */
export function cellSpread(max, min) {
  const a = toNum(max), b = toNum(min);
  if (a === null || b === null) return null;
  const mv = Math.round((a - b) * 1000);
  return { mv, level: mv > 50 ? 'warn' : 'ok' };
}

/* Faults arrive as a string, an array, { active: [...] } or another object. */
export function faultList(f) {
  if (!f) return [];
  if (typeof f === 'string') return f.trim() ? [f] : [];
  if (Array.isArray(f)) return f.filter(Boolean).map(String);
  if (Array.isArray(f.active)) return f.active.filter(Boolean).map(String);
  return Object.keys(f).length ? [JSON.stringify(f)] : [];
}
```

`src/ui/format.js`:

```js
import { toNum } from './status';

export function fmt(v, digits = 0) {
  const n = toNum(v);
  return n === null ? '—' : n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtAgo(date, now = Date.now()) {
  if (!date) return 'never';
  const s = Math.max(0, Math.round((now - new Date(date).getTime()) / 1000));
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export function fmtMinutes(min) {
  const n = toNum(min);
  if (n === null) return '—';
  const h = Math.floor(n / 60), m = Math.round(n % 60);
  return h ? `${h} h ${m} m` : `${m} m`;
}

export function startOfTodayIso(now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}
```

- [ ] **Step 4: run the tests.** `npm test` should pass.
- [ ] **Step 5: commit.** `git add src/ui && git commit -m "Add status and format helpers"`

---

## Task 4 (FE): theme tokens, UI stylesheet, font

**Files:**
- Create: `src/theme/tokens.css`, `src/theme/ui.css`
- Modify: `index.html`, `src/main.jsx`, `src/index.css`

- [ ] **Step 1: update `index.html`.** Replace the `<head>` contents with:

```html
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#070b18" />
    <title>Velo Connect</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
```

  Also remove `class="dark"` from `<html>`.

- [ ] **Step 2: create `src/theme/tokens.css`**

```css
:root {
  --bg: #070b18;
  --surface: rgba(255,255,255,.045);
  --surface-2: rgba(255,255,255,.03);
  --surface-hover: rgba(255,255,255,.07);
  --line: rgba(255,255,255,.08);
  --line-strong: rgba(255,255,255,.14);
  --text: #eef4ff;
  --muted: #8d9bbd;
  --accent: #22d3ee;
  --accent-2: #4ade80;
  --accent-ink: #04121a;
  --ok: #4ade80; --warn: #fbbf24; --bad: #fb7185; --off: #64748b;
  --radius: 16px; --radius-sm: 10px;
  --blur: blur(14px);
  --shadow-inset: inset 0 1px 0 rgba(255,255,255,.06);
  --font: 'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
  --sidebar-w: 220px;
  color-scheme: dark;
}
*, *::before, *::after { box-sizing: border-box; }
html, body, #root { min-height: 100%; }
body {
  margin: 0; font-family: var(--font); color: var(--text); -webkit-font-smoothing: antialiased;
  background:
    radial-gradient(900px 500px at 85% -10%, rgba(34,211,238,.16), transparent 60%),
    radial-gradient(700px 500px at 5% 110%, rgba(74,222,128,.10), transparent 60%),
    var(--bg);
  background-attachment: fixed;
}
button, input, select, textarea { font-family: inherit; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
}
.leaflet-container { background: #0a1122; font-family: var(--font); }
```

- [ ] **Step 3: create `src/theme/ui.css`**

```css
/* surfaces */
.glass{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);backdrop-filter:var(--blur);-webkit-backdrop-filter:var(--blur);box-shadow:var(--shadow-inset);min-width:0}
.card-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px 12px;padding:14px 18px;border-bottom:1px solid var(--line)}
.card-head h3{margin:0;font-size:14px;font-weight:700;display:flex;align-items:baseline;gap:8px}
.card-head h3 small{font-size:12px;font-weight:500;color:var(--muted)}
.card-body{padding:16px 18px}
.card-flush{padding:0}
/* page */
.page{max-width:1320px;margin:0 auto;padding:26px 32px 32px;width:100%}
.page-head{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:22px}
.eyebrow{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--muted);font-weight:600;margin:0 0 6px}
.page-title{margin:0;font-size:28px;font-weight:800;letter-spacing:-.02em;display:flex;align-items:center;gap:12px}
.live-dot{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:var(--ok)}
.live-dot::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor;box-shadow:0 0 0 4px color-mix(in srgb,currentColor 22%,transparent)}
.live-dot.off{color:var(--off)}
.toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.sub{font-size:12px;color:var(--muted)}
.vid{font-weight:700;font-variant-numeric:tabular-nums}
/* buttons and inputs */
.btn{display:inline-flex;align-items:center;gap:7px;padding:9px 14px;border-radius:var(--radius-sm);border:1px solid var(--line);background:var(--surface);color:var(--text);font:600 13px var(--font);cursor:pointer;transition:background .15s,border-color .15s;text-decoration:none}
.btn:hover:not(:disabled){background:var(--surface-hover);border-color:var(--line-strong)}
.btn:disabled{opacity:.45;cursor:default}
.btn-primary{background:linear-gradient(135deg,#0891b2,var(--accent));border-color:transparent;color:var(--accent-ink)}
.btn-primary:hover:not(:disabled){background:linear-gradient(135deg,#0e7490,#67e8f9)}
.btn-sm{padding:6px 10px;font-size:12px}
.icon-btn{display:inline-grid;place-items:center;width:36px;height:36px;border-radius:var(--radius-sm);border:1px solid var(--line);background:var(--surface);color:var(--text);cursor:pointer}
.input{width:100%;padding:10px 14px;border-radius:var(--radius-sm);border:1px solid var(--line);background:var(--surface-2);color:var(--text);font:14px var(--font);outline:none}
.input:focus{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 20%,transparent)}
.search{position:relative;display:block}
.search svg{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--muted);pointer-events:none}
.search .input{padding-left:36px;width:260px}
/* chips and tabs */
.chips{display:flex;gap:6px;flex-wrap:wrap}
.chip{padding:5px 11px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--muted);font:600 12px var(--font);cursor:pointer}
.chip.active{border-color:var(--accent);color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent)}
.tabs{display:flex;gap:4px;padding:5px;overflow-x:auto;scrollbar-width:none;width:max-content;max-width:100%}
.tabs::-webkit-scrollbar{display:none}
.tab{display:inline-flex;align-items:center;gap:7px;padding:8px 16px;border-radius:11px;border:0;background:transparent;color:var(--muted);font:600 13px var(--font);cursor:pointer;white-space:nowrap}
.tab:hover{color:var(--text)}
.tab.active{background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent)}
/* stat tile */
.stat-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:18px}
.stat{padding:16px 18px}
.stat-label{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--muted);font-weight:600}
.stat-value{font-size:32px;font-weight:800;letter-spacing:-.02em;margin:8px 0 10px;font-variant-numeric:tabular-nums}
.stat-track{height:4px;border-radius:4px;background:var(--line);overflow:hidden}
.stat-track>i{display:block;height:100%;border-radius:4px;transition:width .6s cubic-bezier(.16,1,.3,1)}
.stat-sub{font-size:12px;color:var(--muted);margin-top:8px}
.pill{font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;font-variant-numeric:tabular-nums}
/* badge, soc bar */
.badge{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;color:var(--c);background:color-mix(in srgb,var(--c) 14%,transparent);white-space:nowrap}
.badge::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.socbar{display:flex;align-items:center;gap:8px}
.socbar-track{width:70px;height:6px;border-radius:6px;background:var(--line);overflow:hidden}
.socbar-track>i{display:block;height:100%;border-radius:6px}
.socbar em{font-style:normal;font-size:12px;font-weight:700;width:36px;font-variant-numeric:tabular-nums}
/* table */
.table-wrap{overflow-x:auto}
.table{width:100%;border-collapse:collapse;font-size:13px}
.table th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);font-weight:700;padding:11px 18px;background:var(--surface-2);border-bottom:1px solid var(--line);white-space:nowrap}
.table td{padding:12px 18px;border-bottom:1px solid var(--line);vertical-align:middle}
.table tbody tr:last-child td{border-bottom:0}
.table tbody tr.clickable{cursor:pointer}
.table tbody tr.clickable:hover,.table tbody tr.clickable:focus-visible{background:var(--surface-2);outline:none}
.pager{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 18px;border-top:1px solid var(--line);font-size:12px;color:var(--muted)}
/* feedback */
.empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:40px 20px;text-align:center;color:var(--muted);font-size:13px}
.empty strong{color:var(--text);font-size:14px}
.banner-error{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:var(--radius-sm);background:color-mix(in srgb,var(--bad) 10%,transparent);border:1px solid color-mix(in srgb,var(--bad) 30%,transparent);color:var(--bad);font-size:13px}
.banner-error .btn{margin-left:auto}
.spinner{width:28px;height:28px;border-radius:50%;border:2px solid var(--line);border-top-color:var(--accent);animation:spin .8s linear infinite}
.center{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:48px 20px;color:var(--muted);font-size:13px}
/* shell */
.shell{display:flex;min-height:100vh}
.shell-side{position:sticky;top:0;height:100vh;width:var(--sidebar-w);flex-shrink:0;display:flex;flex-direction:column;gap:4px;padding:22px 14px;background:rgba(255,255,255,.025);border-right:1px solid var(--line);backdrop-filter:var(--blur);-webkit-backdrop-filter:var(--blur);z-index:40}
.shell-brand{display:flex;align-items:center;justify-content:space-between;margin:0 6px 24px}
.wordmark{font-size:21px;font-weight:800;letter-spacing:-.02em;background:linear-gradient(90deg,var(--accent),var(--accent-2));-webkit-background-clip:text;background-clip:text;color:transparent;text-decoration:none}
.nav-link{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:10px;color:var(--muted);font-size:14px;font-weight:600;text-decoration:none}
.nav-link:hover{color:var(--text);background:var(--surface-2)}
.nav-link.active{color:var(--text);background:color-mix(in srgb,var(--accent) 13%,transparent)}
.nav-link.active svg{color:var(--accent)}
.shell-user{margin-top:auto;padding-top:14px;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:10px}
.shell-user strong{display:block;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.shell-user span{font-size:12px;color:var(--muted)}
.shell-main{flex:1;min-width:0;display:flex;flex-direction:column}
.shell-main>.page{flex:1}
.shell-top,.shell-close,.shell-scrim{display:none}
@media (max-width:899px){
  .shell{flex-direction:column}
  .shell-top{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:30;background:rgba(7,11,24,.85);backdrop-filter:var(--blur);-webkit-backdrop-filter:var(--blur)}
  .shell-side{position:fixed;left:0;top:0;transform:translateX(-100%);transition:transform .25s ease;background:#0b1122}
  .shell-side.open{transform:none}
  .shell-close{display:inline-grid}
  .shell-scrim{display:block;position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:35}
  .page{padding:18px 16px 24px}
  .stat-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .search,.search .input{width:100%}
}
/* footer */
.app-footer{display:flex;align-items:center;justify-content:center;gap:10px;padding:14px 24px;font-size:12px;color:var(--muted)}
.app-footer a{display:inline-flex;align-items:center;gap:6px;color:var(--muted);text-decoration:none;font-weight:600}
.app-footer a:hover{color:var(--text)}
.app-footer img{height:24px;width:auto}
/* fleet */
.fleet-grid{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:18px;align-items:start}
.fleet-side{display:flex;flex-direction:column;gap:18px;min-width:0}
@media (max-width:1099px){.fleet-grid{grid-template-columns:minmax(0,1fr)}}
.fleet-map{height:240px;border-radius:0 0 var(--radius) var(--radius)}
.att-item{display:flex;gap:10px;width:100%;padding:11px 18px;border:0;border-bottom:1px solid var(--line);background:none;color:inherit;font:13px var(--font);text-align:left;cursor:pointer}
.att-item:hover{background:var(--surface-2)}
.att-dot{width:8px;height:8px;border-radius:50%;margin-top:6px;flex-shrink:0}
.att-when{margin-left:auto;font-size:11px;color:var(--muted);white-space:nowrap}
.att-foot{padding:10px 18px}
/* vehicle */
.hero{display:grid;grid-template-columns:300px minmax(0,1fr) 260px;min-height:380px;overflow:hidden;margin-bottom:16px}
.hero-col{padding:22px;display:flex;flex-direction:column;gap:12px;min-width:0}
.hero h1{margin:0;font-size:26px;font-weight:800;letter-spacing:-.02em;word-break:break-all}
.hero-3d{position:relative;min-height:340px}
.hero-stats{display:flex;flex-direction:column;gap:10px}
.hero-compact{grid-template-columns:1fr;min-height:0}
.hero-compact .hero-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
.tag{display:inline-flex;align-items:center;font-size:12px;padding:3px 9px;border-radius:999px;background:rgba(255,255,255,.06);color:var(--muted);margin:0 6px 6px 0}
.mini-stat{padding:11px 14px;border-radius:12px;background:var(--surface-2);border:1px solid var(--line)}
.mini-stat span{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}
.mini-stat b{display:block;font-size:21px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums}
.legend{font-size:12px;color:var(--muted);line-height:2}
.legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:7px}
.overview{display:grid;grid-template-columns:1.05fr 1fr 1fr;gap:16px}
.span-2{grid-column:span 2}
@media (max-width:1099px){.overview{grid-template-columns:1fr 1fr}.hero{grid-template-columns:260px minmax(0,1fr)}.hero-right{display:none}}
@media (max-width:899px){.overview{grid-template-columns:1fr}.span-2{grid-column:auto}}
.kv{display:flex;justify-content:space-between;gap:12px;font-size:13px;padding:8px 0;border-bottom:1px solid var(--line)}
.kv:last-child{border-bottom:0}
.kv span{color:var(--muted)}
.kv b{font-variant-numeric:tabular-nums}
.gauges{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.gauge{padding:12px 14px;border-radius:12px;background:var(--surface-2);border:1px solid var(--line)}
.gauge span{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.07em}
.gauge b{display:block;font-size:22px;font-weight:800;margin:4px 0 6px;font-variant-numeric:tabular-nums}
.gauge b small{font-size:12px;color:var(--muted);font-weight:600;margin-left:3px}
.timeline{position:relative;height:40px;margin-top:10px}
.timeline .axis{position:absolute;left:0;right:0;top:12px;height:1px;background:var(--line)}
.timeline .ev{position:absolute;top:8px;height:8px;border-radius:4px;min-width:4px}
.timeline .tick{position:absolute;bottom:0;font-size:10px;color:var(--muted)}
.mini-map{height:230px;border-radius:12px;overflow:hidden}
.v3d{position:absolute;inset:0;cursor:grab}
.v3d canvas{display:block;width:100%!important;height:100%!important}
.v3d-tip{position:absolute;pointer-events:none;background:rgba(13,21,40,.94);border:1px solid color-mix(in srgb,var(--accent) 40%,transparent);padding:7px 10px;border-radius:8px;font-size:12px;white-space:nowrap;z-index:2}
.v3d-hint{position:absolute;bottom:12px;left:50%;transform:translateX(-50%);font-size:11px;color:var(--muted);pointer-events:none}
/* login */
.login{min-height:calc(100vh - 56px);display:grid;grid-template-columns:minmax(0,1.2fr) minmax(340px,440px);align-items:center;gap:32px;padding:32px clamp(16px,5vw,72px)}
.login-show{display:flex;flex-direction:column;gap:10px}
.login-stage{position:relative;height:440px}
.login-tag{font-size:15px;color:var(--muted);max-width:440px;margin:0}
.login-card{padding:32px}
.login-card h2{margin:0 0 6px;font-size:24px;font-weight:800}
.field{display:flex;flex-direction:column;gap:6px;margin-bottom:14px}
.field label{font-size:12px;font-weight:600;color:var(--muted)}
.pw{position:relative}
.pw .input{padding-right:42px}
.pw button{position:absolute;right:6px;top:50%;transform:translateY(-50%);border:0;background:none;color:var(--muted);cursor:pointer;padding:6px;display:grid}
@media (max-width:899px){.login{grid-template-columns:1fr}.login-show{display:none}}
```

- [ ] **Step 4: import the stylesheets.** In `src/main.jsx`, after `import './index.css';`, add:

```js
import './theme/tokens.css';
import './theme/ui.css';
```

- [ ] **Step 5: update `src/index.css`.** Keep Tailwind for now because `Header.jsx` still uses it; it's removed in Task 16. Replace the `body { @apply …; font-family … }` block and the `.leaflet-container` block with nothing. The file then contains only the leaflet `@import` and the three `@tailwind` lines.

- [ ] **Step 6: build and commit**
  - Run `npm run build`; it should pass.
  - Commit: `git add -A && git commit -m "Add Aurora Glass tokens, UI stylesheet and font"`.

---

## Task 5 (FE): UI components

**Files:** create in `src/ui/` the files `GlassCard.jsx`, `StatTile.jsx`, `StatusBadge.jsx`, `SocBar.jsx`, `Sparkline.jsx`, `Tabs.jsx`, `ErrorBanner.jsx`, `useFetch.js`.

These are presentational and covered by the build, lint and manual check, so no unit tests.

```jsx
// GlassCard.jsx
export default function GlassCard({ title, subtitle, action, children, className = '', bodyClassName = 'card-body' }) {
  return (
    <section className={`glass ${className}`}>
      {(title || action) && (
        <header className="card-head">
          <h3>{title}{subtitle != null && <small>{subtitle}</small>}</h3>
          {action}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
```

```jsx
// StatTile.jsx
export default function StatTile({ icon: Icon, label, value, total, color, sublabel }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div className="glass stat">
      <div className="stat-label">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>{Icon && <Icon size={14} color={color} />}{label}</span>
        <span className="pill" style={{ color, background: `color-mix(in srgb, ${color} 15%, transparent)` }}>{pct}%</span>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-track"><i style={{ width: `${pct}%`, background: color }} /></div>
      {sublabel && <div className="stat-sub">{sublabel}</div>}
    </div>
  );
}
```

```jsx
// StatusBadge.jsx
import { STATUS_COLOR } from './status';
const LABEL = { online: 'Online', idle: 'Idle', offline: 'Offline', fault: 'Fault' };
export default function StatusBadge({ status }) {
  const s = LABEL[status] ? status : 'offline';
  return <span className="badge" style={{ '--c': STATUS_COLOR[s] }}>{LABEL[s]}</span>;
}
```

```jsx
// SocBar.jsx
import { COLORS, socLevel, toNum } from './status';
export default function SocBar({ soc }) {
  const v = toNum(soc);
  if (v === null) return <span className="sub">—</span>;
  const pct = Math.min(Math.max(v, 0), 100);
  const color = COLORS[socLevel(pct)];
  return (
    <div className="socbar">
      <div className="socbar-track"><i style={{ width: `${pct}%`, background: color }} /></div>
      <em style={{ color }}>{Math.round(pct)}%</em>
    </div>
  );
}
```

```jsx
// Sparkline.jsx
export default function Sparkline({ values, color = 'var(--accent)', height = 26 }) {
  const nums = values.filter(v => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
  if (nums.length < 2) return <svg width="100%" height={height} aria-hidden="true" />;
  const min = Math.min(...nums), max = Math.max(...nums), span = max - min || 1;
  const pts = nums.map((v, i) => `${(i / (nums.length - 1)) * 100},${height - 2 - ((v - min) / span) * (height - 4)}`).join(' ');
  return (
    <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" width="100%" height={height} aria-hidden="true">
      <polyline fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" points={pts} />
    </svg>
  );
}
```

```jsx
// Tabs.jsx
export default function Tabs({ tabs, value, onChange, className = '' }) {
  return (
    <div className={`tabs ${className}`} role="tablist">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button key={id} type="button" role="tab" aria-selected={value === id}
          className={`tab ${value === id ? 'active' : ''}`} onClick={() => onChange(id)}>
          {Icon && <Icon size={15} />}{label}
        </button>
      ))}
    </div>
  );
}
```

```jsx
// ErrorBanner.jsx
import { AlertCircle, RefreshCcw } from 'lucide-react';
export default function ErrorBanner({ message, onRetry }) {
  return (
    <div className="banner-error" role="alert">
      <AlertCircle size={15} /><span>{message}</span>
      {onRetry && <button type="button" className="btn btn-sm" onClick={onRetry}><RefreshCcw size={13} />Retry</button>}
    </div>
  );
}
```

```js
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
```

- [ ] **Step 1: create the 8 files** with the code above.
- [ ] **Step 2: lint.** `npm run lint` should report 0 errors.
- [ ] **Step 3: commit.** `git add src/ui && git commit -m "Add Aurora UI components and useFetch"`

---

## Task 6 (FE): AppShell and Footer

**Files:** create `src/ui/AppShell.jsx`; replace `src/components/Footer.jsx`.

```jsx
// src/ui/AppShell.jsx
import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, Truck, LogOut, Menu, X } from 'lucide-react';
import Footer from '../components/Footer';

const ADMIN_LINKS = [
  { label: 'Fleet Overview', icon: LayoutDashboard, to: '/admin' },
  { label: 'Customers',      icon: Users,           to: '/masters/customers' },
  { label: 'Vehicles',       icon: Truck,           to: '/masters/vehicles' },
];
const CUSTOMER_LINKS = [{ label: 'My Vehicles', icon: LayoutDashboard, to: '/dashboard' }];

export default function AppShell({ user, onLogout, children }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]);
  const links = user?.role === 'admin' ? ADMIN_LINKS : CUSTOMER_LINKS;

  return (
    <div className="shell">
      <header className="shell-top">
        <button type="button" className="icon-btn" aria-label="Open menu" onClick={() => setOpen(true)}><Menu size={18} /></button>
        <span className="wordmark">VeloConnect</span>
      </header>
      {open && <div className="shell-scrim" onClick={() => setOpen(false)} />}
      <aside className={`shell-side ${open ? 'open' : ''}`}>
        <div className="shell-brand">
          <span className="wordmark">VeloConnect</span>
          <button type="button" className="icon-btn shell-close" aria-label="Close menu" onClick={() => setOpen(false)}><X size={18} /></button>
        </div>
        <nav>
          {links.map(({ label, icon: Icon, to }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={16} />{label}
            </NavLink>
          ))}
        </nav>
        <div className="shell-user">
          <div>
            <strong>{user?.full_name || user?.email}</strong>
            <span>{user?.role === 'admin' ? 'Administrator' : 'Customer'}</span>
          </div>
          <button type="button" className="btn" onClick={onLogout}><LogOut size={14} />Log out</button>
        </div>
      </aside>
      <main className="shell-main">
        {children}
        <Footer />
      </main>
    </div>
  );
}
```

```jsx
// src/components/Footer.jsx
import intuteLogo from '../assets/Intute.png';

export default function Footer() {
  return (
    <footer className="app-footer">
      <span>Secured by</span>
      <a href="https://www.intute.in/" target="_blank" rel="noopener noreferrer">
        <img src={intuteLogo} alt="" />Intute.ai
      </a>
    </footer>
  );
}
```

Logging out clears `user`, and `ProtectedLayout` in `App.jsx` then redirects to `/`, so no `navigate` call is needed.

- [ ] **Step 1: write both files.**
- [ ] **Step 2: lint and build.** `npm run lint && npm run build` should pass. The pages that still import `Footer` as `FooterFixed` keep working because it's the default export.
- [ ] **Step 3: commit.** `git commit -am "Add AppShell sidebar and restyle footer"` (add the new file first with `git add src/ui/AppShell.jsx`).

---

## Task 7 (FE): attention rules and map points

**Files:**
- Create: `src/components/fleet/attention.js`, `src/components/fleet/geo.js`
- Test: `src/components/fleet/attention.test.js`, `src/components/fleet/geo.test.js`

Rules (more precise than the spec):
- Faults and battery are only judged if the vehicle reported within the last 24 h. A stale packet must not raise "Active fault".
- A vehicle silent for more than 24 h gets only an "info / No signal" item.
- A vehicle that has never reported is skipped.

- [ ] **Step 1: write the tests**

```js
// attention.test.js
import { describe, it, expect } from 'vitest';
import { attentionItems } from './attention';

const NOW = Date.parse('2026-12-21T12:00:00Z');
const ago = min => new Date(NOW - min * 60_000).toISOString();
const v = (no, extra) => ({ vehicle_no: no, soc: 80, faults: null, last_seen: ago(1), ...extra });

describe('attentionItems', () => {
  it('returns nothing for healthy or empty fleets', () => {
    expect(attentionItems([], NOW)).toEqual([]);
    expect(attentionItems(undefined, NOW)).toEqual([]);
    expect(attentionItems([v('A')], NOW)).toEqual([]);
    expect(attentionItems([v('A', { faults: { active: [] } })], NOW)).toEqual([]);
  });
  it('flags faults and battery', () => {
    const items = attentionItems([v('F', { faults: ['OVT'] }), v('C', { soc: 8 }), v('W', { soc: 15 }), v('OK', { soc: 20 })], NOW);
    expect(items.map(i => [i.vehicleNo, i.severity])).toEqual([['F', 'critical'], ['C', 'critical'], ['W', 'warning']]);
    expect(items[0]).toMatchObject({ title: 'Active fault', detail: 'OVT' });
    expect(items[2]).toMatchObject({ title: 'Battery low', detail: 'Battery 15%' });
  });
  it('a stale vehicle only gets No signal, never-reported is skipped', () => {
    const items = attentionItems([v('S', { last_seen: ago(60 * 30), faults: ['OVT'], soc: 5 }), v('N', { last_seen: null })], NOW);
    expect(items).toEqual([{ vehicleNo: 'S', severity: 'info', title: 'No signal', detail: 'Offline for more than a day', since: NOW - 60 * 30 * 60_000 }]);
  });
  it('sorts by severity then most recent first', () => {
    const items = attentionItems([v('W', { soc: 15 }), v('C1', { soc: 5, last_seen: ago(10) }), v('C2', { soc: 5, last_seen: ago(2) })], NOW);
    expect(items.map(i => i.vehicleNo)).toEqual(['C2', 'C1', 'W']);
  });
});
```

```js
// geo.test.js
import { it, expect } from 'vitest';
import { vehiclePoint } from './geo';

it('vehiclePoint', () => {
  expect(vehiclePoint({ latitude: '12.97', longitude: '77.59' })).toEqual([12.97, 77.59]);
  expect(vehiclePoint({ latitude: null, longitude: null })).toBe(null);
  expect(vehiclePoint({ latitude: 0, longitude: 0 })).toBe(null);
  expect(vehiclePoint({ latitude: 95, longitude: 10 })).toBe(null);
  expect(vehiclePoint({})).toBe(null);
});
```

- [ ] **Step 2: check that they fail.** Run `npm test`.

- [ ] **Step 3: implement**

```js
// attention.js
import { faultList, toNum } from '../../ui/status';

const DAY = 86_400_000;
const RANK = { critical: 0, warning: 1, info: 2 };

/* Vehicles an operator should look at, most severe first, one item per vehicle. */
export function attentionItems(vehicles, now = Date.now()) {
  const items = [];
  for (const v of vehicles ?? []) {
    const seen = v.last_seen ? new Date(v.last_seen).getTime() : null;
    if (seen === null || Number.isNaN(seen)) continue;
    let item;
    if (now - seen > DAY) {
      item = { severity: 'info', title: 'No signal', detail: 'Offline for more than a day' };
    } else {
      const faults = faultList(v.faults);
      const soc = toNum(v.soc);
      if (faults.length) item = { severity: 'critical', title: 'Active fault', detail: faults.join(', ') };
      else if (soc !== null && soc < 10) item = { severity: 'critical', title: 'Battery critical', detail: `Battery ${Math.round(soc)}%` };
      else if (soc !== null && soc < 20) item = { severity: 'warning', title: 'Battery low', detail: `Battery ${Math.round(soc)}%` };
    }
    if (item) items.push({ vehicleNo: v.vehicle_no, ...item, since: seen });
  }
  return items.sort((a, b) => RANK[a.severity] - RANK[b.severity] || b.since - a.since);
}
```

```js
// geo.js
/* [lat, lng] for a fleet row, or null when it has no usable location. */
export function vehiclePoint(v) {
  if (v?.latitude == null || v?.longitude == null) return null;
  const lat = Number(v.latitude), lng = Number(v.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return [lat, lng];
}
```

- [ ] **Step 4: run the tests.** `npm test` should pass.
- [ ] **Step 5: commit.** `git add src/components/fleet && git commit -m "Add attention rules and map point helper"`

---

## Task 8 (FE): fleet components and the unified FleetDashboard

**Files:**
- Create in `src/components/fleet/`: `useFleet.js`, `VehicleTable.jsx`, `FleetMap.jsx`, `NeedsAttention.jsx`, `FleetDashboard.jsx`
- Modify: `src/App.jsx` (routes)
- Delete: `src/components/AdminDashboard.jsx`, `src/components/CustomerDashboard.jsx`

```js
// useFleet.js — loads the fleet list, refreshes every 30 s, logs out on 401.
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
```

```jsx
// VehicleTable.jsx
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
```

In `VehicleTable`, `v.status` is the client-computed status. `FleetDashboard` overwrites the backend's `status` field with `statusOf(last_seen)` before passing rows down, using the same rule as today's dashboards.

```jsx
// FleetMap.jsx
import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import { MapPin } from 'lucide-react';
import { COLORS, STATUS_COLOR, faultList } from '../../ui/status';
import { vehiclePoint } from './geo';

function FitOnce({ points }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !points.length) return;
    done.current = true;
    if (points.length === 1) map.setView(points[0], 13);
    else map.fitBounds(points, { padding: [24, 24] });
  }, [points, map]);
  return null;
}

export default function FleetMap({ vehicles, onOpen }) {
  const markers = useMemo(
    () => vehicles.map(v => ({ v, p: vehiclePoint(v) })).filter(m => m.p),
    [vehicles],
  );
  const points = useMemo(() => markers.map(m => m.p), [markers]);

  if (!markers.length) {
    return <div className="empty fleet-map"><MapPin size={20} /><strong>No locations reported yet</strong>Vehicles appear here once they send GPS data.</div>;
  }
  return (
    <MapContainer className="fleet-map" center={points[0]} zoom={11} scrollWheelZoom={false}>
      <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" attribution='&copy; <a href="https://carto.com/">CARTO</a>' />
      <FitOnce points={points} />
      {markers.map(({ v, p }) => {
        const color = faultList(v.faults).length && v.status !== 'offline' ? COLORS.bad : STATUS_COLOR[v.status] ?? COLORS.off;
        return (
          <CircleMarker key={v.vehicle_no} center={p} radius={6}
            pathOptions={{ color, fillColor: color, fillOpacity: 0.9, weight: 6, opacity: 0.25 }}>
            <Popup>
              <strong>{v.vehicle_no}</strong><br />
              {v.soc != null ? `Battery ${Math.round(v.soc)}% · ` : ''}{v.status}<br />
              <button type="button" className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => onOpen(v.vehicle_no)}>Open</button>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
```

```jsx
// NeedsAttention.jsx
import { CheckCircle2 } from 'lucide-react';
import GlassCard from '../../ui/GlassCard';
import { COLORS } from '../../ui/status';
import { fmtAgo } from '../../ui/format';

const SEV = { critical: COLORS.bad, warning: COLORS.warn, info: COLORS.off };

export default function NeedsAttention({ items, onOpen, onViewAll, limit = 6 }) {
  return (
    <GlassCard title="Needs attention" subtitle={items.length ? String(items.length) : undefined} bodyClassName="card-flush">
      {items.length === 0 ? (
        <div className="empty"><CheckCircle2 size={22} color={COLORS.ok} /><strong>All vehicles healthy</strong></div>
      ) : (
        <>
          {items.slice(0, limit).map(it => (
            <button key={it.vehicleNo} type="button" className="att-item" onClick={() => onOpen(it.vehicleNo)}>
              <span className="att-dot" style={{ background: SEV[it.severity] }} />
              <span>
                <b className="vid">{it.vehicleNo}</b>
                <span className="sub" style={{ display: 'block' }}>{it.title} · {it.detail}</span>
              </span>
              <span className="att-when">{fmtAgo(it.since)}</span>
            </button>
          ))}
          {items.length > limit && (
            <div className="att-foot"><button type="button" className="btn btn-sm" onClick={onViewAll}>View all {items.length}</button></div>
          )}
        </>
      )}
    </GlassCard>
  );
}
```

```jsx
// FleetDashboard.jsx — admin (mode="admin") and customer (mode="customer") fleet page.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, RefreshCcw, Activity, Wifi, Clock, WifiOff } from 'lucide-react';
import AppShell from '../../ui/AppShell';
import GlassCard from '../../ui/GlassCard';
import StatTile from '../../ui/StatTile';
import ErrorBanner from '../../ui/ErrorBanner';
import { COLORS } from '../../ui/status';
import { statusOf } from '../../hooks';
import { useFleet } from './useFleet';
import { attentionItems } from './attention';
import { vehiclePoint } from './geo';
import VehicleTable from './VehicleTable';
import FleetMap from './FleetMap';
import NeedsAttention from './NeedsAttention';

const PAGE_SIZE = 10;
const FILTERS = [['all', 'All'], ['online', 'Online'], ['idle', 'Idle'], ['offline', 'Offline'], ['attention', 'Needs attention']];

export default function FleetDashboard({ user, onLogout, mode }) {
  const isAdmin = mode === 'admin';
  const navigate = useNavigate();
  const { vehicles: raw, loading, error, refresh } = useFleet(isAdmin ? '/api/vehicles/admin-summary' : '/api/vehicles/my', onLogout);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);

  const vehicles = useMemo(() => raw.map(v => ({ ...v, status: statusOf(v.last_seen) })), [raw]);
  const attention = useMemo(() => attentionItems(vehicles), [vehicles]);
  const attentionIds = useMemo(() => new Set(attention.map(a => a.vehicleNo)), [attention]);
  const counts = useMemo(() => {
    const c = { all: vehicles.length, online: 0, idle: 0, offline: 0, attention: attention.length };
    vehicles.forEach(v => { c[v.status] += 1; });
    return c;
  }, [vehicles, attention]);
  const located = useMemo(() => vehicles.filter(vehiclePoint).length, [vehicles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter(v =>
      (filter === 'all' || (filter === 'attention' ? attentionIds.has(v.vehicle_no) : v.status === filter)) &&
      (!q || [v.vehicle_no, v.company_name, v.make, v.model].some(f => f?.toLowerCase().includes(q))));
  }, [vehicles, search, filter, attentionIds]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const open = vehicleNo => {
    const v = raw.find(x => x.vehicle_no === vehicleNo);
    try { if (v) localStorage.setItem('selectedVehicle', JSON.stringify(v)); } catch { /* storage blocked */ }
    navigate(`/vehicle/${encodeURIComponent(vehicleNo)}`);
  };
  const onRefresh = async () => { setRefreshing(true); await refresh(); setRefreshing(false); };
  const pickFilter = f => { setFilter(f); setPage(1); };

  return (
    <AppShell user={user} onLogout={onLogout}>
      <div className="page">
        <div className="page-head">
          <div>
            <p className="eyebrow">Velo Connect · {isAdmin ? 'Admin' : 'My fleet'}</p>
            <h1 className="page-title">{isAdmin ? 'Fleet Overview' : 'My Vehicles'}<span className={`live-dot ${error ? 'off' : ''}`}>{error ? 'Offline' : 'Live'}</span></h1>
          </div>
          <div className="toolbar">
            <label className="search">
              <Search size={15} />
              <input className="input" placeholder="Search vehicle, customer…" aria-label="Search vehicles"
                value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
            </label>
            <button type="button" className="btn" onClick={onRefresh} disabled={refreshing}>
              <RefreshCcw size={14} style={refreshing ? { animation: 'spin .8s linear infinite' } : undefined} />Refresh
            </button>
          </div>
        </div>

        {error && <div style={{ marginBottom: 16 }}><ErrorBanner message={error} onRetry={onRefresh} /></div>}

        <div className="stat-grid">
          <StatTile icon={Activity} label="Total fleet" value={counts.all} total={counts.all} color={COLORS.accent} sublabel="vehicles registered" />
          <StatTile icon={Wifi} label="Online" value={counts.online} total={counts.all} color={COLORS.ok} sublabel="active right now" />
          <StatTile icon={Clock} label="Idle" value={counts.idle} total={counts.all} color={COLORS.warn} sublabel="inactive < 5 min" />
          <StatTile icon={WifiOff} label="Offline" value={counts.offline} total={counts.all} color={COLORS.off} sublabel="no recent signal" />
        </div>

        <div className="fleet-grid">
          <GlassCard title="Vehicles" bodyClassName="card-flush" action={
            <div className="chips">
              {FILTERS.map(([id, label]) => (
                <button key={id} type="button" className={`chip ${filter === id ? 'active' : ''}`} onClick={() => pickFilter(id)}>{label} {counts[id]}</button>
              ))}
            </div>
          }>
            <VehicleTable rows={rows} showCustomer={isAdmin} loading={loading && raw.length === 0}
              emptyText={search ? `No vehicles match "${search}".` : 'No vehicles in this view.'} onOpen={open} />
            <div className="pager">
              <span>{filtered.length === 0 ? '0 vehicles' : `${(current - 1) * PAGE_SIZE + 1}–${Math.min(current * PAGE_SIZE, filtered.length)} of ${filtered.length}`}</span>
              {totalPages > 1 && (
                <span className="toolbar">
                  <button type="button" className="btn btn-sm" disabled={current === 1} onClick={() => setPage(current - 1)}>‹ Prev</button>
                  <button type="button" className="btn btn-sm" disabled={current === totalPages} onClick={() => setPage(current + 1)}>Next ›</button>
                </span>
              )}
            </div>
          </GlassCard>

          <div className="fleet-side">
            <GlassCard title="Fleet map" subtitle={`${located} located`} bodyClassName="card-flush">
              <FleetMap vehicles={vehicles} onOpen={open} />
            </GlassCard>
            <NeedsAttention items={attention} onOpen={open} onViewAll={() => pickFilter('attention')} />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
```

- [ ] **Step 1: create the 5 files** with the code above.
- [ ] **Step 2: switch the routes in `src/App.jsx`**
  - Replace the imports of `AdminDashboard` and `CustomerDashboard` with `import FleetDashboard from './components/fleet/FleetDashboard';`.
  - In the `/admin` route, render `<FleetDashboard user={user} onLogout={handleLogout} mode="admin" />`.
  - In the `/dashboard` route, render `<FleetDashboard user={user} onLogout={handleLogout} mode="customer" />`.
- [ ] **Step 3: delete the old dashboards**
  - `git rm src/components/AdminDashboard.jsx src/components/CustomerDashboard.jsx`
- [ ] **Step 4: check.** `npm run lint && npm test && npm run build` should all pass.
- [ ] **Step 5: commit.** `git add -A && git commit -m "Unified FleetDashboard with fleet map and Needs attention"`

---

## Task 9 (FE): live sample buffer and today summary

**Files:**
- Create: `src/components/vehicle/buffer.js`, `src/components/vehicle/todaySummary.js`
- Test: `src/components/vehicle/buffer.test.js`, `src/components/vehicle/todaySummary.test.js`

- [ ] **Step 1: write the tests**

```js
// buffer.test.js
import { describe, it, expect } from 'vitest';
import { pushSample, sampleFrom } from './buffer';

describe('buffer', () => {
  it('sampleFrom reads a live packet', () => {
    expect(sampleFrom(null)).toBe(null);
    expect(sampleFrom({ recorded_at: '2026-12-21T12:00:00Z', general: { speed: 30, throttle: 40 }, motor: { rpm: 2000, motor_temp: 60 } }))
      .toEqual({ t: Date.parse('2026-12-21T12:00:00Z'), speed: 30, rpm: 2000, motorTemp: 60, throttle: 40 });
    expect(sampleFrom({ recorded_at: 'bad' })).toBe(null);
  });
  it('pushSample drops repeats, old samples and overflow', () => {
    let b = [];
    b = pushSample(b, { t: 1000 });
    expect(pushSample(b, { t: 1000 })).toBe(b);        // repeat packet (poll fallback)
    expect(pushSample(b, null)).toBe(b);
    b = pushSample(b, { t: 2000 }, 1500);
    b = pushSample(b, { t: 4000 }, 1500);
    expect(b.map(s => s.t)).toEqual([4000]);            // window 1.5 s
    let c = [];
    for (let t = 1; t <= 5; t++) c = pushSample(c, { t }, 1e9, 3);
    expect(c.map(s => s.t)).toEqual([3, 4, 5]);          // max 3
  });
});
```

```js
// todaySummary.test.js
import { it, expect } from 'vitest';
import { todaySummary } from './todaySummary';

it('todaySummary', () => {
  expect(todaySummary([])).toEqual({ distanceKm: null, driveMinutes: 0, avgMovingSpeed: null, socUsed: null });
  const rows = [
    { soc: '90', speed: '0',  odometer: '1000.0' },
    { soc: '85', speed: '20', odometer: '1001.5' },
    { soc: '80', speed: '30', odometer: '1004.0' },
    { soc: '95', speed: '0',  odometer: '1004.0' },   // charged
    { soc: '93', speed: '10', odometer: null },
  ];
  expect(todaySummary(rows)).toEqual({ distanceKm: 4, driveMinutes: 15, avgMovingSpeed: 20, socUsed: 12 });
});
```

- [ ] **Step 2: check that they fail.** Run `npm test`.

- [ ] **Step 3: implement**

```js
// buffer.js — rolling window of live samples for the Overview sparklines.
export const WINDOW_MS = 10 * 60_000;
export const MAX_SAMPLES = 600;

export function sampleFrom(p) {
  if (!p) return null;
  const t = Date.parse(p.recorded_at);
  if (!Number.isFinite(t)) return null;
  return { t, speed: p.general?.speed ?? null, rpm: p.motor?.rpm ?? null, motorTemp: p.motor?.motor_temp ?? null, throttle: p.general?.throttle ?? null };
}

export function pushSample(buf, s, windowMs = WINDOW_MS, max = MAX_SAMPLES) {
  if (!s || !Number.isFinite(s.t)) return buf;
  if (buf.length && buf[buf.length - 1].t >= s.t) return buf;
  const next = buf.filter(x => x.t >= s.t - windowMs);
  next.push(s);
  return next.length > max ? next.slice(next.length - max) : next;
}
```

```js
// todaySummary.js — "Today" card numbers from /analytics rows (5-minute buckets).
import { toNum } from '../../ui/status';

export function todaySummary(rows, bucketMinutes = 5) {
  const pts = (rows ?? []).map(r => ({ soc: toNum(r.soc), speed: toNum(r.speed), odo: toNum(r.odometer) }));
  const odos = pts.map(p => p.odo).filter(v => v !== null && v > 0);
  const distanceKm = odos.length ? Math.round((Math.max(...odos) - Math.min(...odos)) * 10) / 10 : null;
  const moving = pts.filter(p => p.speed !== null && p.speed > 1);
  const avgMovingSpeed = moving.length ? Math.round(moving.reduce((s, p) => s + p.speed, 0) / moving.length) : null;
  let socUsed = null, prev = null;
  for (const p of pts) {
    if (p.soc === null) continue;
    if (socUsed === null) socUsed = 0;
    if (prev !== null && p.soc < prev) socUsed += prev - p.soc;
    prev = p.soc;
  }
  return { distanceKm, driveMinutes: moving.length * bucketMinutes, avgMovingSpeed, socUsed };
}
```

- [ ] **Step 4: run the tests.** `npm test` should pass.
- [ ] **Step 5: commit.** `git add src/components/vehicle && git commit -m "Add live sample buffer and today summary"`

---

## Task 10 (FE): procedural e-rickshaw model

**Files:**
- Create: `src/components/vehicle3d/buildRickshaw.js`, `src/components/vehicle3d/partColors.js`
- Test: `src/components/vehicle3d/buildRickshaw.test.js`

The geometry is ported from the approved mockup `.superpowers/brainstorm/*/content/vehicle-3d-v2.html`.

- [ ] **Step 1: write the test**

```js
import { describe, it, expect } from 'vitest';
import { buildRickshaw } from './buildRickshaw';
import { partColors } from './partColors';
import { COLORS } from '../../ui/status';

describe('rickshaw model', () => {
  it('has a battery, a motor and three wheels tagged for hover', () => {
    const m = buildRickshaw();
    expect(m.parts.battery.userData.part).toBe('battery');
    expect(m.parts.motor.userData.part).toBe('motor');
    expect(m.parts.wheels).toHaveLength(3);
    const tagged = [];
    m.group.traverse(o => { if (o.userData.part) tagged.push(o.userData.part); });
    expect(new Set(tagged)).toEqual(new Set(['battery', 'motor', 'wheel']));
    m.dispose();
  });
  it('partColors', () => {
    expect(partColors({ soc: 80, motorTemp: 40, hasFault: false })).toEqual({ battery: COLORS.ok, motor: null });
    expect(partColors({ soc: 30, motorTemp: 80, hasFault: false })).toEqual({ battery: COLORS.warn, motor: COLORS.warn });
    expect(partColors({ soc: 10, motorTemp: 40, hasFault: true })).toEqual({ battery: COLORS.bad, motor: COLORS.bad });
    expect(partColors({ soc: null, motorTemp: null, hasFault: false })).toEqual({ battery: COLORS.off, motor: null });
  });
});
```

- [ ] **Step 2: check that it fails.** Run `npm test`.

- [ ] **Step 3: implement**

```js
// partColors.js — part colours from live values. motor null = normal steel.
import { COLORS, socLevel, tempLevel } from '../../ui/status';

export function partColors({ soc, motorTemp, hasFault }) {
  const battery = COLORS[socLevel(soc) ?? 'off'];
  const level = hasFault ? 'bad' : tempLevel(motorTemp);
  return { battery, motor: level === 'warn' || level === 'bad' ? COLORS[level] : null };
}
```

```js
// buildRickshaw.js — stylised e-rickshaw from primitives (units ≈ 0.65 m).
// Returns the group, the live parts, their materials and a dispose().
import * as THREE from 'three';

export function buildRickshaw() {
  const g = new THREE.Group();
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.25, ...o });
  const body = M(0xdfe6ee), dark = M(0x1b2233), green = M(0x16a34a, { roughness: 0.5 });
  const chrome = M(0xcbd5e1, { metalness: 0.9, roughness: 0.25 }), seat = M(0x7c2d12, { roughness: 0.7 }), steel = M(0x334155, { metalness: 0.6 });
  const glass = M(0x7dd3fc, { transparent: true, opacity: 0.35, roughness: 0.05 });

  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  const cyl = (r1, r2, h, m, x, y, z, rx = 0, rz = 0) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 16), m); c.position.set(x, y, z); c.rotation.x = rx; c.rotation.z = rz; g.add(c); return c; };

  // floor + footboard
  box(2.7, 0.12, 1.45, dark, -0.25, 0.62, 0);
  box(0.9, 0.06, 1.2, steel, 0.85, 0.6, 0);
  // nose fairing
  const p = new THREE.Shape();
  p.moveTo(0.95, 0.55); p.lineTo(1.55, 0.5); p.lineTo(1.82, 0.72); p.lineTo(1.78, 1.05); p.lineTo(1.5, 1.38); p.lineTo(1.18, 1.4); p.lineTo(1.0, 1.0); p.closePath();
  const nose = new THREE.Mesh(new THREE.ExtrudeGeometry(p, { depth: 0.95, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }), body);
  nose.position.z = -0.475; g.add(nose);
  // lights
  cyl(0.11, 0.11, 0.06, M(0xfffbe6, { emissive: 0xfff3b0, emissiveIntensity: 1.2 }), 1.8, 0.9, 0, 0, Math.PI / 2);
  const amber = M(0xf59e0b, { emissive: 0xf59e0b, emissiveIntensity: 0.8 });
  cyl(0.04, 0.04, 0.05, amber, 1.72, 1.12, 0.38, 0, Math.PI / 2);
  cyl(0.04, 0.04, 0.05, amber, 1.72, 1.12, -0.38, 0, Math.PI / 2);
  // windscreen + pillars
  box(0.05, 0.95, 1.25, glass, 1.42, 1.9, 0).rotation.z = -0.18;
  cyl(0.035, 0.035, 1.15, chrome, 1.36, 1.95, 0.66, 0, -0.18);
  cyl(0.035, 0.035, 1.15, chrome, 1.36, 1.95, -0.66, 0, -0.18);
  // handlebar + driver seat
  cyl(0.03, 0.03, 0.9, chrome, 1.05, 1.55, 0, Math.PI / 2);
  cyl(0.03, 0.03, 0.45, chrome, 1.15, 1.35, 0, 0, 0.5);
  box(0.45, 0.12, 0.55, seat, 0.7, 1.15, 0);
  cyl(0.04, 0.04, 0.45, steel, 0.7, 0.88, 0);
  // passenger benches
  box(0.5, 0.14, 1.3, seat, 0.2, 1.12, 0); box(0.08, 0.5, 1.3, seat, 0.45, 1.4, 0);
  box(0.55, 0.14, 1.3, seat, -1.0, 1.12, 0); box(0.08, 0.55, 1.3, seat, -1.3, 1.45, 0);
  // canopy + valance
  box(3.1, 0.09, 1.6, green, -0.05, 2.52, 0);
  box(3.1, 0.18, 0.04, green, -0.05, 2.4, 0.8); box(3.1, 0.18, 0.04, green, -0.05, 2.4, -0.8);
  box(0.04, 0.18, 1.6, green, -1.6, 2.4, 0);
  // roof poles + grab rails
  [[-1.55, 0.72], [-1.55, -0.72], [0.15, 0.72], [0.15, -0.72]].forEach(([x, z]) => cyl(0.035, 0.035, 1.85, chrome, x, 1.58, z));
  cyl(0.025, 0.025, 1.7, chrome, -0.7, 1.75, 0.72, 0, Math.PI / 2);
  cyl(0.025, 0.025, 1.7, chrome, -0.7, 1.75, -0.72, 0, Math.PI / 2);
  // rear panel + tail lights
  box(0.06, 0.55, 1.45, body, -1.62, 0.95, 0);
  const red = M(0xef4444, { emissive: 0xef4444, emissiveIntensity: 0.9 });
  box(0.04, 0.1, 0.2, red, -1.66, 1.05, 0.55); box(0.04, 0.1, 0.2, red, -1.66, 1.05, -0.55);
  // battery (under rear bench)
  const batteryMat = M(0x4ade80, { emissive: 0x4ade80, emissiveIntensity: 0.8 });
  const battery = box(0.9, 0.3, 1.0, batteryMat, -0.75, 0.86, 0);
  battery.userData.part = 'battery';
  // rear axle + motor
  cyl(0.04, 0.04, 1.75, steel, -1.15, 0.38, 0, Math.PI / 2);
  const motorMat = M(0x64748b);
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.38, 24), motorMat);
  motor.rotation.x = Math.PI / 2; motor.position.set(-1.15, 0.38, 0); motor.userData.part = 'motor'; g.add(motor);
  // wheels
  const tyre = M(0x0f1422, { roughness: 0.85 });
  const wheels = [];
  const wheel = (x, z, r) => {
    const w = new THREE.Group();
    w.add(new THREE.Mesh(new THREE.TorusGeometry(r * 0.78, r * 0.24, 14, 32), tyre));
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.58, r * 0.58, 0.12, 24), chrome); rim.rotation.x = Math.PI / 2; w.add(rim);
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(r * 1.1, 0.05, 0.13), steel); s.rotation.z = (i * Math.PI) / 3; w.add(s); }
    w.position.set(x, r, z);
    w.traverse(o => { o.userData.part = 'wheel'; });
    g.add(w); wheels.push(w);
  };
  wheel(1.55, 0, 0.34); wheel(-1.15, 0.86, 0.38); wheel(-1.15, -0.86, 0.38);
  // mudguards + fork
  const guard = (r, w, m, x, y, z) => {
    const mg = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 24, 1, true, Math.PI / 2, Math.PI), m);
    mg.rotation.x = Math.PI / 2; mg.position.set(x, y, z); g.add(mg);
  };
  const greenDS = M(0x16a34a, { roughness: 0.5, side: THREE.DoubleSide });
  const bodyDS = M(0xdfe6ee, { side: THREE.DoubleSide });
  guard(0.47, 0.2, greenDS, -1.15, 0.38, 0.86); guard(0.47, 0.2, greenDS, -1.15, 0.38, -0.86);
  guard(0.42, 0.16, bodyDS, 1.55, 0.36, 0);
  cyl(0.03, 0.03, 0.7, chrome, 1.5, 0.72, 0.1, 0, 0.25); cyl(0.03, 0.03, 0.7, chrome, 1.5, 0.72, -0.1, 0, 0.25);

  const dispose = () => g.traverse(o => {
    o.geometry?.dispose();
    (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach(m => m.dispose());
  });

  return { group: g, parts: { battery, motor, wheels }, materials: { battery: batteryMat, motor: motorMat }, dispose };
}
```

- [ ] **Step 4: run the tests.** `npm test` should pass.
- [ ] **Step 5: commit.** `git add src/components/vehicle3d && git commit -m "Add procedural e-rickshaw model"`

---

## Task 11 (FE): Vehicle3D component

**Files:** create `src/components/vehicle3d/Vehicle3D.jsx` and `src/components/vehicle3d/RickshawFallback.jsx`.

```jsx
// RickshawFallback.jsx — static side view when WebGL is unavailable.
export default function RickshawFallback({ batteryColor }) {
  return (
    <svg viewBox="0 0 320 200" role="img" aria-label="E-rickshaw" style={{ width: '100%', height: '100%' }}>
      <rect x="40" y="38" width="230" height="10" rx="4" fill="#16a34a" />
      <path d="M60 48v80M150 48v80M245 48l-10 60" stroke="#cbd5e1" strokeWidth="3" />
      <path d="M235 108 L285 112 L292 140 L240 150 Z" fill="#dfe6ee" />
      <rect x="40" y="128" width="200" height="12" rx="3" fill="#1b2233" />
      <rect x="70" y="112" width="70" height="16" rx="3" fill={batteryColor} />
      <circle cx="80" cy="160" r="22" fill="#0f1422" stroke="#64748b" strokeWidth="4" />
      <circle cx="270" cy="162" r="18" fill="#0f1422" stroke="#64748b" strokeWidth="4" />
    </svg>
  );
}
```

```jsx
// Vehicle3D.jsx — live 3D e-rickshaw. Default export so it can be React.lazy()-loaded.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildRickshaw } from './buildRickshaw';
import { partColors } from './partColors';
import RickshawFallback from './RickshawFallback';
import { fmt } from '../../ui/format';

function applyColors(model, vals) {
  const { battery, motor } = partColors(vals);
  model.materials.battery.color.set(battery);
  model.materials.battery.emissive.set(battery);
  const m = model.materials.motor;
  if (motor) { m.color.set(motor); m.emissive.set(motor); m.emissiveIntensity = 0.9; }
  else { m.color.set(0x64748b); m.emissive.set(0x000000); m.emissiveIntensity = 0; }
}

export default function Vehicle3D({ soc, speed, motorTemp, hasFault = false, showcase = false }) {
  const hostRef = useRef(null);
  const modelRef = useRef(null);
  const live = useRef({ soc, speed, motorTemp, hasFault });
  live.current = { soc, speed, motorTemp, hasFault };
  const [failed, setFailed] = useState(false);
  const [tip, setTip] = useState(null);

  useEffect(() => {
    const host = hostRef.current;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch { setFailed(true); return undefined; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(5.8, 3.2, 6.4);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const controls = new OrbitControls(camera, renderer.domElement);
    Object.assign(controls, { enableDamping: true, enableZoom: false, enablePan: false, autoRotate: !reduced, autoRotateSpeed: showcase ? 0.6 : 0.8 });
    controls.target.set(0, 1.2, 0);

    scene.add(new THREE.HemisphereLight(0xbfe9ff, 0x0b1020, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(4, 8, 5); scene.add(key);
    const rim = new THREE.DirectionalLight(0x22d3ee, 1.2); rim.position.set(-6, 3, -5); scene.add(rim);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.07 }));
    disc.rotation.x = -Math.PI / 2; scene.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.3, 3.36, 96), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.35 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; scene.add(ring);

    const model = buildRickshaw();
    scene.add(model.group);
    modelRef.current = model;
    applyColors(model, live.current);

    const resize = () => {
      const w = host.clientWidth || 1, h = host.clientHeight || 320;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(host); resize();
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(host);

    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    let lastPart = null;
    const el = renderer.domElement;
    const onMove = e => {
      const b = el.getBoundingClientRect();
      ptr.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const part = ray.intersectObject(model.group, true).find(i => i.object.userData.part)?.object.userData.part ?? null;
      if (part) setTip({ part, x: e.clientX - b.left, y: e.clientY - b.top });
      else if (lastPart) setTip(null);
      lastPart = part;
    };
    const onLeave = () => { lastPart = null; setTip(null); };
    if (!showcase) { el.addEventListener('pointermove', onMove); el.addEventListener('pointerleave', onLeave); }

    const clock = new THREE.Clock();
    let raf;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = clock.getDelta();
      if (!visible || document.hidden) return;
      const kmh = Number(live.current.speed) || 0;
      const spin = (kmh / 3.6 / 0.38) * dt * 0.35;
      model.parts.wheels.forEach(w => { w.rotation.z -= spin; });
      if (!reduced) model.materials.battery.emissiveIntensity = 0.55 + 0.3 * Math.sin(clock.elapsedTime * 2);
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerleave', onLeave);
      controls.dispose();
      scene.traverse(o => { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach(m => m.dispose()); });
      renderer.dispose(); el.remove(); modelRef.current = null;
    };
  }, [showcase]);

  useEffect(() => { if (modelRef.current) applyColors(modelRef.current, { soc, motorTemp, hasFault }); }, [soc, motorTemp, hasFault]);

  if (failed) return <div className="v3d"><RickshawFallback batteryColor={partColors({ soc, motorTemp, hasFault }).battery} /></div>;

  const tipText = tip && ({
    battery: `Battery pack · ${fmt(soc)}%`,
    motor: `Motor · ${fmt(motorTemp)} °C${hasFault ? ' · fault' : ''}`,
    wheel: `Speed · ${fmt(speed)} km/h`,
  })[tip.part];

  return (
    <div className="v3d" ref={hostRef}>
      {tip && <div className="v3d-tip" style={{ left: tip.x + 14, top: tip.y + 10 }}>{tipText}</div>}
      {!showcase && <div className="v3d-hint">Drag to rotate · hover a part</div>}
    </div>
  );
}
```

- [ ] **Step 1: create both files.**
- [ ] **Step 2: lint and test.** `npm run lint && npm test` should pass.
- [ ] **Step 3: commit.** `git add src/components/vehicle3d && git commit -m "Add Vehicle3D live model with fallback"`

---

## Task 12 (FE): Overview cards

**Files:** create in `src/components/vehicle/` the files `BatteryCard.jsx`, `DriveCard.jsx`, `FaultsCard.jsx`, `LocationCard.jsx`, `TodayCard.jsx`, `Overview.jsx`.

```jsx
// BatteryCard.jsx
import GlassCard from '../../ui/GlassCard';
import { COLORS, socLevel, cellSpread, toNum } from '../../ui/status';
import { fmt } from '../../ui/format';

const R = 56, C = 2 * Math.PI * R;

export default function BatteryCard({ battery: b }) {
  const soc = toNum(b?.soc);
  const color = COLORS[socLevel(soc) ?? 'off'];
  const filled = soc === null ? 0 : (C * Math.min(Math.max(soc, 0), 100)) / 100;
  const spread = cellSpread(b?.max_cell_voltage, b?.min_cell_voltage);
  const lo = toNum(b?.min_cell_voltage), hi = toNum(b?.max_cell_voltage);
  const pos = v => `${Math.min(Math.max(((v - 2.8) / 1.4) * 100, 0), 100)}%`;   // 2.8–4.2 V scale
  const temps = b?.min_cell_temp != null && b?.max_cell_temp != null ? `${fmt(b.min_cell_temp)}–${fmt(b.max_cell_temp)} °C` : '—';
  return (
    <GlassCard title="Battery">
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <div style={{ position: 'relative', width: 132, height: 132, flexShrink: 0 }}>
          <svg viewBox="0 0 132 132" width="132" height="132" aria-hidden="true">
            <circle cx="66" cy="66" r={R} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="10" />
            <circle cx="66" cy="66" r={R} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
              strokeDasharray={`${filled} ${C}`} transform="rotate(-90 66 66)" style={{ transition: 'stroke-dasharray .6s' }} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
            <div><b style={{ fontSize: 30, fontWeight: 800, display: 'block', lineHeight: 1 }}>{soc === null ? '—' : `${Math.round(soc)}%`}</b><span className="sub">State of charge</span></div>
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="kv"><span>Current</span><b>{fmt(b?.current, 1)} A</b></div>
          <div className="kv"><span>Available</span><b>{fmt(b?.available_energy)} Wh</b></div>
          <div className="kv"><span>Cell temp</span><b>{temps}</b></div>
        </div>
      </div>
      <div style={{ marginTop: 14 }}>
        <div className="kv" style={{ border: 0, paddingBottom: 4 }}>
          <span>Cell voltage spread</span>
          <b style={{ color: spread ? COLORS[spread.level] : undefined }}>{spread ? `${spread.mv} mV · ${spread.level === 'ok' ? 'healthy' : 'high'}` : '—'}</b>
        </div>
        <div style={{ position: 'relative', height: 10, borderRadius: 6, background: 'rgba(255,255,255,.06)' }}>
          {lo !== null && hi !== null && (
            <i style={{ position: 'absolute', top: 0, bottom: 0, left: pos(lo), width: `calc(${pos(hi)} - ${pos(lo)} + 4px)`, borderRadius: 6, background: 'linear-gradient(90deg,var(--accent),var(--accent-2))' }} />
          )}
        </div>
        <div className="sub" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
          <span>2.8 V</span><span>min {fmt(lo, 3)} · max {fmt(hi, 3)}</span><span>4.2 V</span>
        </div>
      </div>
    </GlassCard>
  );
}
```

```jsx
// DriveCard.jsx
import GlassCard from '../../ui/GlassCard';
import Sparkline from '../../ui/Sparkline';
import { COLORS, tempLevel } from '../../ui/status';
import { fmt } from '../../ui/format';

function Gauge({ label, value, unit, color, series }) {
  return (
    <div className="gauge">
      <span>{label}</span>
      <b style={color ? { color } : undefined}>{value}{unit && <small>{unit}</small>}</b>
      <Sparkline values={series} color={color ?? COLORS.muted} />
    </div>
  );
}

export default function DriveCard({ packet, samples }) {
  const g = packet?.general, m = packet?.motor;
  const col = k => samples.map(s => s[k]);
  const tl = tempLevel(m?.motor_temp);
  return (
    <GlassCard title="Drive" subtitle="last 10 min">
      <div className="gauges">
        <Gauge label="Speed" value={fmt(g?.speed)} unit="km/h" color={COLORS.accent} series={col('speed')} />
        <Gauge label="Motor RPM" value={fmt(m?.rpm)} color={COLORS.ok} series={col('rpm')} />
        <Gauge label="Motor temp" value={fmt(m?.motor_temp)} unit="°C" color={tl && tl !== 'ok' ? COLORS[tl] : COLORS.accent} series={col('motorTemp')} />
        <Gauge label="Throttle / Brake" value={`${fmt(g?.throttle)}%`} unit={`/ ${fmt(g?.brake)}%`} series={col('throttle')} />
      </div>
    </GlassCard>
  );
}
```

```jsx
// FaultsCard.jsx
import { useState } from 'react';
import GlassCard from '../../ui/GlassCard';
import ErrorBanner from '../../ui/ErrorBanner';
import useFetch from '../../ui/useFetch';
import { COLORS } from '../../ui/status';
import { fmtAgo } from '../../ui/format';

const DAY = 86_400_000;

export default function FaultsCard({ vehicleId }) {
  const [from] = useState(() => new Date(Date.now() - DAY).toISOString());
  const { data, error, loading, retry } = useFetch(`/api/vehicles/${encodeURIComponent(vehicleId)}/fault-events`, { from, limit: 50 }, { refreshMs: 60_000 });
  const events = [...(data?.events ?? [])].sort((a, b) => Number(b.is_active) - Number(a.is_active));
  const start = Date.parse(from), now = Date.now();
  const pct = t => Math.min(Math.max(((t - start) / (now - start)) * 100, 0), 100);
  return (
    <GlassCard title="Faults" subtitle="last 24 h">
      {error && <ErrorBanner message={error} onRetry={retry} />}
      {!error && loading && !data && <div className="center"><div className="spinner" /></div>}
      {!error && data && events.length === 0 && <div className="empty"><strong>No faults in the last 24 h</strong></div>}
      {events.slice(0, 4).map(e => (
        <div key={e.fault_event_id} className="kv" style={{ alignItems: 'flex-start' }}>
          <span style={{ display: 'flex', gap: 9, color: 'var(--text)' }}>
            <i style={{ width: 8, height: 8, borderRadius: '50%', marginTop: 5, flexShrink: 0, background: e.is_active ? COLORS.warn : COLORS.off }} />
            <span><b>{e.fault_code}</b><span className="sub" style={{ display: 'block' }}>{e.is_active ? 'Active' : `Cleared after ${Math.max(1, Math.round((e.duration_seconds ?? 0) / 60))} min`}</span></span>
          </span>
          <span className="sub">{fmtAgo(e.activated_at)}</span>
        </div>
      ))}
      {events.length > 0 && (
        <div className="timeline" aria-hidden="true">
          <div className="axis" />
          {events.map(e => {
            const a = Date.parse(e.activated_at), d = e.deactivated_at ? Date.parse(e.deactivated_at) : now;
            return <div key={e.fault_event_id} className="ev" style={{ left: `${pct(a)}%`, width: `${Math.max(pct(d) - pct(a), 0.4)}%`, background: e.is_active ? COLORS.warn : COLORS.off }} />;
          })}
          <span className="tick" style={{ left: 0 }}>24 h ago</span><span className="tick" style={{ left: '46%' }}>12 h</span><span className="tick" style={{ right: 0 }}>now</span>
        </div>
      )}
    </GlassCard>
  );
}
```

```jsx
// LocationCard.jsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, useMap } from 'react-leaflet';
import GlassCard from '../../ui/GlassCard';
import useFetch from '../../ui/useFetch';
import { COLORS } from '../../ui/status';
import { startOfTodayIso } from '../../ui/format';
import { vehiclePoint } from '../fleet/geo';

const INDIA = [20.59, 78.96];

function Follow({ pos, route }) {
  const map = useMap();
  const fitted = useRef(false);
  useEffect(() => { if (pos && !route) map.panTo(pos); }, [pos, route, map]);
  useEffect(() => {
    if (route?.length > 1 && !fitted.current) { fitted.current = true; map.fitBounds(route, { padding: [20, 20] }); }
    if (!route) fitted.current = false;
  }, [route, map]);
  return null;
}

export default function LocationCard({ vehicleId, packet, className }) {
  const [showRoute, setShowRoute] = useState(false);
  const [from] = useState(startOfTodayIso);
  const pos = vehiclePoint(packet?.location);
  const posKey = pos ? pos.join(',') : null;
  const stablePos = useMemo(() => pos, [posKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data } = useFetch(showRoute ? `/api/vehicles/${encodeURIComponent(vehicleId)}/location` : null, { from, limit: 5000 });
  const route = useMemo(() => (showRoute && data ? data.map(vehiclePoint).filter(Boolean) : null), [showRoute, data]);
  return (
    <GlassCard className={className} title="Location" action={
      <div className="chips">
        <button type="button" className={`chip ${!showRoute ? 'active' : ''}`} onClick={() => setShowRoute(false)}>Live</button>
        <button type="button" className={`chip ${showRoute ? 'active' : ''}`} onClick={() => setShowRoute(true)}>Today's route</button>
      </div>
    }>
      <MapContainer className="mini-map" center={stablePos ?? INDIA} zoom={stablePos ? 15 : 4} scrollWheelZoom={false}>
        <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" attribution='&copy; <a href="https://carto.com/">CARTO</a>' />
        <Follow pos={stablePos} route={route} />
        {route?.length > 1 && <Polyline positions={route} pathOptions={{ color: COLORS.accent, weight: 3, opacity: 0.85 }} />}
        {stablePos && <CircleMarker center={stablePos} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: COLORS.accent, fillOpacity: 1 }} />}
      </MapContainer>
      {!stablePos && <p className="sub" style={{ margin: '10px 0 0' }}>No live position yet.</p>}
    </GlassCard>
  );
}
```

`vehiclePoint` reads `latitude` and `longitude`, so it works on `packet.location` and on `/location` rows too.

```jsx
// TodayCard.jsx
import { useMemo, useState } from 'react';
import GlassCard from '../../ui/GlassCard';
import ErrorBanner from '../../ui/ErrorBanner';
import useFetch from '../../ui/useFetch';
import { fmt, fmtMinutes, startOfTodayIso } from '../../ui/format';
import { todaySummary } from './todaySummary';

export default function TodayCard({ vehicleId }) {
  const [from] = useState(startOfTodayIso);
  const base = `/api/vehicles/${encodeURIComponent(vehicleId)}`;
  const a = useFetch(`${base}/analytics`, { from, interval: '5 minutes' }, { refreshMs: 300_000 });
  const f = useFetch(`${base}/fault-events`, { from, limit: 1 }, { refreshMs: 300_000 });
  const s = useMemo(() => todaySummary(a.data ?? []), [a.data]);
  return (
    <GlassCard title="Today">
      {a.error ? <ErrorBanner message={a.error} onRetry={a.retry} /> : (
        <>
          <div className="kv"><span>Distance</span><b>{s.distanceKm === null ? '—' : `${fmt(s.distanceKm, 1)} km`}</b></div>
          <div className="kv"><span>Drive time</span><b>{fmtMinutes(s.driveMinutes)}</b></div>
          <div className="kv"><span>Avg moving speed</span><b>{s.avgMovingSpeed === null ? '—' : `${s.avgMovingSpeed} km/h`}</b></div>
          <div className="kv"><span>Battery used</span><b>{s.socUsed === null ? '—' : `${fmt(s.socUsed)}%`}</b></div>
          <div className="kv"><span>Faults today</span><b>{f.data ? f.data.total : '—'}</b></div>
        </>
      )}
    </GlassCard>
  );
}
```

```jsx
// Overview.jsx
import BatteryCard from './BatteryCard';
import DriveCard from './DriveCard';
import FaultsCard from './FaultsCard';
import LocationCard from './LocationCard';
import TodayCard from './TodayCard';

export default function Overview({ vehicleId, packet, samples }) {
  return (
    <div className="overview">
      <BatteryCard battery={packet?.battery} />
      <DriveCard packet={packet} samples={samples} />
      <FaultsCard vehicleId={vehicleId} />
      <LocationCard vehicleId={vehicleId} packet={packet} className="span-2" />
      <TodayCard vehicleId={vehicleId} />
    </div>
  );
}
```

- [ ] **Step 1: create the 6 files.**
- [ ] **Step 2: lint and build.** `npm run lint && npm run build` should pass.
- [ ] **Step 3: commit.** `git add src/components/vehicle && git commit -m "Add vehicle Overview cards"`

---

## Task 13 (FE): VehicleHero and the new VehicleDetails

**Files:** create `src/components/vehicle/VehicleHero.jsx`; replace `src/components/VehicleDetails.jsx`.

Customers keep the access they have today:
- **Overview:** the new default tab.
- **Battery & Motor:** today's Live View.
- **Charts, Map & Trips and Faults** stay admin-only.

```jsx
// VehicleHero.jsx
import { lazy, Suspense } from 'react';
import { ArrowLeft } from 'lucide-react';
import { COLORS, socLevel, faultList, toNum } from '../../ui/status';
import { fmt, fmtAgo } from '../../ui/format';

const Vehicle3D = lazy(() => import('../vehicle3d/Vehicle3D'));

export default function VehicleHero({ id, vehicle, packet, live, onBack, show3D }) {
  const soc = toNum(packet?.battery?.soc ?? vehicle?.soc);
  const speed = packet?.general?.speed;
  const faults = faultList(packet?.general?.faults);
  const lastSeen = packet?.recorded_at ?? vehicle?.last_seen;
  const model = [vehicle?.make, vehicle?.model].filter(Boolean).join(' ');
  return (
    <section className={`glass hero ${show3D ? '' : 'hero-compact'}`}>
      <div className="hero-col">
        <button type="button" className="btn btn-sm" style={{ width: 'max-content' }} onClick={onBack}><ArrowLeft size={14} />Fleet</button>
        <div>
          <h1>{id}</h1>
          <div style={{ marginTop: 8 }}>
            <span className="tag" style={{ color: live ? COLORS.ok : COLORS.off, fontWeight: 700 }}>
              {live ? `● Live · ${fmtAgo(lastSeen)}` : `Offline · last seen ${fmtAgo(lastSeen)}`}
            </span>
            {vehicle?.company_name && <span className="tag">{vehicle.company_name}</span>}
            {model && <span className="tag">{model}</span>}
          </div>
        </div>
        <div className="hero-stats">
          <div className="mini-stat"><span>Battery</span><b style={{ color: COLORS[socLevel(soc) ?? 'off'] }}>{soc === null ? '—' : `${Math.round(soc)}%`}</b></div>
          <div className="mini-stat"><span>Speed</span><b>{fmt(live ? speed : 0)} <small className="sub">km/h</small></b></div>
          <div className="mini-stat"><span>Odometer</span><b>{fmt(packet?.general?.odometer)} <small className="sub">km</small></b></div>
        </div>
      </div>
      {show3D && (
        <div className="hero-3d">
          <Suspense fallback={<div className="center"><div className="spinner" /></div>}>
            <Vehicle3D soc={soc} speed={live ? speed : 0} motorTemp={packet?.motor?.motor_temp} hasFault={faults.length > 0} />
          </Suspense>
        </div>
      )}
      {show3D && (
        <div className="hero-col hero-right">
          <div className="mini-stat">
            <span>Active faults</span>
            <b style={{ color: faults.length ? COLORS.bad : COLORS.ok }}>{faults.length}</b>
            {faults.length > 0 && <div className="sub" style={{ marginTop: 4 }}>{faults.join(', ')}</div>}
          </div>
          <div className="legend">
            <div><i style={{ background: COLORS.ok }} />Healthy</div>
            <div><i style={{ background: COLORS.warn }} />Warning</div>
            <div><i style={{ background: COLORS.bad }} />Critical / fault</div>
          </div>
        </div>
      )}
    </section>
  );
}
```

```jsx
// src/components/VehicleDetails.jsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LayoutGrid, Radio, BarChart2, MapPin, AlertTriangle } from 'lucide-react';
import { fetchAllPages } from '../api';
import { useW, useVehicleStream, useLiveStatus } from '../hooks';
import AppShell from '../ui/AppShell';
import Tabs from '../ui/Tabs';
import VehicleHero from './vehicle/VehicleHero';
import Overview from './vehicle/Overview';
import { pushSample, sampleFrom } from './vehicle/buffer';
import LiveView from './tabs/LiveView';
import LiveCharts from './tabs/LiveCharts';
import FaultHistory from './tabs/FaultHistory';
import MapView from './tabs/MapView';

const TABS = [
  { id: 'overview', label: 'Overview',        icon: LayoutGrid },
  { id: 'battery',  label: 'Battery & Motor', icon: Radio },
  { id: 'charts',   label: 'Charts',          icon: BarChart2 },
  { id: 'map',      label: 'Map & Trips',     icon: MapPin },
  { id: 'faults',   label: 'Faults',          icon: AlertTriangle },
];
const CUSTOMER_TABS = new Set(['overview', 'battery']);

export default function VehicleDetails({ user, onLogout }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const isAdmin = user?.role === 'admin';
  const tabs = isAdmin ? TABS : TABS.filter(t => CUSTOMER_TABS.has(t.id));
  const tab = tabs.some(t => t.id === params.get('tab')) ? params.get('tab') : 'overview';
  const setTab = t => setParams(t === 'overview' ? {} : { tab: t }, { replace: true });
  const wide = useW() >= 900;

  /* Use the vehicle cached by the dashboard click; on a direct link (or a stale
     cache for another vehicle) look it up from the user's vehicle list instead. */
  const [vehicle, setVehicle] = useState(() => {
    try {
      const v = JSON.parse(localStorage.getItem('selectedVehicle'));
      return v?.vehicle_no === id ? v : null;
    } catch { return null; }
  });
  useEffect(() => {
    if (vehicle?.vehicle_no === id) return;
    let dead = false;
    const url = isAdmin ? '/api/vehicles/admin-summary' : '/api/vehicles/my';
    fetchAllPages(url).then(list => {
      const v = list.find(x => x.vehicle_no === id);
      if (!dead) {
        setVehicle(v || null);
        if (v) { try { localStorage.setItem('selectedVehicle', JSON.stringify(v)); } catch { /* ignore */ } }
      }
    }).catch(e => { if (!dead && e.response?.status === 401) onLogout(); });
    return () => { dead = true; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* One stream for the hero and Overview; the detail tabs keep their own. */
  const [packet, setPacket] = useState(null);
  const [samples, setSamples] = useState([]);
  useEffect(() => { setPacket(null); setSamples([]); }, [id]);
  const onData = useCallback(p => {
    setPacket(p);
    const s = sampleFrom(p);
    if (s) setSamples(b => pushSample(b, s));
  }, []);
  const connected = useVehicleStream(id, onData);
  const lastDataAt = useMemo(() => (packet?.recorded_at ? new Date(packet.recorded_at) : null), [packet?.recorded_at]);
  const live = useLiveStatus(connected, lastDataAt);

  return (
    <AppShell user={user} onLogout={onLogout}>
      <div className="page">
        <VehicleHero id={id} vehicle={vehicle} packet={packet} live={live} show3D={wide}
          onBack={() => navigate(isAdmin ? '/admin' : '/dashboard')} />
        <Tabs className="glass" tabs={tabs} value={tab} onChange={setTab} />
        <div style={{ marginTop: 16 }}>
          {tab === 'overview' && <Overview vehicleId={id} packet={packet} samples={samples} />}
          {tab === 'battery' && <LiveView vehicleId={id} />}
          {tab === 'charts' && <LiveCharts vehicleId={id} />}
          {tab === 'map' && <MapView vehicleId={id} />}
          {tab === 'faults' && <FaultHistory vehicleId={id} />}
        </div>
      </div>
    </AppShell>
  );
}
```

- [ ] **Step 1: write both files.**
- [ ] **Step 2: lint, test and build.** `npm run lint && npm test && npm run build` should pass.
- [ ] **Step 3: check the bundle.** List `dist/assets/`: `three` code must be in a separate chunk (named like `Vehicle3D-*.js`). Check with `grep -l "WebGLRenderer" dist/assets/*.js`, which should match only the lazy chunk and not `index-*.js`.
- [ ] **Step 4: commit.** `git add -A && git commit -m "Vehicle page: hero with live 3D model and Overview tab"`

---

## Task 14 (FE): re-colour the existing detail tabs and the masters

**Files:**
- Modify: `src/components/tabs/LiveView.jsx`, `LiveCharts.jsx`, `MapView.jsx`, `FaultHistory.jsx`, `src/components/masters/CustomerMaster.jsx`, `src/components/masters/VehicleMaster.jsx`
- Create, not committed: `.superpowers/retheme.mjs` (`.superpowers/` is git-ignored)

- [ ] **Step 1: create `.superpowers/retheme.mjs`**

```js
// node .superpowers/retheme.mjs <files...> — maps the old blue palette to Aurora tokens.
import fs from 'node:fs';
const MAP = [
  [/'#010408'|'#060b18'/g, "'transparent'"],
  [/linear-gradient\(135deg,\s*#1e3a8a,\s*#2563eb,\s*#0ea5e9\)/gi, 'linear-gradient(135deg,#0891b2,#22d3ee)'],
  [/linear-gradient\(90deg,\s*#1e3a8a,\s*#2563eb,\s*#0ea5e9,\s*#7dd3fc\)/gi, 'linear-gradient(90deg,#22d3ee,#4ade80)'],
  [/#1e3a8a/gi, '#0e7490'], [/#2563eb/gi, '#0891b2'], [/#0ea5e9|#38bdf8|#7dd3fc/gi, '#22d3ee'], [/#bae6fd|#93c5fd/gi, '#a5f3fc'],
  [/#22c55e/gi, '#4ade80'], [/#ef4444|#f87171/gi, '#fb7185'], [/#fca5a5/gi, '#fda4af'], [/#eab308|#facc15/gi, '#fbbf24'],
  [/rgba\(\s*(?:37,\s*99,\s*235|56,\s*189,\s*248|14,\s*165,\s*233|59,\s*130,\s*246)\s*,/g, 'rgba(34,211,238,'],
  [/rgba\(\s*(?:147,\s*197,\s*253|160,\s*200,\s*255|140,\s*180,\s*255|180,\s*215,\s*255|100,\s*170,\s*255|100,\s*140,\s*200)\s*,/g, 'rgba(141,155,189,'],
  [/rgba\(\s*(?:224,\s*242,\s*254|230,\s*245,\s*255|220,\s*240,\s*255|186,\s*230,\s*253)\s*,/g, 'rgba(238,244,255,'],
  [/rgba\(\s*(?:2,\s*5,\s*20|2,\s*6,\s*24|4,\s*10,\s*32|1,\s*3,\s*14)\s*,\s*0?\.\d+\)/g, 'rgba(255,255,255,0.045)'],
  [/fontFamily:\s*'-apple-system,\s*BlinkMacSystemFont,[^']*'/g, "fontFamily: 'inherit'"],
  [/fontFamily:\s*'system-ui,\s*sans-serif'/g, "fontFamily: 'inherit'"],
];
for (const f of process.argv.slice(2)) {
  let s = fs.readFileSync(f, 'utf8');
  for (const [re, to] of MAP) s = s.replace(re, to);
  fs.writeFileSync(f, s);
  console.log('rethemed', f);
}
```

- [ ] **Step 2: run it**

  `node .superpowers/retheme.mjs src/components/tabs/LiveView.jsx src/components/tabs/LiveCharts.jsx src/components/tabs/MapView.jsx src/components/tabs/FaultHistory.jsx src/components/masters/CustomerMaster.jsx src/components/masters/VehicleMaster.jsx`

- [ ] **Step 3: put the masters in the shell.** In both master files:
  - Replace `import Header from '../Header';` and `import FooterFixed from '../Footer';` with `import AppShell from '../../ui/AppShell';`.
  - Replace the block that runs from the outer `<div style={{ minHeight:'100vh', …` line through `<Header user={user} onLogout={onLogout} />` (the outer div, the `<style>` tag and the two `position:'fixed'` decoration divs) with `<AppShell user={user} onLogout={onLogout}>`.
  - Delete the `<FooterFixed />` line.
  - Replace the outer closing `</div>` (the last one before `);` of the component's return) with `</AppShell>`.
  - Delete the `bg:` key from `T` if it's now unused.

- [ ] **Step 4: review the diff.** Run `git diff --stat` and skim `git diff`. Only colour and font values and the shell lines should change; logic must not.

- [ ] **Step 5: lint and build.** `npm run lint && npm run build` should pass.

- [ ] **Step 6: commit.** `git commit -am "Re-colour detail tabs and masters to Aurora; masters use AppShell"`

---

## Task 15 (FE): login page and error screen

**Files:** replace `src/components/LoginModal.jsx`; modify `ErrorBoundary.render` in `src/App.jsx`.

```jsx
// src/components/LoginModal.jsx
import { lazy, Suspense, useState } from 'react';
import { Eye, EyeOff, ArrowRight } from 'lucide-react';
import api from '../api';
import { useW } from '../hooks';
import ErrorBanner from '../ui/ErrorBanner';
import Footer from './Footer';

const Vehicle3D = lazy(() => import('./vehicle3d/Vehicle3D'));

export default function LoginModal({ onLogin }) {
  const wide = useW() >= 900;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;
    if (!email || !password) { setError('Please enter your email and password.'); return; }
    setError(''); setLoading(true);
    try {
      const res = await api.post('/api/auth/login', { email, password });
      onLogin(res.data.user);
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid credentials. Please try again.');
    } finally { setLoading(false); }
  }

  return (
    <>
      <div className="login">
        {wide && (
          <div className="login-show">
            <span className="wordmark" style={{ fontSize: 36 }}>VeloConnect</span>
            <p className="login-tag">Live telemetry, faults and location for every three-wheeler in your fleet.</p>
            <div className="login-stage">
              <Suspense fallback={<div className="center"><div className="spinner" /></div>}>
                <Vehicle3D soc={86} speed={14} motorTemp={45} showcase />
              </Suspense>
            </div>
          </div>
        )}
        <form className="glass login-card" onSubmit={handleSubmit} noValidate>
          {!wide && <span className="wordmark" style={{ display: 'block', marginBottom: 18 }}>VeloConnect</span>}
          <p className="eyebrow">Secure vehicle portal</p>
          <h2>Sign in</h2>
          <p className="sub" style={{ margin: '0 0 22px' }}>Use the account your fleet administrator gave you.</p>
          <div className="field">
            <label htmlFor="email">Email address</label>
            <input id="email" className="input" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="pw">
              <input id="password" className="input" type={showPw ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
              <button type="button" aria-label={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw(p => !p)}>{showPw ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
          </div>
          {error && <div style={{ marginBottom: 14 }}><ErrorBanner message={error} /></div>}
          <button className="btn btn-primary" type="submit" disabled={loading} style={{ width: '100%', justifyContent: 'center', padding: 12 }}>
            {loading ? 'Signing in…' : <>Sign in <ArrowRight size={15} /></>}
          </button>
        </form>
      </div>
      <Footer />
    </>
  );
}
```

ErrorBoundary: in `src/App.jsx`, replace the whole `return ( … )` of `ErrorBoundary.render()` (after the `const isDev` line) with:

```jsx
    return (
      <div className="center" style={{ minHeight: '100vh' }}>
        <div className="glass" style={{ maxWidth: 520, width: '100%', padding: '32px 28px', textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 800, color: 'var(--bad)' }}>Something went wrong</h2>
          <p className="sub" style={{ margin: '0 0 20px', fontSize: 13, lineHeight: 1.5 }}>
            An unexpected error occurred. Please reload the page or contact support if the problem persists.
          </p>
          {isDev && <pre style={{ margin: '0 0 20px', padding: '12px 14px', borderRadius: 10, textAlign: 'left', background: 'rgba(0,0,0,.35)', fontSize: 11, color: 'var(--bad)', whiteSpace: 'pre-wrap', wordBreak: 'break-all', maxHeight: 160, overflowY: 'auto' }}>{msg}</pre>}
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload page</button>
        </div>
      </div>
    );
```

- [ ] **Step 1: apply both changes.**
- [ ] **Step 2: lint and build.** `npm run lint && npm run build` should pass.
- [ ] **Step 3: commit.** `git commit -am "Aurora login with 3D showcase; restyled error screen"`

---

## Task 16 (FE): cleanup, Tailwind removal, docs

- [ ] **Step 1: delete the header.** `git rm src/components/Header.jsx`. Before that, confirm nothing imports it: `grep -rn "Header'" src` should return nothing.

- [ ] **Step 2: remove unused assets.** If `grep -rn VeloConnectwb src` is empty, run `git rm src/assets/VeloConnectwb.png`.

- [ ] **Step 3: check for leftover Tailwind classes.**

  `grep -rnE "className=\"[^\"]*\b(flex|px-|py-|text-|bg-|rounded|border-|h-\[|w-\[)" src`

  It should return nothing; only Aurora classes remain.

- [ ] **Step 4: remove Tailwind**
  - `git rm tailwind.config.js postcss.config.js`
  - `npm uninstall tailwindcss autoprefixer postcss` (add `--legacy-peer-deps` if needed)
  - Set `src/index.css` to the single line `@import 'leaflet/dist/leaflet.css';`.
  - Remove the now-redundant `import 'leaflet/dist/leaflet.css';` from `MapView.jsx` only if lint flags it. Keeping it is harmless.

- [ ] **Step 5: update the README.** In `README.md`, add a short "Design system" section:
  - tokens live in `src/theme/tokens.css` and classes in `src/theme/ui.css`;
  - components live in `src/ui/`;
  - thresholds live in `src/ui/status.js`;
  - add `npm test` (Vitest) to the commands list.

- [ ] **Step 6: verify everything.**
  - FE: `npm run lint` (0 errors), `npm test`, `npm run build`. Confirm `WebGLRenderer` appears only in the lazy chunk.
  - BE: `npx jest --runInBand` passes.

- [ ] **Step 7: commit.** `git add -A && git commit -m "Remove Header and Tailwind; document the design system"`

---

## Task 17: manual check (controller)

Run `npm run dev` against a reachable backend, or check only the visuals if none is available. At widths of 1440, 1024 and 390 px, check:

- **Login:** the 3D model rotates (wide screens only) and signing in works.
- **Admin dashboard:**
  - the tiles, filter chips (including "Needs attention"), search and paging work;
  - the map shows markers, or the empty state when backend Task 1 isn't deployed;
  - "Needs attention" items open the right vehicle.
- **Vehicle page:**
  - the hero 3D model responds to hover and pauses off-screen;
  - all five tabs work for an admin and two for a customer;
  - `?tab=` survives a reload;
  - the Overview cards fill as packets arrive.
- **Masters:** create and edit modals still work.
- **Logout** returns to the login page.

Report anything that is broken. Do not push or merge without the user's go-ahead.

---

## Task 18 (FE): demo vehicle with simulated telemetry (run after Task 13, before Task 14)

**Goal:** one demo vehicle, `DEMO-3W-001`, appears in the admin fleet list. It drives a loop around Connaught Place, Delhi, with realistic mock data, for showcases and presentations.

**How it works:**
- Everything is client-side, so there are no backend or database changes and no API calls for the demo.
- It is on by default. Setting `VITE_DEMO_VEHICLE=false` hides it.
- Customers never see it in their list.

**Files:**
- Create: `src/demo/demoVehicle.js`, `src/demo/demoVehicle.test.js`
- Modify: `src/api.js`, `src/hooks.js`, `src/components/fleet/useFleet.js`, `src/components/fleet/FleetDashboard.jsx`, `src/components/VehicleDetails.jsx`, `src/components/vehicle/VehicleHero.jsx`, `.env.example`, `README.md`

**Simulation:** it is a pure function of the time, so every tab, chart and reload agrees.
- **Lap:** one 15-minute loop of an ellipse.
- **Speed:** stops for 40 s every 5 min, otherwise 12–36 km/h.
- **Battery:** drains from 92% to 18% over 3 h, then charges back over 30 min.
- **Motor temperature:** follows speed.
- **Fault:** a `MOTOR_OVER_TEMP` fault is active for 60 s in every 20-minute cycle; the motor reads 92 °C during it.
- **Odometer:** 12,480 km plus 20 km for every hour since local midnight.

- [ ] **Step 1: write the failing test** in `src/demo/demoVehicle.test.js`

```js
import { describe, it, expect } from 'vitest';
import { DEMO_ID, isDemo, demoPacket, demoRow, demoResponse } from './demoVehicle';

const T = Date.parse('2026-12-21T06:35:00Z'); // 5-min aligned, not on a fault boundary

describe('demo vehicle', () => {
  it('identifies the demo id', () => {
    expect(isDemo(DEMO_ID)).toBe(true);
    expect(isDemo('KA01')).toBe(false);
  });
  it('packets are deterministic and complete', () => {
    const p = demoPacket(T);
    expect(demoPacket(T)).toEqual(p);
    expect(Object.keys(p)).toEqual(expect.arrayContaining(['recorded_at', 'battery', 'motor', 'general', 'location']));
    expect(p.battery.soc).toBeGreaterThanOrEqual(18);
    expect(p.battery.soc).toBeLessThanOrEqual(92);
    expect(Math.abs(p.location.latitude - 28.6315)).toBeLessThan(0.02);
  });
  it('stops, then raises a fault once per 20-minute cycle', () => {
    const cycle = Math.floor(T / 1_200_000) * 1_200_000;
    expect(demoPacket(cycle + 610_000).general.faults).toEqual(['MOTOR_OVER_TEMP']);
    expect(demoPacket(cycle + 610_000).motor.motor_temp).toBe(92);
    expect(demoPacket(cycle + 700_000).general.faults).toBe(null);
    const lap = Math.floor(T / 300_000) * 300_000;
    expect(demoPacket(lap + 10_000).general.speed).toBe(0);
  });
  it('row has fleet fields', () => {
    expect(demoRow(T)).toMatchObject({ vehicle_no: DEMO_ID, make: 'Demo', last_seen: new Date(T).toISOString() });
  });
  it('answers the vehicle API', () => {
    const base = `/api/vehicles/${DEMO_ID}`;
    expect(demoResponse(`${base}/live`, {}, T).recorded_at).toBe(new Date(T).toISOString());
    const from = new Date(T - 3_600_000).toISOString();
    expect(demoResponse(`${base}/analytics`, { from, interval: '5 minutes' }, T)).toHaveLength(12);
    expect(demoResponse(`${base}/location`, { from, limit: 50 }, T)).toHaveLength(50);
    const fe = demoResponse(`${base}/fault-events`, { from: new Date(T - 86_400_000).toISOString(), limit: 5 }, T);
    expect(fe.total).toBe(72);
    expect(fe.events).toHaveLength(5);
    expect(Date.parse(fe.events[0].activated_at)).toBeGreaterThan(Date.parse(fe.events[1].activated_at));
    expect(demoResponse(`${base}/faults`, {}, T)).toEqual([]);
    expect(demoResponse(`${base}/unknown`, {}, T)).toBe(null);
  });
});
```

- [ ] **Step 2: check that it fails.** Run `npm test`.

- [ ] **Step 3: implement `src/demo/demoVehicle.js`**

```js
/* One simulated vehicle for showcases. Pure functions of time, so every
   screen (hero, Overview, detail tabs) agrees. Disable with VITE_DEMO_VEHICLE=false. */
export const DEMO_ID = 'DEMO-3W-001';
export const DEMO_ENABLED = import.meta.env.VITE_DEMO_VEHICLE !== 'false';
export const isDemo = id => id === DEMO_ID;

const CENTER = [28.6315, 77.2167];           // Connaught Place, New Delhi
const r1 = v => Math.round(v * 10) / 10;
const r3 = v => Math.round(v * 1000) / 1000;
const r6 = v => Math.round(v * 1e6) / 1e6;
const INTERVAL_SECONDS = { '1 minute': 60, '5 minutes': 300, '15 minutes': 900, '1 hour': 3600, '1 day': 86400 };

const speedAt = s => (s % 300 < 40 ? 0 : r1(24 + 12 * Math.sin((2 * Math.PI * s) / 120)));
const faultAt = s => s % 1200 >= 600 && s % 1200 < 660;
function socAt(s) {
  const c = s % 12600;                       // 3 h drain + 30 min charge
  return c < 10800 ? { soc: 92 - (74 * c) / 10800, charging: false } : { soc: 18 + (74 * (c - 10800)) / 1800, charging: true };
}
function odoAt(t) {
  const d = new Date(t); d.setHours(0, 0, 0, 0);
  return 12480 + ((t - d.getTime()) / 3_600_000) * 20;
}

export function demoPacket(t = Date.now()) {
  const s = t / 1000;
  const speed = speedAt(s);
  const { soc, charging } = socAt(s);
  const fault = faultAt(s);
  const ang = (2 * Math.PI * (s % 900)) / 900;
  const motorTemp = fault ? 92 : r1(45 + 0.8 * speed + 10 * Math.sin(s / 600));
  const cell = 3.2 + 0.0045 * soc;
  return {
    recorded_at: new Date(t).toISOString(), is_live: true, status: 'live', age_seconds: 0,
    battery: {
      soc: r1(soc), current: charging ? 15 : speed ? r1(-(8 + speed * 0.6)) : -0.5,
      max_cell_voltage: r3(cell + 0.009), min_cell_voltage: r3(cell - 0.009),
      max_cell_temp: r1(31 + speed / 12), min_cell_temp: r1(29 + speed / 14),
      available_energy: Math.round(soc * 72), drive_current_limit: 120, regen_current_limit: 40,
    },
    motor: { controller_temp: r1(motorTemp - 8), motor_temp: motorTemp, rpm: Math.round(speed * 82), rms_current: r1(speed * 1.4), capacitor_voltage: r1(48 + soc * 0.06) },
    general: { faults: fault ? ['MOTOR_OVER_TEMP'] : null, throttle: speed ? Math.round(30 + speed) : 0, brake: speed ? 0 : 100, speed, odometer: r1(odoAt(t)) },
    location: { latitude: r6(CENTER[0] + 0.012 * Math.sin(ang)), longitude: r6(CENTER[1] + 0.016 * Math.cos(ang)) },
  };
}

export function demoRow(t = Date.now()) {
  const p = demoPacket(t);
  return {
    vehicle_no: DEMO_ID, make: 'Demo', model: 'E-Rickshaw (simulated)', company_name: 'Demo fleet', date_of_deployment: null,
    last_seen: p.recorded_at, soc: p.battery.soc, speed: p.general.speed, faults: p.general.faults,
    latitude: p.location.latitude, longitude: p.location.longitude, is_live: true, status: 'live', age_seconds: 0,
  };
}

function analytics(from, to, interval) {
  const step = (INTERVAL_SECONDS[interval] || 300) * 1000;
  const rows = [];
  for (let b = Math.floor(from / step) * step; b < to && rows.length < 2000; b += step) {
    const p = demoPacket(Math.min(b + step / 2, to));
    rows.push({
      time_bucket: new Date(b).toISOString(), soc: p.battery.soc, battery_current: p.battery.current,
      max_cell_voltage: p.battery.max_cell_voltage, min_cell_voltage: p.battery.min_cell_voltage,
      max_cell_temp: p.battery.max_cell_temp, min_cell_temp: p.battery.min_cell_temp,
      controller_temp: p.motor.controller_temp, motor_temp: p.motor.motor_temp, motor_rpm: p.motor.rpm,
      rms_current: p.motor.rms_current, speed: p.general.speed, odometer: p.general.odometer,
    });
  }
  return rows;
}

function location(from, to, limit) {
  const n = Math.min(Math.max(parseInt(limit, 10) || 500, 1), 5000);
  const start = Math.max(from, to - (n - 1) * 10_000);
  const out = [];
  for (let t = start; t <= to && out.length < n; t += 10_000) {
    const p = demoPacket(t);
    out.push({ recorded_at: p.recorded_at, latitude: p.location.latitude, longitude: p.location.longitude, speed: p.general.speed });
  }
  return out;
}

function faultEvents(from, to, limit, offset) {
  const events = [];
  for (let c = Math.floor(to / 1_200_000) * 1_200_000; c + 600_000 >= from; c -= 1_200_000) {
    const a = c + 600_000, d = a + 60_000;
    if (a > to || a < from) continue;
    const pa = demoPacket(a), active = d > to;
    events.push({
      fault_event_id: `demo-${a}`, fault_code: 'MOTOR_OVER_TEMP',
      activated_at: new Date(a).toISOString(), deactivated_at: active ? null : new Date(d).toISOString(),
      duration_seconds: active ? null : 60, is_active: active,
      speed_at_activation: pa.general.speed, soc_at_activation: pa.battery.soc,
      speed_at_deactivation: active ? null : demoPacket(d).general.speed, soc_at_deactivation: active ? null : demoPacket(d).battery.soc,
    });
  }
  const lim = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500), off = Math.max(parseInt(offset, 10) || 0, 0);
  return { events: events.slice(off, off + lim), total: events.length, limit: lim, offset: off };
}

/* Response body for a GET on /api/vehicles/DEMO-3W-001/<kind>, or null if unknown. */
export function demoResponse(url, params = {}, now = Date.now()) {
  const kind = url.match(/\/api\/vehicles\/[^/]+\/([a-z-]+)/)?.[1];
  const to = params.to ? Date.parse(params.to) : now;
  const fromOr = ms => (params.from ? Date.parse(params.from) : to - ms);
  switch (kind) {
    case 'live': return demoPacket(now);
    case 'analytics': return analytics(fromOr(86_400_000), to, params.interval);
    case 'location': return location(fromOr(86_400_000), to, params.limit);
    case 'fault-events': return faultEvents(fromOr(30 * 86_400_000), to, params.limit, params.offset);
    case 'faults': return [];
    default: return null;
  }
}

export const isDemoUrl = url => typeof url === 'string' && url.includes(`/api/vehicles/${DEMO_ID}/`);

/* axios adapter: answers demo URLs locally, never touching the network. */
export async function demoAdapter(config) {
  const data = demoResponse(config.url, config.params || {});
  if (data === null) {
    const err = new Error('Not found');
    err.response = { status: 404, data: { error: 'Not found' } };
    throw err;
  }
  return { data, status: 200, statusText: 'OK', headers: {}, config, request: {} };
}
```

  The fault-events test expects 72 events: 24 h ÷ 20 min = 72 cycles, each with one activation inside the window. If an edge cycle makes it 71 or 73, fix the loop bounds, not the expectation, so that exactly one event per whole cycle in `[from, to]` is counted.

- [ ] **Step 4: wire it in**
  - **`src/api.js`:** import `{ DEMO_ENABLED, isDemoUrl, demoAdapter }` from `./demo/demoVehicle`. Register this request interceptor **before** the existing response interceptor:

    ```js
    api.interceptors.request.use(config => {
      if (DEMO_ENABLED && isDemoUrl(config.url)) config.adapter = demoAdapter;
      return config;
    });
    ```

  - **`src/hooks.js`, `useVehicleStream`:** import `{ DEMO_ENABLED, isDemo, demoPacket }` from `./demo/demoVehicle`. Inside the effect, right after `const emit = …`, add:

    ```js
    if (DEMO_ENABLED && isDemo(vehicleId)) {
      setConnected(true);
      emit(demoPacket());
      const tick = setInterval(() => emit(demoPacket()), 1_000);
      return () => { dead = true; clearInterval(tick); setConnected(false); };
    }
    ```

  - **`src/components/fleet/useFleet.js`:**
    - Change the signature to `useFleet(endpoint, onLogout, includeDemo = false)`.
    - After `const list = await fetchAllPages(endpoint);`, use `setVehicles(includeDemo && DEMO_ENABLED ? [demoRow(), ...list] : list);`.
    - Add `includeDemo` to the `useCallback` deps.
    - Import `{ DEMO_ENABLED, demoRow }` from `../../demo/demoVehicle`.
  - **`FleetDashboard.jsx`:** pass `isAdmin` as the third argument to `useFleet`.
  - **`VehicleDetails.jsx`:**
    - Import `{ isDemo, demoRow, DEMO_ENABLED }`.
    - In the `useState` initialiser for `vehicle`, return `demoRow()` first when `DEMO_ENABLED && isDemo(id)`.
    - In the lookup effect, early-return when `vehicle?.vehicle_no === id || (DEMO_ENABLED && isDemo(id))`. If the id is the demo but `vehicle` is for another id, `setVehicle(demoRow())` before returning.
  - **`VehicleHero.jsx`:** after the live tag, add `{isDemo(id) && <span className="tag" style={{ color: COLORS.accent }}>Demo · simulated data</span>}`, importing `isDemo`.
  - **`.env.example`:** add `# Set to false to hide the simulated demo vehicle (DEMO-3W-001)` and `VITE_DEMO_VEHICLE=true`.
  - **README:** add one line under "Design system" describing the demo vehicle and the flag.

- [ ] **Step 5: verify and commit**
  - `npm run lint && npm test && npm run build` should all pass.
  - Commit: `git add -A && git commit -m "Add simulated demo vehicle DEMO-3W-001 for showcases"`.
  - Manual check: as an admin, DEMO-3W-001 sits first in the table, on the map and (every 20 min) in Needs attention. Its page shows a moving hero, live sparklines, the route, a fault timeline, a Today card and all detail tabs, with no network calls to `/api/vehicles/DEMO-3W-001/*` in DevTools.
