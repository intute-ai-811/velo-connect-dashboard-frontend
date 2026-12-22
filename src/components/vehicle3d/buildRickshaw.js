// buildRickshaw.js — procedural Indian e-rickshaw ("toto"), modelled in metres
// (≈2.8 m long × 1.1 m wide × 1.85 m tall) and scaled up to scene units.
// Static pieces are merged per material, so the whole vehicle is ~25 draw calls.
// Live parts (battery, motor, three wheels, lamps) stay separate meshes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WHEEL_RADIUS } from './vehicleState';

export const MODEL_SCALE = 1.3; // scene units per metre (keeps the old camera framing)
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
/* Width factor of the front cowl at side-profile point (x, y). */
const cowlTaper = (x, y) => {
  const t = THREE.MathUtils.clamp((y - 0.45) / 0.6, 0, 1), u = THREE.MathUtils.clamp((x - 0.95) / 0.42, 0, 1);
  return (1 - 0.15 * t * t) * (1 - 0.32 * u * u);
};

/* Collects geometry per material and merges each set into a single mesh. */
function kit() {
  const sets = new Map();
  const o = new THREE.Object3D();
  return {
    add(geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], parent = null) {
      o.position.set(...p); o.rotation.set(...r); o.scale.set(...s); o.updateMatrix();
      geo.applyMatrix4(parent ? parent.clone().multiply(o.matrix) : o.matrix);
      let g = geo.index ? geo.toNonIndexed() : geo;
      if (g !== geo) geo.dispose();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      g.clearGroups();
      if (!sets.has(mat)) sets.set(mat, []);
      sets.get(mat).push(g);
    },
    meshes(part) {
      const out = [];
      for (const [mat, list] of sets) {
        const merged = mergeGeometries(list, false);
        list.forEach(g => g.dispose());
        const m = new THREE.Mesh(merged, mat);
        m.userData.part = part;
        m.castShadow = !mat.transparent; m.receiveShadow = true;
        out.push(m);
      }
      sets.clear();
      return out;
    },
  };
}

const rbox = (w, h, d, r = 0.02, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
const tube = (pts, r, seg = 20, radial = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, radial, false);
const cylZ = (r, len, seg = 16, open = false) => new THREE.CylinderGeometry(r, r, len, seg, 1, open).rotateX(Math.PI / 2);
/* Lathe profile [[radius, along], …] turned about an axis: 'x' (forward) or 'z' (sideways). */
const lathe = (pts, axis, seg = 20) => {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  return axis === 'x' ? g.rotateZ(-Math.PI / 2) : axis === '-z' ? g.rotateX(-Math.PI / 2) : g.rotateX(Math.PI / 2);
};
/* Annular arc (a mudguard / wheel arch) in the x-y plane, extruded `w` along z and centred. */
const arc = (r0, r1, a0, a1, w) => {
  const s = new THREE.Shape();
  s.absarc(0, 0, r1, a0, a1, false);
  s.absarc(0, 0, r0, a1, a0, true);
  return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 18 }).translate(0, 0, -w / 2);
};

