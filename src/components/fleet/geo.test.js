import { it, expect } from 'vitest';
import { vehiclePoint } from './geo';

it('vehiclePoint', () => {
  expect(vehiclePoint({ latitude: '12.97', longitude: '77.59' })).toEqual([12.97, 77.59]);
  expect(vehiclePoint({ latitude: null, longitude: null })).toBe(null);
  expect(vehiclePoint({ latitude: 0, longitude: 0 })).toBe(null);
  expect(vehiclePoint({ latitude: 95, longitude: 10 })).toBe(null);
  expect(vehiclePoint({})).toBe(null);
});
