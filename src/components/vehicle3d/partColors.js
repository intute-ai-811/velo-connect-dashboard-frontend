// partColors.js — part colours from live values. motor null = normal steel.
import { COLORS, socLevel, tempLevel } from '../../ui/status';

export function partColors({ soc, motorTemp, hasFault }) {
  const battery = COLORS[socLevel(soc) ?? 'off'];
  const level = hasFault ? 'bad' : tempLevel(motorTemp);
  return { battery, motor: level === 'warn' || level === 'bad' ? COLORS[level] : null };
}
