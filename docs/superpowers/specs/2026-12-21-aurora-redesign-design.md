# Velo Connect "Aurora Glass" redesign: design

Date: 2026-12-21
Status: approved in brainstorming, awaiting spec review

## Goal

Make the web dashboard look creative and professional with one consistent visual system. Add three features that make the main screens more useful: a fleet map, a "Needs attention" panel, and a vehicle Overview tab with a live 3D e-rickshaw.

Mockups (local only, `.superpowers/` is git-ignored): `full-dashboard.html`, `more-directions.html` (direction D), `vehicle-screen.html`, `vehicle-3d-v2.html`.

## Decisions made

| Topic | Decision |
|---|---|
| Visual direction | **D · Aurora Glass**: deep navy `#070b18`, soft cyan/green radial glows, frosted translucent cards, 16px radius, Plus Jakarta Sans |
| Accent colours | cyan `#22d3ee` (primary), green `#4ade80` (ok), amber `#fbbf24` (warn), rose `#fb7185` (bad), slate `#64748b` (offline) |
| New dashboard panels | Fleet map **and** Needs attention, on both admin and customer dashboards |
| Vehicle screen | New default **Overview** tab with a 3D hero; existing screens stay as tabs |
| 3D model | Ship the hand-built procedural e-rickshaw approved in `vehicle-3d-v2.html`. It has separate battery, motor and wheel parts and no licence risk. Swapping in a downloaded `.glb` later is out of scope. |
| Scope | Every screen: login, shell/navigation, admin dashboard, customer dashboard, vehicle details and all tabs, customer and vehicle masters, footer, error screen |

## 1. Design system

- **`src/theme/tokens.css`**: CSS variables for colours, radius, spacing, shadows, the glass surface and the page background glows. Imported once in `main.jsx`.
- **Font:** Plus Jakarta Sans 400/500/600/700/800, loaded in `index.html` with `<link rel="preconnect">`. It replaces the system font stack and the DM Serif injection in `Header.jsx`. Numbers use `font-variant-numeric: tabular-nums`.
- **`src/ui/`** holds small presentational components. Each takes props and holds no data fetching:
  - `GlassCard` (title, optional action/subtitle slot)
  - `StatTile` (label, value, total → percent bar, accent)
  - `StatusBadge` (online / idle / offline / fault)
  - `Button` (primary / ghost)
  - `Tabs`
  - `SocBar`
  - `Sparkline` (SVG polyline, no Recharts)
  - `EmptyState`
  - `ErrorBanner` (with Retry)
- **`src/ui/status.js`**: the one place for thresholds and status colours:
  - `socLevel(soc)` returns `ok` above 50, `warn` from 20 to 50, `bad` below 20.
  - `tempLevel(motorTemp)` returns `ok` below 70 °C, `warn` from 70 to 90 °C, `bad` above 90 °C.
  - `statusColor(status)` maps a status to its colour.
- **Styling approach:** the new components use CSS classes from the stylesheets `tokens.css` and `ui.css`, replacing the large inline `style={{…}}` objects and `onMouseEnter` hover hacks. When the last Tailwind class is gone (today only `Header.jsx` uses it), remove Tailwind, `tailwind.config.js` and the PostCSS config.

## 2. App shell

- **`src/ui/AppShell.jsx`** replaces `Header.jsx`. It has:
  - a left sidebar 220px wide with the "VeloConnect" gradient wordmark;
  - nav links by role, the same as today: admin gets Fleet Overview, Customers and Vehicles; customer gets My Vehicles;
  - the user name and Log out at the bottom.
- **Narrow screens:** below 900px the sidebar becomes a slide-in drawer opened from a top bar with a menu button, matching today's hamburger behaviour.
- **Footer:** `Footer.jsx` is restyled as a single muted line ("Powered by Intute.ai" plus the logo) at the bottom of the content.

## 3. Admin and customer dashboards

The layout follows `more-directions.html` direction D:

