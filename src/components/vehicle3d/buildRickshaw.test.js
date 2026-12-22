import { describe, it, expect } from 'vitest';
import { buildRickshaw } from './buildRickshaw';
import { partColors } from './partColors';
import { COLORS } from '../../ui/status';

describe('rickshaw model', () => {
  it('has a battery, a motor, three wheels and the body tagged for hover', () => {
    const m = buildRickshaw();
    expect(m.parts.battery.userData.part).toBe('battery');
    expect(m.parts.motor.userData.part).toBe('motor');
    expect(m.parts.wheels).toHaveLength(3);
    const tagged = [];
    m.group.traverse(o => { if (o.userData.part) tagged.push(o.userData.part); });
    expect(new Set(tagged)).toEqual(new Set(['battery', 'motor', 'wheel', 'body']));
    m.dispose();
  });
  it('stays within the triangle and draw-call budget', () => {
    const m = buildRickshaw();
    let tris = 0, meshes = 0;
    m.group.traverse(o => {
      if (!o.isMesh) return;
      meshes++;
      const g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    });
    expect(tris).toBeLessThan(60000);
    expect(meshes).toBeLessThan(40);
    m.dispose();
  });
  it('partColors', () => {
    expect(partColors({ soc: 80, motorTemp: 40, hasFault: false })).toEqual({ battery: COLORS.ok, motor: null });
    expect(partColors({ soc: 30, motorTemp: 80, hasFault: false })).toEqual({ battery: COLORS.warn, motor: COLORS.warn });
    expect(partColors({ soc: 10, motorTemp: 40, hasFault: true })).toEqual({ battery: COLORS.bad, motor: COLORS.bad });
    expect(partColors({ soc: null, motorTemp: null, hasFault: false })).toEqual({ battery: COLORS.off, motor: null });
  });
});
