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
