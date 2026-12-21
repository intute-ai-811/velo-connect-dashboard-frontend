// Vehicle3D.jsx — live 3D e-rickshaw. Default export so it can be React.lazy()-loaded.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildRickshaw } from './buildRickshaw';
import { partColors } from './partColors';
import RickshawFallback from './RickshawFallback';
import { fmt } from '../../ui/format';

function applyColors(model, vals) {
  const { battery, motor } = partColors(vals);
  model.materials.battery.color.set(battery);
  model.materials.battery.emissive.set(battery);
  const m = model.materials.motor;
  if (motor) { m.color.set(motor); m.emissive.set(motor); m.emissiveIntensity = 0.9; }
  else { m.color.set(0x64748b); m.emissive.set(0x000000); m.emissiveIntensity = 0; }
}

export default function Vehicle3D({ soc, speed, motorTemp, hasFault = false, showcase = false }) {
  const hostRef = useRef(null);
  const modelRef = useRef(null);
  const live = useRef({ soc, speed, motorTemp, hasFault });
  live.current = { soc, speed, motorTemp, hasFault };
  const [failed, setFailed] = useState(false);
  const [tip, setTip] = useState(null);

  useEffect(() => {
    const host = hostRef.current;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch { setFailed(true); return undefined; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(5.8, 3.2, 6.4);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const controls = new OrbitControls(camera, renderer.domElement);
    Object.assign(controls, { enableDamping: true, enableZoom: false, enablePan: false, autoRotate: !reduced, autoRotateSpeed: showcase ? 0.6 : 0.8 });
    controls.target.set(0, 1.2, 0);

    scene.add(new THREE.HemisphereLight(0xbfe9ff, 0x0b1020, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(4, 8, 5); scene.add(key);
    const rim = new THREE.DirectionalLight(0x22d3ee, 1.2); rim.position.set(-6, 3, -5); scene.add(rim);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.07 }));
    disc.rotation.x = -Math.PI / 2; scene.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.3, 3.36, 96), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.35 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; scene.add(ring);

    const model = buildRickshaw();
    scene.add(model.group);
    modelRef.current = model;
    applyColors(model, live.current);

    const resize = () => {
      const w = host.clientWidth || 1, h = host.clientHeight || 320;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(host); resize();
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(host);

    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    let lastPart = null;
    const el = renderer.domElement;
    // Pointer moves are coalesced: one raycast and at most one setTip per frame.
    let tipRaf = 0, lastMove = null;
    const updateTip = () => {
      tipRaf = 0;
      const e = lastMove;
      const b = el.getBoundingClientRect();
      ptr.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const part = ray.intersectObject(model.group, true).find(i => i.object.userData.part)?.object.userData.part ?? null;
      if (part) setTip({ part, x: e.clientX - b.left, y: e.clientY - b.top });
      else if (lastPart) setTip(null);
      lastPart = part;
    };
    const onMove = e => {
      lastMove = { clientX: e.clientX, clientY: e.clientY };
      if (!tipRaf) tipRaf = requestAnimationFrame(updateTip);
    };
    const onLeave = () => { cancelAnimationFrame(tipRaf); tipRaf = 0; lastPart = null; setTip(null); };
    if (!showcase) { el.addEventListener('pointermove', onMove); el.addEventListener('pointerleave', onLeave); }

    const clock = new THREE.Clock();
    let raf;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = clock.getDelta();
      if (!visible || document.hidden) return;
      const kmh = Number(live.current.speed) || 0;
      const spin = (kmh / 3.6 / 0.38) * dt * 0.35;
      model.parts.wheels.forEach(w => { w.rotation.z -= spin; });
      if (!reduced) model.materials.battery.emissiveIntensity = 0.55 + 0.3 * Math.sin(clock.elapsedTime * 2);
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf); cancelAnimationFrame(tipRaf); ro.disconnect(); io.disconnect();
      el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerleave', onLeave);
      controls.dispose();
      scene.traverse(o => { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach(m => m.dispose()); });
      renderer.forceContextLoss(); renderer.dispose(); el.remove(); modelRef.current = null;
    };
  }, [showcase]);

  useEffect(() => { if (modelRef.current) applyColors(modelRef.current, { soc, motorTemp, hasFault }); }, [soc, motorTemp, hasFault]);

  if (failed) return <div className="v3d"><RickshawFallback batteryColor={partColors({ soc, motorTemp, hasFault }).battery} /></div>;

  const tipText = tip && ({
    battery: `Battery pack · ${fmt(soc)}%`,
    motor: `Motor · ${fmt(motorTemp)} °C${hasFault ? ' · fault' : ''}`,
    wheel: `Speed · ${fmt(speed)} km/h`,
  })[tip.part];

  return (
    <div className="v3d" ref={hostRef}>
      {tip && <div className="v3d-tip" style={{ left: tip.x + 14, top: tip.y + 10 }}>{tipText}</div>}
      {!showcase && <div className="v3d-hint">Drag to rotate · hover a part</div>}
    </div>
  );
}
