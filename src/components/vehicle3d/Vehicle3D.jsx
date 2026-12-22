// Vehicle3D.jsx — live 3D e-rickshaw. Default export so it can be React.lazy()-loaded.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildRickshaw } from './buildRickshaw';
import { partColors } from './partColors';
import { wheelAngularSpeed, faultsByPart, faultLabel, partTab, lampsOn, TAB_LABELS } from './vehicleState';
import RickshawFallback from './RickshawFallback';
import { COLORS } from '../../ui/status';
import { fmt } from '../../ui/format';

const RED = new THREE.Color(COLORS.bad);
const MOTOR_IDLE = 0x5b6678;

/* Effective faulted parts: codes grouped by part; a bare hasFault flags the body. */
function faultParts(faults, hasFault) {
  const byPart = faultsByPart(faults);
  if (hasFault && !Object.keys(byPart).length) byPart.body = ['FAULT'];
  return byPart;
}

function applyColors(model, { soc, motorTemp, fp }) {
  const { battery, motor } = partColors({ soc, motorTemp, hasFault: !!fp.motor });
  const b = model.materials.battery, bc = fp.battery ? COLORS.bad : battery;
  b.color.set(bc); b.emissive.set(bc);
  const m = model.materials.motor;
  if (motor) { m.color.set(motor); m.emissive.set(motor); m.emissiveIntensity = 0.9; }
  else { m.color.set(MOTOR_IDLE); m.emissive.set(0x000000); m.emissiveIntensity = 0; }
  const body = model.materials.body;
  body.emissive.copy(fp.body ? RED : new THREE.Color(0x000000));
  if (!fp.body) body.emissiveIntensity = 0;
}

function applyLamps(model, on) {
  const { headlight, tail } = model.materials;
  headlight.emissiveIntensity = on ? 2.4 : 0.35;
  tail.emissiveIntensity = on ? 1.6 : 0.2;
  model.parts.beam.intensity = on ? 14 : 0;
}

const labelStyle = {
  position: 'absolute', left: 0, top: 0, zIndex: 3, display: 'none', alignItems: 'center', gap: 6,
  padding: '5px 10px', borderRadius: 999, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, lineHeight: 1.2, whiteSpace: 'nowrap', cursor: 'pointer',
  color: '#ffe4e8', background: 'rgba(58,12,24,.92)', border: `1px solid ${COLORS.bad}`,
  boxShadow: '0 6px 18px rgba(0,0,0,.45), 0 0 0 3px rgba(251,113,133,.15)',
};

