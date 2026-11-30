import * as T from './vendor/three-r180/build/three.module.min.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const UP = V(0, 1, 0);
const material = color => new T.MeshStandardMaterial({ color, roughness: 0.92 });

function mesh(parent, geometry, surface, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new T.Mesh(geometry, surface);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

function wrestler(scene, side, jersey, skinColor, shortsColor, sphere, cylinder) {
  const root = new T.Group(), rig = new T.Group();
  scene.add(root);
  root.add(rig);
  rig.scale.x = side;
  const skin = material(skinColor), kit = material(jersey);
  const shorts = material(shortsColor), hair = material(0x292b27);
  const ball = (surface, ...args) => mesh(rig, sphere, surface, ...args);
  const segment = (surface, radius) => {
    const limb = mesh(rig, cylinder, surface, 0, 0, 0);
    return (a, b) => {
      const axis = b.clone().sub(a);
      limb.scale.set(radius, axis.length() + 0.07, radius);
      limb.position.copy(a).lerp(b, 0.5);
      limb.quaternion.setFromUnitVectors(UP, axis.normalize());
    };
  };
  const hips = ball(shorts, 0, 0, 0, .39, .26, .47);
  const torso = ball(kit, 0, 0, 0, .42, .62, .55);
  const head = new T.Group();
  rig.add(head);
  mesh(head, sphere, skin, 0, 0, 0, .28, .33, .27);
  mesh(head, sphere, hair, -.055, .14, 0, .25, .23, .276);
  mesh(head, sphere, skin, .244, -.04, 0, .09, .08, .08);
  for (const z of [-.18, .18]) mesh(head, sphere, hair, .197, .025, z, .035, .026, .025);
  const limbs = [-1, 1].map(sign => ({
    sign, upper: segment(kit, .20), lower: segment(skin, .14), elbow: ball(skin, 0, 0, 0, .15, .15, .15),
    hand: ball(skin, 0, 0, 0, .15, .13, .13), thigh: segment(shorts, .23), shin: segment(skin, .15),
    knee: ball(skin, 0, 0, 0, .17, .17, .17), foot: ball(skin, 0, 0, 0, .24, .10, .15)
  }));
  const shadow = mesh(scene, sphere, material(0xaa8c67), 0, .016, 0, .95, .013, .49);

  return (id, drive, drop, opposingDrop) => {
    const attack = ['muslo', 'pardelera', 'cadera'].includes(id);
    const lunge = (attack ? .35 : -.17) * drive;
    root.position.set(side * (-1.28 + lunge - .46 * drop + .16 * opposingDrop), .33 * drop, side * .27);
    rig.position.y = -1.02 * drop;
    root.rotation.z = side * (1.40 * drop - (attack ? .16 : -.08) * drive * (1 - drop));
    root.rotation.x = .14 * drop;
    shadow.position.x = root.position.x - side * .20 * drop;
    shadow.position.z = root.position.z;
    const low = (id === 'muslo' ? .31 : .14) * drive;
    hips.position.set(-.12, 1.06 - low, 0);
    torso.position.set(.04 + .20 * drive, 1.62 - low, 0);
    torso.rotation.z = -.30 - .20 * drive;
    head.position.set(.37 + .19 * drive, 2.15 - low, 0);
    head.rotation.z = -.13 - .14 * drive;

    for (const { sign, upper, lower, elbow, hand, thigh, shin, knee, foot } of limbs) {
      const near = sign === side;
      const z = sign * .38;
      const shoulder = V(.18 + .20 * drive, 1.85 - low, z);
      const reach = near && attack ? .32 * drive : 0;
      const scoop = near && id === 'muslo' ? .70 * drive : 0;
      const twist = near && id === 'cadera' ? .44 * drive : 0;
      const bend = V(.62 + reach, 1.44 - low - scoop * .65, z + sign * .10);
      const grip = V(1.18 + reach, 1.39 - scoop - low + twist - .26 * opposingDrop, z - side * .19);
      upper(shoulder, bend); lower(bend, grip);
      elbow.position.copy(bend); hand.position.copy(grip);
      const sweep = near && id === 'pardelera' ? drive : 0;
      const kneeAt = V(near ? .44 + .26 * sweep : -.40, .55 - low * .38, sign * .48);
      const ankle = V(near ? .39 + .75 * sweep : -.63, .13 + .10 * sweep, sign * .54);
      kneeAt.x = T.MathUtils.lerp(kneeAt.x, near ? .21 : -.10, drop);
      ankle.x = T.MathUtils.lerp(ankle.x, near ? .07 : -.07, drop);
      thigh(V(-.12, .99 - low, sign * .25), kneeAt);
      shin(kneeAt, ankle); knee.position.copy(kneeAt);
      foot.position.copy(ankle); foot.position.x += .07;
    }
  };
}

export function mountTerrero(stage, initial, onStatus) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) return;
  const renderer = new T.WebGLRenderer({ canvas, context: gl });
  const scene = new T.Scene();
  const sphere = new T.SphereGeometry(1, 16, 12);
  const cylinder = new T.CylinderGeometry(1, 1, 1, 12);
  scene.background = new T.Color(0xdce6e0);
  const camera = new T.OrthographicCamera();
  camera.position.set(.3, 5.8, 10);
  camera.lookAt(0, .93, 0);
  camera.updateMatrixWorld();
  scene.add(new T.HemisphereLight(0xfff5e2, 0x91a298, 2.1));
  const sun = new T.DirectionalLight(0xffebcc, 2.3);
  sun.position.set(-4, 7, 4);
  scene.add(sun);
  const ground = new T.CylinderGeometry(1, 1, 1, 100);
  mesh(scene, ground, material(0xbfb8a6), 0, -.21, 0, 35, .33, 35);
  mesh(scene, ground, material(0xc59c6d), 0, -.09, 0, 5.5, .17, 5.5);
  const flat = (geometry, surface, y) => {
    const ring = mesh(scene, geometry, surface, 0, y, 0);
    ring.rotation.x = -Math.PI / 2;
  };
  flat(new T.RingGeometry(4.75, 4.82, 100), material(0xf6e7c7), .006);
  flat(new T.RingGeometry(4.88, 5.02, 100, 1, Math.PI / 2, Math.PI), material(0xa87359), .009);
  flat(new T.RingGeometry(4.88, 5.02, 100, 1, -Math.PI / 2, Math.PI), material(0x658684), .009);
  for (let i = 0; i < 3; i++) {
    flat(new T.RingGeometry(5.65 + i * .48, 5.99 + i * .48, 100, 1, .08, Math.PI - .16),
      material(i % 2 ? 0xbfc8bf : 0xe2e6dd), .15 + i * .22);
  }
  const grit = new T.InstancedMesh(new T.CircleGeometry(1, 5), material(0xb48860), 430);
  const grain = new T.Object3D();
  grain.rotation.x = -Math.PI / 2;
  for (let i = 0; i < grit.count; i++) {
    const a = i * 2.39996, r = 4.65 * Math.sqrt((i + .5) / grit.count);
    const size = .013 + (i % 7) * .005;
    grain.position.set(Math.cos(a) * r, .01, Math.sin(a) * r);
    grain.scale.set(size * 1.5, size, 1);
    grain.updateMatrix();
    grit.setMatrixAt(i, grain.matrix);
  }
  scene.add(grit);
  const red = wrestler(scene, 1, 0xae2f3d, 0xc48357, 0xece7d8, sphere, cylinder);
  const blue = wrestler(scene, -1, 0x254fa4, 0xa96544, 0xd7e2ea, sphere, cylinder);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, start = 0, last = initial, progress = 1, failed = false, visible = false, disposed = false, ready = false;

  const draw = t => {
    if (!visible || failed || disposed || document.hidden || !stage.clientHeight) return;
    progress = t;
    const peak = Math.sin(Math.PI * t);
    const drive = last ? .46 * t + .76 * peak : 0;
    const drop = T.MathUtils.smoothstep(t, .32, .92);
    red(last?.action, drive, last?.playerFall ? drop : 0, last?.enemyFall ? drop : 0);
    blue(last?.enemyAction, drive, last?.enemyFall ? drop : 0, last?.playerFall ? drop : 0);
    try {
      renderer.render(scene, camera);
      if (!ready) { ready = true; onStatus({ status: 'ready', reason: null, recoverable: false }); }
    } catch (_) { fail('render'); }
  };
  const resize = () => {
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!visible || failed || !width || !height) return;
    const ratio = width / height;
    const halfHeight = Math.max(1.73, 3.35 / ratio);
    camera.left = -halfHeight * ratio; camera.right = -camera.left;
    camera.top = halfHeight; camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    draw(progress);
  };
  const settle = () => { cancelAnimationFrame(frame); frame = 0; progress = 1; draw(1); };
  const step = now => {
    const t = Math.min((now - start) / 690, 1);
    draw(t);
    frame = 0;
    if (t < 1 && !failed && !disposed && visible && !document.hidden) frame = requestAnimationFrame(step);
  };
  const observer = new ResizeObserver(resize);
  canvas.setAttribute('aria-hidden', 'true');
  function dispose() {
    if (disposed) return;
    disposed = true; visible = false;
    cancelAnimationFrame(frame); frame = 0;
    observer.disconnect();
    reduced.removeEventListener('change', settle);
    document.removeEventListener('visibilitychange', settle);
    canvas.removeEventListener('webglcontextlost', lost);
    const geometries = new Set(), materials = new Set();
    scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach(m => materials.add(m));
      if (object.isInstancedMesh) object.dispose();
    });
    geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
    renderer.dispose(); canvas.remove();
  }
  function fail(reason) {
    if (failed || disposed) return;
    failed = true;
    dispose();
    onStatus({ status: 'fallback', reason, recoverable: true });
  }
  function lost(event) { event.preventDefault(); fail('contextlost'); }
  canvas.addEventListener('webglcontextlost', lost);
  stage.append(canvas);
  observer.observe(stage);
  reduced.addEventListener('change', settle);
  document.addEventListener('visibilitychange', settle);
  return { setVisible(next) {
    cancelAnimationFrame(frame);
    frame = 0;
    visible = next && !failed && !disposed && !gl.isContextLost();
    progress = 1;
    if (visible) resize();
    return visible;
  }, show(exchange) {
    if (exchange === last || failed || disposed) return;
    cancelAnimationFrame(frame);
    last = exchange;
    if (!visible || document.hidden) { progress = 1; return; }
    if (!last || reduced.matches) return draw(1);
    start = performance.now();
    draw(0);
    frame = requestAnimationFrame(step);
  }, resize, dispose };
}
