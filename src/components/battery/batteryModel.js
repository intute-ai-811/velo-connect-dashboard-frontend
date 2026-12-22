/* Pure helpers for the Battery & Motor tab: raw telemetry in, plain-language meaning out. */
import { toNum, socLevel, tempLevel } from '../../ui/status';

export const SPREAD_LIMIT_MV = 50;
export const TEMP_WARN = 70;
export const TEMP_CRIT = 90;
export const TEMP_SCALE_MAX = 120;
export const SPREAD_SCALE_MV = 100;

/* Battery current: negative = discharging (driving), positive = charging. */
export function currentMeaning(amps) {
  const a = toNum(amps);
  if (a === null) return { kind: 'unknown', label: 'No data', text: '—' };
  const rounded = Math.round(a);
  if (Math.abs(a) < 0.5) return { kind: 'idle', label: 'idle', text: '0 A · idle' };
  const sign = rounded < 0 ? '\u2212' : '+';
  const abs = Math.abs(rounded);
  return rounded < 0
    ? { kind: 'driving', label: 'driving', text: `${sign}${abs} A · driving` }
    : { kind: 'charging', label: 'charging', text: `${sign}${abs} A · charging` };
}

/* Wh → kWh, one decimal. */
export function whToKwh(wh) {
  const n = toNum(wh);
  return n === null ? null : Math.round(n / 100) / 10;
}

const SOC_LABEL = { ok: 'Good', warn: 'Low', bad: 'Critical' };
export function socStatus(soc) {
  const level = socLevel(soc);
  return level ? { level, label: SOC_LABEL[level] } : null;
}

const ZONE_LABEL = { ok: 'Normal', warn: 'Warning', bad: 'Critical' };
export function tempZone(t) {
  const level = tempLevel(t);
  return level ? { level, label: ZONE_LABEL[level] } : null;
}

/* Cell-voltage spread in mV with a balanced / unbalanced verdict. */
export function spreadStatus(max, min) {
  const a = toNum(max), b = toNum(min);
  if (a === null || b === null) return null;
  const mv = Math.max(0, Math.round((a - b) * 1000));
  const bad = mv > SPREAD_LIMIT_MV;
  return { mv, level: bad ? 'warn' : 'ok', label: bad ? 'Unbalanced' : 'Balanced' };
}

/* Position of a value on a 0..max scale, as a clamped 0–100 percentage. */
export function pctOf(value, max) {
  const n = toNum(value);
  if (n === null || !(max > 0)) return null;
  return Math.min(Math.max((n / max) * 100, 0), 100);
}