- **Page header:** eyebrow ("Velo Connect · Admin"), title, live dot, search and Refresh.
- **Four StatTiles:** Total, Online, Idle, Offline. These are the existing numbers.
- **Two-column body.** The left column is 1fr; the right column is 340px and stacks under the left column below 1100px.
  - **Left: Vehicles table.** Columns: vehicle ID + make/model, customer, battery (SocBar), last seen, status. Filter chips above it (All, Online, Idle, Offline, Needs attention) filter the already-loaded list. Paging (10 per page) and search are kept, and a row click opens the vehicle as today.
  - **Right: `FleetMap`** (see 3a) **and `NeedsAttention`** (see 3b).
- **Customer dashboard:** `CustomerDashboard.jsx` gets the same layout with its own data (`/api/vehicles/my`) and no customer column.

### 3a. FleetMap

- **`src/components/fleet/FleetMap.jsx`**: react-leaflet with the CartoDB dark tiles already in use.
  - One `CircleMarker` per vehicle that has a location, coloured by status, or rose if it has an active fault.
  - The map fits its bounds to the markers once on first load, not on every refresh.
  - Clicking a marker shows a popup with the ID, battery and status and an "Open" link to the vehicle page.
  - If no vehicle has a location, it shows the `EmptyState` "No locations reported yet".
- **Data:** it uses the list the dashboard already loads, so no extra request. That list needs two new fields, `latitude` and `longitude` (see section 6).

### 3b. NeedsAttention

- **`src/components/fleet/attention.js`** exports a pure function `attentionItems(vehicles, now)`. It returns items sorted by severity, then by recency.
  - **critical:** an active fault (non-empty `faults`), or battery below 10%.
  - **warning:** battery from 10% to below 20%.
  - **info:** offline for more than 24 h (`last_seen` older than 24 h). Vehicles that have never reported are excluded.
  - Each item is `{ vehicleNo, severity, title, detail, since }`. A vehicle that matches several rules appears once, with its most severe rule.
- **`NeedsAttention.jsx`** shows the first 6 items. A "View all N" link applies the "Needs attention" filter chip to the table. When the list is empty it shows "All vehicles healthy".

## 4. Vehicle screen

`VehicleDetails.jsx` keeps its routing and its existing lookup and access logic. Only the layout changes.

- **Hero (`VehicleHero.jsx`).** Glass card, three columns:
  - **Left:** back button, vehicle ID, live badge ("Live · 2 s ago" or "Offline · last seen …"), customer and model tags, and stat boxes for battery, speed and odometer.
  - **Centre:** `<Vehicle3D>`.
  - **Right:** active fault count and a legend (Healthy / Warning / Critical).
  - **Below 900px:** the 3D column is hidden and the stats show as a row.
