import * as T from './vendor/three-r180/build/three.module.min.js';

const S = 1200;
export const toWorld = (x, y) => ({ x: (x - 600) / S, z: (y - 150) / S });
export const fromWorld = (x, z) => ({ x: x * S + 600, y: z * S + 150 });
const color = team => team === -1 ? 0xefd273 : team === 0 ? 0xff776c : 0x59d6ca;

export function mountCourt(stage, initialSnapshot, onStatus) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) return;
  const renderer = new T.WebGLRenderer({ canvas, context: gl });
  const scene = new T.Scene(); scene.background = new T.Color(0x20292b);
  const camera = new T.PerspectiveCamera(38, 1, 0.001, 20);
  scene.add(new T.HemisphereLight(0xffffff, 0x647878, 2.5));
  const sun = new T.DirectionalLight(0xffffff, 2.3); sun.position.set(-0.3, 1, 0.4); scene.add(sun);
  const surface = new T.Mesh(new T.PlaneGeometry(1, .25), new T.MeshStandardMaterial({ color: 0x444e4d, roughness: 1 }));
  surface.rotation.x = -Math.PI / 2; scene.add(surface);
  const grit = new T.InstancedMesh(new T.CircleGeometry(.00065, 5), new T.MeshBasicMaterial({ color: 0x7a8981 }), 1500);
  const grain = new T.Object3D(); grain.rotation.x = -Math.PI / 2;
  for (let i = 0; i < grit.count; i++) {
    grain.position.set(((i * 379) % 1200) / S - .5, .0001, ((i * 137) % 300) / S - .125);
    grain.updateMatrix(); grit.setMatrixAt(i, grain.matrix);
  }
  scene.add(grit);
  const fixedLines = new T.Group(), overlays = new T.Group(); scene.add(fixedLines, overlays);
  function line(parent, points, shade, dashed = false, loop = false) {
    const geometry = new T.BufferGeometry().setFromPoints(points.map(p => { const w = toWorld(p.x, p.y); return new T.Vector3(w.x, .0006, w.z); }));
    const material = dashed ? new T.LineDashedMaterial({ color: shade, dashSize: .006, gapSize: .004 }) : new T.LineBasicMaterial({ color: shade });
    const object = loop ? new T.LineLoop(geometry, material) : new T.Line(geometry, material);
    if (dashed) object.computeLineDistances(); parent.add(object); return object;
  }
  line(fixedLines, [{ x: 0, y: 0 }, { x: 1200, y: 0 }, { x: 1200, y: 300 }, { x: 0, y: 300 }], 0xb1c2bb, false, true);
  for (let x = 240; x < 1200; x += 240) line(fixedLines, [{ x, y: 0 }, { x, y: 6 }], 0xb1c2bb);
  const geometry = new T.SphereGeometry(1, 24, 16), rings = new T.RingGeometry(1.28, 1.40, 40);
  const materials = [-1, 0, 1].map(team => new T.MeshStandardMaterial({ color: color(team), roughness: .6 }));
  const scoringMaterial = new T.MeshBasicMaterial({ color: 0xf2f5f3, side: T.DoubleSide });
  const pieces = new Map();
  const identities = document.createElement('div');
  identities.className = 'court-identities'; identities.setAttribute('aria-hidden', 'true');
  let latest = initialSnapshot, overlayKey = '', visible = false, disposed = false, ready = false;
  const plane = new T.Plane(new T.Vector3(0, 1, 0), 0), raycaster = new T.Raycaster();
  function token(piece) {
    const object = new T.Mesh(geometry, materials[piece.team + 1]);
    const ring = new T.Mesh(rings, scoringMaterial); ring.rotation.x = -Math.PI / 2;
    const label = document.createElement('span'), leader = document.createElement('span');
    label.className = 'court-id'; label.textContent = piece.id; label.dataset.piece = piece.id;
    leader.className = 'court-id-leader';
    const shade = '#' + color(piece.team).toString(16).padStart(6, '0');
    label.style.borderColor = leader.style.backgroundColor = shade;
    identities.append(leader, label);
    scene.add(object, ring); return { object, ring, label, leader };
  }
  function clearOverlay() {
    for (const object of [...overlays.children]) { object.geometry.dispose(); object.material.dispose(); overlays.remove(object); }
  }
  function draw() {
    if (disposed || !visible || document.hidden || !latest || !stage.clientWidth || !stage.clientHeight) return;
    const placed = [], projected = latest.pieces.filter(p => !p.out).map(p => {
      const w = toWorld(p.x, p.y), v = new T.Vector3(w.x, p.r / S, w.z).project(camera);
      return { id: p.id, x: (v.x + 1) * stage.clientWidth / 2, y: (1 - v.y) * stage.clientHeight / 2 };
    });
    for (const value of pieces.values()) { value.object.visible = value.ring.visible = false; value.label.hidden = value.leader.hidden = true; }
    for (const p of latest.pieces) {
      if (p.out) continue;
      if (!pieces.has(p.id)) pieces.set(p.id, token(p));
      const { object, ring, label, leader } = pieces.get(p.id), w = toWorld(p.x, p.y), r = p.r / S;
      object.visible = true; object.position.set(w.x, r, w.z); object.scale.setScalar(r);
      ring.visible = !!latest.measurement?.scoringIds.includes(p.id); ring.position.set(w.x, .0004, w.z); ring.scale.setScalar(r);
      label.hidden = leader.hidden = false;
      const point = projected.find(q => q.id === p.id), width = label.offsetWidth, height = label.offsetHeight;
      const portrait = innerHeight > innerWidth, choices = [];
      for (const shift of [0, 24, -24, 48, -48, 72, -72]) {
        if (portrait) choices.push([point.x + 10, point.y - height / 2 + shift], [point.x - width - 10, point.y - height / 2 + shift]);
        else choices.push([point.x - width / 2 + shift, point.y - height - 10], [point.x - width / 2 + shift, point.y + 10]);
      }
      const candidates = choices.map(([x, y]) => ({ x: Math.max(2, Math.min(stage.clientWidth - width - 2, x)), y: Math.max(2, Math.min(stage.clientHeight - height - 2, y)), width, height }));
      const overlaps = (a, b) => a.x < b.x + b.width + 3 && a.x + a.width + 3 > b.x && a.y < b.y + b.height + 3 && a.y + a.height + 3 > b.y;
      const box = candidates.find(b => !placed.some(q => overlaps(b, q)) && !projected.some(q => overlaps(b, { x: q.x - 4, y: q.y - 4, width: 8, height: 8 }))) || candidates[0];
      placed.push(box); label.style.left = box.x + 'px'; label.style.top = box.y + 'px';
      const dx = Math.max(box.x, Math.min(box.x + width, point.x)) - point.x, dy = Math.max(box.y, Math.min(box.y + height, point.y)) - point.y;
      leader.style.left = point.x + 'px'; leader.style.top = point.y + 'px'; leader.style.width = Math.hypot(dx, dy) + 'px'; leader.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    }
    const key = JSON.stringify([latest.aim, latest.measurement, latest.trace, latest.direction]);
    if (key !== overlayKey) {
      overlayKey = key; clearOverlay();
      line(overlays, [{ x: latest.direction === 1 ? 110 : 1090, y: 0 }, { x: latest.direction === 1 ? 110 : 1090, y: 300 }], 0x94a6a2, true);
      if (latest.aim) line(overlays, [latest.aim.origin, latest.aim.end], 0xefd273, true);
      if (latest.trace?.length > 1) line(overlays, latest.trace, 0xefd273, true);
      for (const segment of latest.measurement?.segments || []) line(overlays, [segment.from, segment.to], color(segment.team), !segment.scoring);
    }
    try {
      renderer.render(scene, camera);
      if (!ready) { ready = true; onStatus({ status: 'ready', reason: null, recoverable: false }); }
    } catch (_) { fail('render'); }
  }
  function resize() {
    if (disposed || !visible || !stage.clientWidth || !stage.clientHeight) return;
    const width = stage.clientWidth, height = stage.clientHeight;
    camera.aspect = width / height;
    camera.up.set(...(innerHeight > innerWidth ? [1, 0, 0] : [0, 1, 0]));
    let distance = 1;
    for (let i = 0; i < 5; i++) {
      camera.position.set(0, distance, distance * .42); camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      let edge = 0;
      for (const x of [-.51, .51]) for (const z of [-.135, .135]) { const v = new T.Vector3(x, 0, z).project(camera); edge = Math.max(edge, Math.abs(v.x), Math.abs(v.y)); }
      if (Math.abs(edge - .9) < .001) break;
      distance *= edge / .9;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(width, height, false); draw();
  }
  function screenToCourt(clientX, clientY) {
    if (disposed || !visible || document.hidden) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    raycaster.setFromCamera(new T.Vector2((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2), camera);
    const hit = raycaster.ray.intersectPlane(plane, new T.Vector3());
    if (!hit) return null;
    const p = fromWorld(hit.x, hit.z), epsilon = 1e-6;
    if (p.x < -epsilon || p.x > 1200 + epsilon || p.y < -epsilon || p.y > 300 + epsilon) return null;
    return { x: Math.max(0, Math.min(1200, p.x)), y: Math.max(0, Math.min(300, p.y)) };
  }
  const observer = new ResizeObserver(resize);
  function dispose() {
    if (disposed) return;
    disposed = true; visible = false; observer.disconnect(); document.removeEventListener('visibilitychange', draw);
    canvas.removeEventListener('webglcontextlost', lost);
    const geometries = new Set([geometry, rings]), surfaces = new Set([...materials, scoringMaterial]), textures = new Set();
    scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) surfaces.add(object.material);
      if (object.isInstancedMesh) object.dispose();
    });
    surfaces.forEach(m => { if (m.map) textures.add(m.map); m.dispose(); }); textures.forEach(t => t.dispose()); geometries.forEach(g => g.dispose());
    renderer.dispose();
    if (!gl.isContextLost()) renderer.forceContextLoss();
    canvas.remove(); identities.remove();
  }
  function fail(reason) { if (disposed) return; dispose(); onStatus({ status: 'fallback', reason, recoverable: true }); }
  function lost(event) { event.preventDefault(); fail('contextlost'); }
  canvas.className = 'court3d'; canvas.setAttribute('aria-hidden', 'true');
  canvas.addEventListener('webglcontextlost', lost); document.addEventListener('visibilitychange', draw);
  stage.append(canvas, identities); observer.observe(stage);
  return {
    render(snapshot) { if (disposed) return; latest = snapshot; try { draw(); } catch (_) { fail('render'); } },
    resize() { try { resize(); } catch (_) { fail('render'); } },
    setVisible(next) { if (disposed) return false; visible = !!next; if (visible) { try { resize(); } catch (_) { fail('render'); } } return visible && !disposed; },
    screenToCourt, dispose
  };
}