export function buildRickshaw() {
  const root = new THREE.Group();
  const g = new THREE.Group();
  g.scale.setScalar(MODEL_SCALE);
  root.add(g);

  /* ---------- materials ---------- */
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xefebe1, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12 });
  const accent = new THREE.MeshPhysicalMaterial({ color: 0x19c3dc, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
  const canopy = new THREE.MeshPhysicalMaterial({ color: 0x0d5f50, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const tarp = new THREE.MeshStandardMaterial({ color: 0x0a4238, roughness: 0.9 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe6ebf2, metalness: 1, roughness: 0.16 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x2a3242, metalness: 0.55, roughness: 0.5 });
  const plastic = new THREE.MeshStandardMaterial({ color: 0x15191f, roughness: 0.62 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x131518, roughness: 0.93 });
  const alloy = new THREE.MeshStandardMaterial({ color: 0xbcc4cf, metalness: 0.85, roughness: 0.3 });
  const seat = new THREE.MeshPhysicalMaterial({ color: 0x6e2430, roughness: 0.72, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xd99aa5) });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xa8e6f5, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 1.6 });
  const headlight = new THREE.MeshStandardMaterial({ color: 0xfff8e6, emissive: 0xfff1c4, emissiveIntensity: 0.3, roughness: 0.15 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0xff2d2d, emissiveIntensity: 0.25, roughness: 0.25 });
  const indicator = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xf59e0b, emissiveIntensity: 0, roughness: 0.25 });
  const batteryMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 0.4, roughness: 0.5, metalness: 0.1 });
  const motorMat = new THREE.MeshStandardMaterial({ color: 0x5b6678, metalness: 0.7, roughness: 0.38 });

  const k = kit();

  /* ---------- chassis + floor ---------- */
  k.add(rbox(2.2, 0.04, 0.92, 0.015), plastic, [-0.27, 0.43, 0]);                      // floor pan / mat
  [-0.3, 0.3].forEach(z => k.add(rbox(2.3, 0.06, 0.05, 0.01), steel, [-0.27, 0.37, z]));  // chassis rails
  [-0.3, 0.3].forEach(z => k.add(tube([V(-1.22, 0.36, z), V(-0.92, 0.29, z), V(-0.62, 0.36, z)], 0.018, 12, 6), steel)); // leaf springs
  k.add(cylZ(0.028, 0.86), steel, [-0.92, 0.25, 0]);                                      // rear axle
  // side skirts (front of the rear arches, and behind them) with the cyan stripe
  [-1, 1].forEach(sd => {
    k.add(rbox(1.36, 0.12, 0.03, 0.012), paint, [0.06, 0.4, sd * 0.465]);
    k.add(rbox(1.36, 0.022, 0.012, 0.005), accent, [0.06, 0.43, sd * 0.483]);
    k.add(rbox(0.16, 0.12, 0.03, 0.012), paint, [-1.3, 0.4, sd * 0.465]);
    // footstep below the passenger entry
    k.add(rbox(0.3, 0.022, 0.12, 0.008), steel, [-0.42, 0.29, sd * 0.53]);
    [-0.53, -0.31].forEach(x => k.add(rbox(0.025, 0.1, 0.02, 0.006), steel, [x, 0.33, sd * 0.49]));
  });
  k.add(tube([V(-1.43, 0.4, -0.46), V(-1.46, 0.4, 0), V(-1.43, 0.4, 0.46)], 0.02, 12, 8), chrome); // rear bumper bar

  /* ---------- front cowl (side profile extruded across the width) ---------- */
  const cw = 0.72, fc = [1.08, WHEEL_RADIUS];
  const p = new THREE.Shape();
  p.moveTo(0.72, 0.45);
  p.lineTo(0.83, 0.45);
  p.absarc(fc[0], fc[1], 0.32, Math.PI - 0.68, 0.6, true);
  p.quadraticCurveTo(1.37, 0.62, 1.32, 0.88);
  p.quadraticCurveTo(1.28, 1.03, 1.12, 1.04);
  p.lineTo(0.94, 1.03);
  p.quadraticCurveTo(0.8, 1.0, 0.78, 0.72);
  p.lineTo(0.72, 0.45);
  const cowl = new THREE.ExtrudeGeometry(p, { depth: cw, curveSegments: 14, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.035, bevelSegments: 3 });
  cowl.translate(0, 0, -cw / 2);
  { // taper: narrower towards the dash and the nose, so the front reads rounded, not boxy
    const pos = cowl.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setZ(i, pos.getZ(i) * cowlTaper(pos.getX(i), pos.getY(i)));
    }
  }
  k.add(cowl, paint);
  k.add(rbox(0.03, 0.04, cw + 0.02, 0.012), accent, [1.375, 0.66, 0], [0, 0, 0.2], [1, 1, cowlTaper(1.375, 0.66)]); // nose stripe
  k.add(rbox(0.2, 0.025, cw * 0.86, 0.01), plastic, [1.03, 1.075, 0]);                   // dash top

  /* ---------- fork, handlebar, mirrors ---------- */
  [-0.075, 0.075].forEach(z => {
    k.add(tube([V(fc[0], fc[1], z), V(1.04, 0.5, z)], 0.024, 4, 10), steel);              // sliders
    k.add(tube([V(1.04, 0.5, z), V(0.995, 0.75, z)], 0.017, 4, 10), chrome);              // stanchions
  });
  k.add(cylZ(0.016, 0.2, 10), chrome, [fc[0], fc[1], 0]);                                  // front spindle
  k.add(tube([V(0.985, 1.03, 0), V(0.97, 1.16, 0)], 0.022, 3, 10), chrome);                // steering stem
  const bar = [V(0.84, 1.2, -0.36), V(0.9, 1.18, -0.22), V(0.96, 1.165, 0), V(0.9, 1.18, 0.22), V(0.84, 1.2, 0.36)];
  k.add(tube(bar, 0.014, 28, 8), chrome);
  [-1, 1].forEach(sd => {
    k.add(cylZ(0.02, 0.11, 12), plastic, [0.835, 1.2, sd * 0.36], [0, -sd * 0.35, 0]);   // grips
    k.add(tube([V(0.88, 1.19, sd * 0.26), V(0.88, 1.3, sd * 0.31), V(0.9, 1.38, sd * 0.37)], 0.006, 8, 5), chrome);
    k.add(new THREE.SphereGeometry(1, 14, 8), plastic, [0.905, 1.42, sd * 0.39], [0, -sd * 0.35, 0], [0.018, 0.045, 0.07]);
    k.add(new THREE.CircleGeometry(1, 16).rotateY(-Math.PI / 2), chrome, [0.885, 1.42, sd * 0.39], [0, -sd * 0.35, 0], [1, 0.04, 0.063]);
  });
  // round headlight on the steering head
  k.add(lathe([[0.012, 0], [0.05, 0.012], [0.07, 0.04], [0.074, 0.075]], 'x', 24), chrome, [0.985, 1.2, 0]);
  k.add(tube([V(0.97, 1.16, 0), V(0.99, 1.19, 0)], 0.012, 2, 6), chrome);
  const head = new THREE.Mesh(new THREE.CircleGeometry(0.066, 24).rotateY(Math.PI / 2), headlight);
  head.position.set(1.058, 1.2, 0);
  head.userData.part = 'body';

  /* ---------- windscreen in a raked frame, with one wiper ---------- */
  const rake = 0.11;
  const sf = new THREE.Matrix4().compose(V(0.94, 1.39), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rake)), V(1, 1, 1));
  const gw = 0.37, gh = 0.33; // half width, half height
  k.add(rbox(0.008, gh * 2, gw * 2, 0.003, 1), glass, [0, 0, 0], [0, 0, 0], [1, 1, 1], sf);
  k.add(rbox(0.03, 0.035, gw * 2 + 0.05, 0.012), plastic, [0, gh, 0], [0, 0, 0], [1, 1, 1], sf);
  k.add(rbox(0.03, 0.045, gw * 2 + 0.05, 0.012), plastic, [0, -gh, 0], [0, 0, 0], [1, 1, 1], sf);
  k.add(rbox(0.012, 0.36, 0.012, 0.004, 1), plastic, [0.012, -gh + 0.17, -0.06], [-0.35, 0, 0], [1, 1, 1], sf); // wiper blade
  k.add(cylZ(0.012, 0.03, 8).rotateY(Math.PI / 2), plastic, [0.02, -gh + 0.01, 0], [0, 0, 0], [1, 1, 1], sf);
  [-1, 1].forEach(sd => k.add(tube([V(0.99, 1.04, sd * 0.385), V(0.955, 1.4, sd * 0.42), V(0.9, 1.78, sd * 0.45)], 0.017, 10, 8), chrome));

  /* ---------- canopy: stepped roof, cyan rim, gutters, rolled side curtains ---------- */
  k.add(rbox(2.62, 0.05, 1.1, 0.025, 3), canopy, [-0.16, 1.8, 0]);
  k.add(rbox(2.3, 0.04, 0.86, 0.02, 3), canopy, [-0.18, 1.84, 0]);
  k.add(rbox(2.64, 0.016, 1.12, 0.008), accent, [-0.16, 1.772, 0]);
  [-1, 1].forEach(sd => {
    k.add(rbox(2.5, 0.012, 0.018, 0.005), chrome, [-0.16, 1.83, sd * 0.545]);
    k.add(new THREE.CylinderGeometry(0.035, 0.035, 1.62, 12).rotateZ(Math.PI / 2), tarp, [-0.53, 1.73, sd * 0.5]);
  });

  /* ---------- pillars + grab rails ---------- */
  [-1, 1].forEach(sd => {
    const z = sd * 0.47;
    k.add(tube([V(0.37, 0.45, z), V(0.37, 1.1, z), V(0.35, 1.6, z), V(0.33, 1.78, z)], 0.018, 16, 8), chrome);
    k.add(tube([V(-1.36, 0.45, z), V(-1.38, 1.15, z), V(-1.42, 1.62, z), V(-1.45, 1.78, z)], 0.018, 16, 8), chrome);
    k.add(tube([V(-1.39, 1.58, z), V(-0.5, 1.6, z), V(0.34, 1.58, z)], 0.012, 16, 6), chrome);         // roof grab rail
    k.add(tube([V(-1.37, 1.0, z), V(-0.96, 1.0, z), V(-0.87, 0.92, z), V(-0.86, 0.45, z)], 0.013, 16, 6), chrome); // rear bench arm
    k.add(tube([V(0.36, 1.0, z), V(0.02, 1.0, z), V(-0.06, 0.92, z), V(-0.07, 0.45, z)], 0.013, 16, 6), chrome);   // rear-facing bench arm
  });

  /* ---------- seats ---------- */
  // rear bench (battery underneath, open sides)
  k.add(rbox(0.42, 0.11, 0.9, 0.045, 3), seat, [-1.12, 0.84, 0]);
  k.add(rbox(0.44, 0.025, 0.92, 0.008), steel, [-1.12, 0.77, 0]);
  [[-1.32, -0.43], [-1.32, 0.43], [-0.92, -0.43], [-0.92, 0.43]].forEach(([x, z]) => k.add(rbox(0.03, 0.32, 0.03, 0.008), steel, [x, 0.6, z]));
  k.add(rbox(0.08, 0.44, 0.88, 0.035, 3), seat, [-1.33, 1.12, 0], [0, 0, 0.12]);
  k.add(rbox(0.04, 0.38, 0.94, 0.015), paint, [-1.39, 0.62, 0]);                          // rear panel
  // rear-facing bench + shared divider (driver's backrest on the other side)
  k.add(rbox(0.36, 0.1, 0.88, 0.04, 3), seat, [0.17, 0.82, 0]);
  k.add(rbox(0.34, 0.3, 0.86, 0.02), paint, [0.17, 0.61, 0]);
  k.add(rbox(0.07, 0.52, 0.86, 0.03, 3), seat, [0.39, 1.06, 0]);
  k.add(rbox(0.02, 0.56, 0.9, 0.008), steel, [0.39, 1.06, 0]);
  // driver seat on a pedestal
  k.add(rbox(0.3, 0.1, 0.52, 0.04, 3), seat, [0.6, 0.9, 0]);
  k.add(rbox(0.24, 0.4, 0.38, 0.02), paint, [0.6, 0.64, 0]);

  /* ---------- mudguards ---------- */
  k.add(arc(0.285, 0.305, 0.35, Math.PI - 0.35, 0.13), canopy, [fc[0], fc[1], 0]);
  [-1, 1].forEach(sd => k.add(arc(0.3, 0.322, 0.15, Math.PI - 0.15, 0.14), canopy, [-0.92, WHEEL_RADIUS, sd * 0.44]));

  /* ---------- lamps ---------- */
  const tails = [], inds = [];
  [-1, 1].forEach(sd => {
    tails.push(rbox(0.025, 0.075, 0.12, 0.01).translate(-1.415, 0.72, sd * 0.36));
    inds.push(rbox(0.025, 0.05, 0.06, 0.01).translate(-1.415, 0.72, sd * 0.23));
    inds.push(rbox(0.07, 0.035, 0.02, 0.01).translate(1.2, 0.98, sd * 0.395 * cowlTaper(1.2, 0.98)));
  });
  const lamp = (list, mat) => { const m = new THREE.Mesh(mergeGeometries(list), mat); list.forEach(x => x.dispose()); m.userData.part = 'body'; return m; };
  const tailMesh = lamp(tails, tail), indMesh = lamp(inds, indicator);

  k.meshes('body').forEach(m => g.add(m));
  g.add(head, tailMesh, indMesh);

  // headlight beam: off by day, lit after dark (intensity set by the scene)
  const beam = new THREE.SpotLight(0xfff1c8, 0, 7, 0.5, 0.7, 1.5);
  beam.position.set(1.08, 1.2, 0);
  beam.target.position.set(3.4, 0, 0);
  g.add(beam, beam.target);

  /* ---------- battery: four 12 V lead-acid blocks under the rear bench ---------- */
  const kb = kit();
  [-0.285, -0.095, 0.095, 0.285].forEach(z => {
    kb.add(rbox(0.3, 0.24, 0.17, 0.018), batteryMat, [-1.12, 0.57, z]);
    [-0.07, 0.07].forEach(x => kb.add(new THREE.CylinderGeometry(0.014, 0.014, 0.025, 8), batteryMat, [-1.12 + x, 0.7, z]));
  });
  const battery = kb.meshes('battery')[0];

  /* ---------- motor: differential + motor can on the rear axle ---------- */
  const km = kit();
  km.add(lathe([[0.035, -0.11], [0.085, -0.09], [0.125, -0.035], [0.13, 0], [0.125, 0.035], [0.085, 0.09], [0.035, 0.11]], 'z', 22), motorMat, [-0.92, WHEEL_RADIUS, 0]);
  km.add(cylZ(0.088, 0.17, 22), motorMat, [-0.92, WHEEL_RADIUS + 0.03, 0.18]);
  [0.13, 0.17, 0.21].forEach(z => km.add(new THREE.TorusGeometry(0.09, 0.007, 6, 22), motorMat, [-0.92, WHEEL_RADIUS + 0.03, z]));
  km.add(lathe([[0.088, 0], [0.06, 0.02], [0.025, 0.03], [0, 0.032]], 'z', 22), motorMat, [-0.92, WHEEL_RADIUS + 0.03, 0.265]);
  const motor = km.meshes('motor')[0];
  g.add(battery, motor);

  /* ---------- wheels: tyre + dark well + 5-spoke steel rim, so rotation reads ---------- */
  const wheels = [];
  const wheel = (x, z, side) => {
    const kw = kit();
    const R = WHEEL_RADIUS;
    kw.add(new THREE.TorusGeometry(R - 0.05, 0.05, 12, 40), rubber, [0, 0, 0], [0, 0, 0], [1, 1, 1.1]);
    kw.add(cylZ(0.15, 0.05, 24), rubber);
    kw.add(cylZ(0.153, 0.09, 28, true), alloy);
    [-0.045, 0.045].forEach(dz => kw.add(new THREE.TorusGeometry(0.155, 0.008, 6, 28), alloy, [0, 0, dz]));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      kw.add(rbox(0.11, 0.03, 0.022, 0.009), alloy, [Math.cos(a) * 0.088, Math.sin(a) * 0.088, side * 0.03], [0, 0, a]);
    }
    [1, -1].forEach(sd => kw.add(lathe([[0.05, 0], [0.042, 0.016], [0.025, 0.028], [0, 0.032]], sd > 0 ? 'z' : '-z', 18), alloy, [0, 0, sd * 0.035]));
    const w = new THREE.Group();
    kw.meshes('wheel').forEach(m => w.add(m));
    w.position.set(x, R, z);
    g.add(w); wheels.push(w);
  };
  wheel(fc[0], 0, 1);
  wheel(-0.92, 0.44, 1);
  wheel(-0.92, -0.44, -1);

  const dispose = () => root.traverse(o => {
    o.geometry?.dispose();
    (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach(m => m.dispose());
  });

  // label anchors (in model space, metres) for fault call-outs
  const anchors = { battery: V(-1.12, 0.72, 0.46), motor: V(-0.92, 0.42, 0.2), body: V(-0.2, 1.9, 0) };

  return {
    group: root,
    parts: { battery, motor, wheels, beam },
    materials: { battery: batteryMat, motor: motorMat, body: paint, headlight, tail, indicator },
    anchors,
    toWorld: v => g.localToWorld(v.clone()),
    dispose,
  };
}