- **Tabs:** Overview (new, default) · Battery & Motor (today's `LiveView`) · Charts (`LiveCharts`) · Map & Trips (`MapView`) · Faults (`FaultHistory`). The selected tab stays in the URL (`?tab=`) so it survives a reload.

### 4a. Vehicle3D

- **`src/components/vehicle3d/Vehicle3D.jsx`**: loaded with `React.lazy`, so the Three.js code is a separate chunk downloaded only on the vehicle page.
  - It uses plain `three` (new dependency) and `OrbitControls`, ported from `vehicle-3d-v2.html`. The geometry lives in `buildRickshaw.js`, which returns `{ group, parts: { battery, motor, wheels } }`.
- **Props:** `{ soc, speed, motorTemp, hasFault }`.
  - The battery colour and glow follow `socLevel(soc)`.
  - The motor follows `tempLevel(motorTemp)`, or turns rose when `hasFault` is true.
  - Wheel spin follows `speed`.
  - Hovering a part shows a tooltip with its values.
- **Behaviour:**
  - auto-rotate is on by default; dragging rotates; zoom is off;
  - rendering pauses when the tab is hidden or the canvas is off-screen (IntersectionObserver);
  - auto-rotate and pulsing are disabled when `prefers-reduced-motion` is set;
  - if WebGL is unavailable, it renders a static SVG side view;
  - all geometries, materials and the renderer are disposed on unmount.

### 4b. Overview tab (`tabs/Overview.jsx`)

The grid follows `vehicle-screen.html`:

1. **Battery card:** SoC ring, battery current, available energy (Wh) and cell temperature range. The cell voltage spread is shown as a bar from min to max cell voltage, with a healthy/warning label.
2. **Drive card:** four mini gauges (speed, motor RPM, motor temp, throttle/brake), each with a Sparkline of the last 10 minutes. The data comes from a rolling buffer of live stream samples kept in the component, capped at 10 min and at most 600 points.
3. **Faults card:** the last 24 h of `/fault-events` as a list (active first) plus a 24 h timeline strip.
4. **Location card:** the live position plus "Today's route" toggle. It reuses the existing MapView map pieces in compact form.
5. **Today card.** Computed by a pure function `todaySummary(rows)` from `/analytics` between local midnight and now, in 5-minute buckets (an existing endpoint):
   - distance = max odometer − min odometer;
   - drive time = number of buckets with average speed above 1 km/h × 5 min;
   - average moving speed;
   - battery used = sum of SoC decreases between consecutive buckets;
   - faults today.
   - Energy (kWh) and efficiency from the mockup are **dropped**, because analytics has no energy column.

All cards use the existing `useVehicleStream` / `useLiveStatus` hooks. There are no new polling loops.

## 5. Login and remaining screens

- **Login (`LoginModal.jsx`):** split layout on a glow background. The left side has the Vehicle3D model at a slow showcase rotation with fixed healthy values, plus the wordmark and tagline. The right side has a glass card with the existing form; its logic is unchanged. Below 900px only the card is shown.
- **Masters (`CustomerMaster`, `VehicleMaster`):** restyled with the shell, GlassCard, the table style and Button. Their logic is unchanged, including the error and Retry handling.
- **Error screen (`ErrorBoundary` in `App.jsx`):** restyled as a GlassCard. The developer-only details stay hidden in production.

## 6. Backend change (Backend repo)

- **`/api/vehicles/admin-summary` and `/api/vehicles/my`:** add `latitude` and `longitude` from the latest row that has a non-null location, through a second `LEFT JOIN LATERAL` (`WHERE vehicle_no = vm.vehicle_no AND latitude IS NOT NULL ORDER BY recorded_at DESC LIMIT 1`).
  - The change only adds fields, so the mobile app and the current web app are unaffected.
- **Index check:** confirm that `live_values` has an index on `(vehicle_no, recorded_at)` before deploying. If it doesn't, ask the cloud engineer to add one.
- **Tests:** extend the Jest tests in `tests/vehicleRoutes.test.js` to check that both endpoints return `latitude`/`longitude`.

## 7. Errors and empty states

- Every card fetches or derives its data on its own. A failed fetch shows an `ErrorBanner` with Retry inside that card only; the rest of the page keeps working.
- A 401 still goes through the existing refresh/logout flow in `api.js`.
- Missing values show "—", never `NaN`, `undefined` or 0.

## 8. Testing and verification

- **Add Vitest** (dev dependency, `npm test`) for the pure functions: `attentionItems`, `todaySummary`, `socLevel` / `tempLevel`, and `buildRickshaw`. The `buildRickshaw` test checks that the battery, motor and three wheel parts exist.
- **Backend:** `npx jest --runInBand` passes, including the new location tests.
- **Frontend:** `npm run lint` shows 0 errors and `npm run build` passes. The build output must show Three.js in its own chunk, not in the main bundle.
- **Manual check:** use `npm run dev` against the backend to check every screen at 1440px, 1024px and 390px widths, for both an admin and a customer user.

## 9. Rollout

- Work on a `redesign-aurora` branch in Frontend (and in Backend for section 6). Merge after review.
- **Deploy order:** backend first, because it only adds fields; then frontend.
- The frontend tolerates missing `latitude`/`longitude` and shows the map empty state, so the order is not critical.

## Out of scope

- Loading a downloaded `.glb` model.
- A light theme.
- Energy/efficiency metrics.
- Trip detection.
- Changes to the mobile app.

## Addendum: demo vehicle

One simulated vehicle, `DEMO-3W-001`, is shown to admins for showcases.

- It drives a loop near Connaught Place, Delhi.
- Its battery drains and charges, its speed and stops vary, and its motor temperature follows speed.
- A motor over-temperature fault appears for 60 s every 20 min.
- It is generated entirely in the browser:
  - an axios adapter answers its `/live`, `/analytics`, `/location`, `/fault-events` and `/faults` requests;
  - `useVehicleStream` emits a packet every second.
- It needs no backend or database changes. It is on by default and turned off with `VITE_DEMO_VEHICLE=false`.
