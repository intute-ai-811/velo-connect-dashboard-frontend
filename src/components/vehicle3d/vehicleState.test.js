import { describe, it, expect } from 'vitest';
import { wheelAngularSpeed, faultPart, faultsByPart, faultLabel, partTab, lampsOn, isCharging, WHEEL_RADIUS } from './vehicleState';

describe('vehicleState', () => {
  it('wheelAngularSpeed', () => {
    expect(wheelAngularSpeed(0)).toBe(0);
    expect(wheelAngularSpeed(null)).toBe(0);
    expect(wheelAngularSpeed(-5)).toBe(0);
    expect(wheelAngularSpeed('x')).toBe(0);
    expect(wheelAngularSpeed(18)).toBeCloseTo(5 / WHEEL_RADIUS);
    expect(wheelAngularSpeed(36, 0.5)).toBeCloseTo(20);
  });

  it('faultPart', () => {
    expect(faultPart('MOTOR_OVER_TEMP')).toBe('motor');
    expect(faultPart('controller_fault')).toBe('motor');
    expect(faultPart('BMS_COMM_LOSS')).toBe('battery');
    expect(faultPart('BATT_LOW')).toBe('battery');
    expect(faultPart('BATTERY_OVER_TEMP')).toBe('battery');
    expect(faultPart('OVER_VOLTAGE')).toBe('body');
    expect(faultPart(null)).toBe('body');
  });

  it('faultsByPart groups codes', () => {
    expect(faultsByPart(['MOTOR_OVER_TEMP', 'BMS_COMM_LOSS', 'OVER_CURRENT', 'MOTOR_STALL'])).toEqual({
      motor: ['MOTOR_OVER_TEMP', 'MOTOR_STALL'], battery: ['BMS_COMM_LOSS'], body: ['OVER_CURRENT'],
    });
    expect(faultsByPart([])).toEqual({});
  });

  it('faultLabel', () => {
    expect(faultLabel(['MOTOR_OVER_TEMP'], { motorTemp: 92.4 })).toBe('Motor over-temperature · 92 °C');
    expect(faultLabel(['MOTOR_OVER_TEMP'], {})).toBe('Motor over-temperature');
    expect(faultLabel(['BATTERY_LOW'], { soc: 12 })).toBe('Battery low · 12%');
    expect(faultLabel(['OVER_CURRENT', 'UNDER_VOLTAGE'])).toBe('Over-current · +1 more');
    expect(faultLabel([])).toBe('');
  });

  it('partTab', () => {
    expect(partTab('battery')).toBe('battery');
    expect(partTab('motor')).toBe('battery');
    expect(partTab('wheel')).toBe('overview');
    expect(partTab('body')).toBe('overview');
    expect(partTab('motor', { faulted: true })).toBe('faults');
    expect(partTab(null)).toBe(null);
    expect(partTab('motor', { faulted: true, allowed: ['overview', 'battery'] })).toBe('battery');
    expect(partTab('body', { faulted: true, allowed: ['overview', 'battery'] })).toBe('overview');
  });

  it('lampsOn after 19:00 and before 06:00', () => {
    const at = h => new Date(2026, 0, 1, h, 30);
    expect(lampsOn(at(19))).toBe(true);
    expect(lampsOn(at(23))).toBe(true);
    expect(lampsOn(at(5))).toBe(true);
    expect(lampsOn(at(6))).toBe(false);
    expect(lampsOn(at(12))).toBe(false);
    expect(lampsOn(at(18))).toBe(false);
  });

  it('isCharging', () => {
    expect(isCharging(15)).toBe(true);
    expect(isCharging(0.5)).toBe(false);
    expect(isCharging(-8)).toBe(false);
    expect(isCharging(null)).toBe(false);
  });
});
