// vehicleState.js — pure rules behind the live 3D model (no three.js, no DOM).
import { prettyCode } from '../faults/faultsModel';
import { toNum } from '../../ui/status';

/* 3.75-12 tyre: 12" rim + 95 mm sidewall ≈ 0.25 m rolling radius. */
export const WHEEL_RADIUS = 0.25;

/* Rolling wheel angular velocity in rad/s; 0 when stopped, offline or unknown. */
export function wheelAngularSpeed(speedKmh, radius = WHEEL_RADIUS) {
  const v = toNum(speedKmh);
  if (v === null || v <= 0 || !(radius > 0)) return 0;
  return v / 3.6 / radius;
}

/* Which model part a fault code belongs to: motor, battery, or the whole body. */
export function faultPart(code) {
  const c = String(code ?? '').trim().toUpperCase();
  if (/^(MOTOR|CONTROLLER|MCU)[_\s]/.test(c)) return 'motor';
  if (/^(BMS|BATT|CELL)/.test(c)) return 'battery';
  return 'body';
}

/* Fault codes grouped by part, in first-seen order: { motor: [...], body: [...] }. */
export function faultsByPart(codes = []) {
  const out = {};
  for (const code of codes) {
    if (!code) continue;
    (out[faultPart(code)] ||= []).push(code);
  }
  return out;
}

/* Overlay text for one part's faults, e.g. "Motor over-temperature · 92 °C". */
export function faultLabel(codes = [], { motorTemp, soc } = {}) {
  if (!codes.length) return '';
  const code = String(codes[0]).toUpperCase();
  let text = prettyCode(codes[0]);
  const t = toNum(motorTemp), s = toNum(soc);
  if (code.startsWith('MOTOR') && code.includes('TEMP') && t !== null) text += ` · ${Math.round(t)} °C`;
  else if (faultPart(code) === 'battery' && (code.includes('LOW') || code.includes('SOC')) && s !== null) text += ` · ${Math.round(s)}%`;
  if (codes.length > 1) text += ` · +${codes.length - 1} more`;
  return text;
}

export const TAB_LABELS = { overview: 'Overview', battery: 'Battery & Motor', charts: 'Charts', map: 'Map & Trips', faults: 'Faults' };

/* The vehicle tab a clicked part opens. A part that is showing a fault opens Faults.
   `allowed` (tab ids the user can see) falls back to Overview when needed. */
export function partTab(part, { faulted = false, allowed } = {}) {
  if (!part) return null;
  let tab = faulted ? 'faults' : part === 'battery' || part === 'motor' ? 'battery' : 'overview';
  if (allowed && !allowed.includes(tab)) tab = allowed.includes('battery') && (part === 'battery' || part === 'motor') ? 'battery' : 'overview';
  return tab;
}

/* Lamps run fully from 19:00 to 06:00 local time (dim daytime running light otherwise). */
export function lampsOn(date = new Date()) {
  const h = date.getHours();
  return h >= 19 || h < 6;
}

/* Battery current above 0.5 A means the pack is charging. */
export function isCharging(current) {
  const c = toNum(current);
  return c !== null && c > 0.5;
}