export default function Vehicle3D({ soc, speed, motorTemp, hasFault = false, faults = [], charging = false, onOpenTab, tabs, showcase = false }) {
  const hostRef = useRef(null);
  const modelRef = useRef(null);
  const labelRefs = useRef({});
  const faultKey = (faults ?? []).join('\n'); // stable across renders that rebuild the array
  const fp = useMemo(() => faultParts(faultKey ? faultKey.split('\n') : [], hasFault), [faultKey, hasFault]);
  const live = useRef({});
  live.current = { soc, speed, motorTemp, charging, fp, onOpenTab, tabs };
  const [failed, setFailed] = useState(false);
  const [tip, setTip] = useState(null);
  const interactive = !showcase;

  useEffect(() => {
    const host = hostRef.current;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch { setFailed(true); return undefined; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // nothing that casts moves except the wheels: render once
    host.appendChild(renderer.domElement);
    const el = renderer.domElement;
    el.style.cursor = 'grab';

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    room.dispose(); pmrem.dispose();
    scene.environment = env;
    scene.environmentIntensity = 0.55;

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(5.1, 2.85, 5.6);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const controls = new OrbitControls(camera, el);
    Object.assign(controls, { enableDamping: true, enableZoom: false, enablePan: false, autoRotate: !reduced, autoRotateSpeed: showcase ? 0.6 : 0.8 });
    controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.45;
    controls.target.set(0, 1.15, 0);

    scene.add(new THREE.HemisphereLight(0xcfeeff, 0x0b1020, 0.8));
    const key = new THREE.DirectionalLight(0xfff6ea, 2.2);
    key.position.set(3.5, 8, 4.5);
    key.castShadow = true;
    Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 20 });
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 5; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x22d3ee, 1.1); rim.position.set(-6, 3, -5); scene.add(rim);

    const disc = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.07, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; scene.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.3, 3.36, 96), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.35 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; scene.add(ring);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(3.3, 64), new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.45 }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.005; shadow.receiveShadow = true; scene.add(shadow);

    const model = buildRickshaw();
    scene.add(model.group);
    modelRef.current = model;
    applyColors(model, live.current);
    applyLamps(model, lampsOn());
    const lampTimer = setInterval(() => applyLamps(model, lampsOn()), 60_000);
    renderer.shadowMap.needsUpdate = true;

    const resize = () => {
      const w = host.clientWidth || 1, h = host.clientHeight || 320;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(host); resize();

    /* ----- picking: hover tooltip (rAF-coalesced), click (< 5 px) opens a tab ----- */
    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    const pick = (x, y) => {
      const b = el.getBoundingClientRect();
      ptr.set(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const part = ray.intersectObject(model.group, true).find(i => i.object.userData.part)?.object.userData.part ?? null;
      return { part, x: x - b.left, y: y - b.top };
    };
    let hoverPart = null, tipRaf = 0, lastMove = null, down = null, dragging = false;
    const updateTip = () => {
      tipRaf = 0;
      if (!lastMove || dragging) return;
      const hit = pick(lastMove.x, lastMove.y);
      if (hit.part) setTip(hit);
      else if (hoverPart) setTip(null);
      hoverPart = hit.part;
      el.style.cursor = hit.part && live.current.onOpenTab ? 'pointer' : 'grab';
      controls.autoRotate = !reduced && !hit.part;
    };
    const onMove = e => {
      lastMove = { x: e.clientX, y: e.clientY };
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) >= 5 && !dragging) {
        dragging = true; hoverPart = null; setTip(null); el.style.cursor = 'grabbing';
      }
      if (!tipRaf) tipRaf = requestAnimationFrame(updateTip);
    };
    const onLeave = () => {
      cancelAnimationFrame(tipRaf); tipRaf = 0; hoverPart = null; lastMove = null; setTip(null);
      el.style.cursor = 'grab'; controls.autoRotate = !reduced;
    };
    const onDown = e => { down = { x: e.clientX, y: e.clientY }; dragging = false; };
    const onUp = e => {
      const wasClick = down && !dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5;
      down = null; dragging = false;
      if (!wasClick) { el.style.cursor = 'grab'; return; }
      const { onOpenTab: open, fp: f, tabs: allowed } = live.current;
      const { part } = pick(e.clientX, e.clientY);
      const tab = partTab(part, { faulted: !!f[part], allowed });
      if (tab && open) open(tab);
    };
    if (interactive) {
      el.addEventListener('pointermove', onMove); el.addEventListener('pointerleave', onLeave);
      el.addEventListener('pointerdown', onDown); el.addEventListener('pointerup', onUp);
    }

    /* ----- render loop: runs only while on-screen and the tab is visible ----- */
    const timer = new THREE.Timer();
    const tmp = new THREE.Vector3();
    let raf = 0, onScreen = true;
    const frame = ts => {
      raf = requestAnimationFrame(frame);
      timer.update(ts);
      const dt = Math.min(timer.getDelta(), 0.1);
      const t = timer.getElapsed();
      const L = live.current;
      const omega = wheelAngularSpeed(L.speed);
      if (omega) model.parts.wheels.forEach(w => { w.rotation.z -= omega * dt; });

      const flash = reduced ? 0.85 : 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(t * 5.5));
      const { battery: bm, motor: mm, body } = model.materials;
      bm.emissiveIntensity = L.fp.battery ? flash : L.charging && !reduced ? 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2.6)) : 0.28;
      if (L.fp.motor) mm.emissiveIntensity = flash;
      if (L.fp.body) body.emissiveIntensity = flash * 0.45;

      // fault call-outs follow their part on screen
      const w = el.clientWidth, h = el.clientHeight;
      for (const [part, node] of Object.entries(labelRefs.current)) {
        if (!node) continue;
        const a = model.anchors[part];
        if (!a) continue;
        tmp.copy(model.toWorld(a)).project(camera);
        if (tmp.z > 1) { node.style.display = 'none'; continue; }
        node.style.display = 'flex';
        node.style.transform = `translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px) translate(-50%, calc(-100% - 8px))`;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    const start = () => { if (!raf) { timer.reset(); raf = requestAnimationFrame(frame); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const sync = () => (onScreen && !document.hidden ? start() : stop());
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); });
    io.observe(host);
    document.addEventListener('visibilitychange', sync);
    sync();

    return () => {
      stop(); timer.dispose(); cancelAnimationFrame(tipRaf); clearInterval(lampTimer); ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointerup', onUp);
      controls.dispose();
      scene.traverse(o => { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach(m => m.dispose()); });
      env.dispose();
      renderer.forceContextLoss(); renderer.dispose(); el.remove(); modelRef.current = null;
    };
  }, [showcase, interactive]);

  useEffect(() => { if (modelRef.current) applyColors(modelRef.current, { soc, motorTemp, fp }); }, [soc, motorTemp, fp]);

  if (failed) return <div className="v3d"><RickshawFallback batteryColor={fp.battery ? COLORS.bad : partColors({ soc, motorTemp, hasFault }).battery} /></div>;

  const tipText = tip && ({
    battery: `Battery pack · ${fmt(soc)}%${charging ? ' · charging' : ''}`,
    motor: `Motor · ${fmt(motorTemp)} °C`,
    wheel: `Speed · ${fmt(speed)} km/h`,
    body: fp.body ? faultLabel(fp.body, { motorTemp, soc }) : 'E-rickshaw',
  })[tip.part];
  const tipTab = tip && onOpenTab ? partTab(tip.part, { faulted: !!fp[tip.part], allowed: tabs }) : null;
  const labelParts = Object.keys(fp);

  return (
    <div className="v3d" ref={hostRef}>
      {labelParts.map(part => (
        <button key={part} type="button" ref={n => { labelRefs.current[part] = n; }} style={labelStyle}
          title="Open Faults"
          onClick={() => { const t = partTab(part, { faulted: true, allowed: tabs }); if (t && onOpenTab) onOpenTab(t); }}>
          <i style={{ width: 7, height: 7, borderRadius: '50%', background: COLORS.bad, boxShadow: `0 0 8px ${COLORS.bad}` }} />
          {faultLabel(fp[part], { motorTemp, soc })}
        </button>
      ))}
      {tip && (
        <div className="v3d-tip" style={{ left: tip.x + 14, top: tip.y + 10 }}>
          {tipText}
          {tipTab && <div style={{ marginTop: 3, fontSize: 11, color: COLORS.accent }}>Click to open {TAB_LABELS[tipTab]}</div>}
        </div>
      )}
      {interactive && <div className="v3d-hint">{onOpenTab ? 'Drag to rotate · click a part for details' : 'Drag to rotate · hover a part'}</div>}
    </div>
  );
}
