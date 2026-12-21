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
