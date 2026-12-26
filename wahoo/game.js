import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BASE, LAST, CENTER, isHome, newGame, legalMoves, applyMove, nextSeat, chooseMove } from './rules.js';

const $ = id => document.getElementById(id);
const COLORS = ['#cf3a2b', '#2a5fc0', '#efb21e', '#1f7a4a'];
const STRIPES = ['#ffd9c8', '#a9dcff', '#a4521a', '#c9f0a0'];
const NAMES = ['You', 'Opal', 'Dewey', 'Mabel'];
const HALF = 8.4, HOLE = 0.36, BALL = 0.39, REST = 0.17, DIE = 0.62, TABLE = -0.75;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- saved choices and game ---------- */
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('wahoo-' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('wahoo-' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const prefs = Object.assign({ foes: 3, level: 1, color: 0, auto: true, speed: 1, sound: true }, store.get('prefs'));
const savePrefs = () => store.set('prefs', prefs);
let game = null;
let match = { level: 1, color: 0 }; // settings of the game on the table
const hue = seat => (match.color + seat) % 4;

/* ---------- where the holes are ---------- */
const spin = ([x, z], k) => { for (; k > 0; k--) [x, z] = [-z, x]; return [x, z]; };
const TRACK = [];
for (let k = 0; k < 4; k++) {
  const run = [[0, 7], [-1, 7]];
  for (let z = 7; z >= 2; z--) run.push([-2, z]);
  for (let x = -3; x >= -7; x--) run.push([x, 2]);
  run.push([-7, 1]);
  run.forEach(p => TRACK.push(spin(p, k)));
}
const BASES = [[-5.2, 4.1], [-6.3, 5.2], [-4.1, 5.2], [-5.2, 6.3]];
function spot(seat, p, m) {
  const [x, z] = p === BASE ? spin(BASES[m], seat) : p === CENTER ? [0, 0]
    : p > LAST ? spin([0, 7 - (p - LAST)], seat) : TRACK[(seat * 14 + 2 + p) % 56];
  return new THREE.Vector3(x, REST, z);
}

/* ---------- scene ---------- */
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false; // redrawn only when something moves
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#5d7383');
scene.fog = new THREE.Fog('#5d7383', 34, 75);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.3;
const camera = new THREE.PerspectiveCamera(32, 1, 1, 150);
const sun = new THREE.DirectionalLight('#fff0d6', 2.1);
sun.position.set(-9, 19, -7);
sun.castShadow = true;
sun.shadow.mapSize.set(1536, 1536);
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 4, far: 45 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
scene.add(sun);
const sky = new THREE.HemisphereLight('#ffffff', '#c9b9a0', 0.6);
scene.add(sky);

function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}
let seed = 7; // same wood every time
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// gingham tablecloth
const cloth = paint(256, 256, (c, w) => {
  c.fillStyle = '#f3ecdc'; c.fillRect(0, 0, w, w);
  c.fillStyle = 'rgba(62,98,128,.5)';
  c.fillRect(0, 0, w / 2, w); c.fillRect(0, 0, w, w / 2);
  c.globalAlpha = 0.07;
  for (let i = 0; i < w; i += 4) { c.fillStyle = i % 8 ? '#000' : '#fff'; c.fillRect(i, 0, 1, w); c.fillRect(0, i, w, 1); }
});
cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping; cloth.repeat.set(60, 60);
const table = new THREE.Mesh(new THREE.PlaneGeometry(170, 170), new THREE.MeshLambertMaterial({ map: cloth }));
table.rotation.x = -Math.PI / 2; table.position.y = TABLE; table.receiveShadow = true;
scene.add(table);

function grain(c, w, h, base) {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 520; i++) {
    const y = rnd() * h, a = 3 + rnd() * 16, f = 0.5 + rnd() * 1.4, o = rnd() * 9;
    c.strokeStyle = rnd() < 0.7 ? `rgba(112,60,22,${0.04 + rnd() * 0.13})` : `rgba(255,226,170,${rnd() * 0.16})`;
    c.lineWidth = (0.6 + rnd() * 3.4) * w / 1024;
    c.beginPath();
    for (let x = 0; x <= w; x += w / 24) c.lineTo(x, y + Math.sin(x / w * 6.28 * f + o) * a);
    c.stroke();
  }
}

// Painted top. Drawn as a plan view: board x → right, board z → down.
const SIZE = 2048, U = SIZE / (2 * HALF);
const wood = document.createElement('canvas'); wood.width = wood.height = SIZE;
grain(wood.getContext('2d'), SIZE, SIZE, '#d9a566');
const topTex = paint(SIZE, SIZE, () => {});
topTex.wrapS = topTex.wrapT = THREE.RepeatWrapping;
topTex.repeat.set(1 / (2 * HALF), 1 / (2 * HALF)); topTex.offset.set(0.5, 0.5);

function paintBoard() {
  const c = topTex.image.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(wood, 0, 0);
  c.setTransform(U, 0, 0, U, SIZE / 2, SIZE / 2);
  c.lineCap = c.lineJoin = 'round';
  const cream = '#fbeecb', dark = '#4a2a14';
  const line = (pts, color, width, close) => {
    c.strokeStyle = color; c.lineWidth = width; c.beginPath();
    pts.forEach(p => c.lineTo(...p)); if (close) c.closePath(); c.stroke();
  };
  const disc = (x, z, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, z, r, 0, 7); c.fill(); };
  // border
  c.strokeStyle = dark; c.lineWidth = 0.1; c.strokeRect(-7.95, -7.95, 15.9, 15.9);
  // the cross
  line(TRACK, dark, 1.14, true); line(TRACK, cream, 0.98, true);
  for (let k = 0; k < 4; k++) {
    const col = COLORS[hue(k)], at = p => spin(p, k);
    line([at([0, 7]), at([0, 3])], dark, 1.14); line([at([0, 7]), at([0, 3])], col, 0.98);
    disc(...at([-2, 7]), 0.57, dark); disc(...at([-2, 7]), 0.49, col); // start hole
    // base: a painted diamond, with a stripe to its start hole
    const d = 2.15, [bx, bz] = [-5.2, 5.2];
    line([at([-4, 6.6]), at([-2.75, 6.95])], dark, 0.26); line([at([-4, 6.6]), at([-2.75, 6.95])], col, 0.14);
    const dia = [[bx, bz - d], [bx + d, bz], [bx, bz + d], [bx - d, bz]].map(at);
    c.beginPath(); dia.forEach(p => c.lineTo(...p)); c.closePath();
    c.fillStyle = col; c.fill(); c.strokeStyle = dark; c.lineWidth = 0.09; c.stroke();
    c.beginPath(); dia.forEach(([x, z]) => { const [ox, oz] = at([bx, bz]); c.lineTo(ox + (x - ox) * 0.86, oz + (z - oz) * 0.86); });
    c.closePath(); c.strokeStyle = cream; c.lineWidth = 0.06; c.stroke();
    // star point towards the inner corner hole
    const tri = [[0, 0], [-0.62, 0.05], [-1.42, 1.42], [-0.05, 0.62]].map(at);
    c.beginPath(); tri.forEach(p => c.lineTo(...p)); c.closePath(); c.fillStyle = col; c.fill();
    c.strokeStyle = dark; c.lineWidth = 0.06; c.stroke();
  }
  disc(0, 0, 0.74, dark); disc(0, 0, 0.67, cream);
  topTex.needsUpdate = true;
}

const holes = [...TRACK, [0, 0]];
for (let k = 0; k < 4; k++) { BASES.forEach(b => holes.push(spin(b, k))); for (let z = 3; z <= 6; z++) holes.push(spin([0, z], k)); }
{
  const s = new THREE.Shape(), r = 0.7, H = HALF - 0.06;
  s.moveTo(-H + r, -H); s.lineTo(H - r, -H); s.quadraticCurveTo(H, -H, H, -H + r); s.lineTo(H, H - r); s.quadraticCurveTo(H, H, H - r, H);
  s.lineTo(-H + r, H); s.quadraticCurveTo(-H, H, -H, H - r); s.lineTo(-H, -H + r); s.quadraticCurveTo(-H, -H, -H + r, -H);
  for (const [x, z] of holes) { const p = new THREE.Path(); p.absarc(x, -z, HOLE, 0, Math.PI * 2, true); s.holes.push(p); }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.61, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 3, curveSegments: 14 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, -0.68, 0);
  const side = new THREE.MeshStandardMaterial({ color: '#9a6232', roughness: 0.55 });
  const board = new THREE.Mesh(geo, [new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.5 }), side]);
  board.receiveShadow = true;
  // a plain slab casts the board's shadow, which is far cheaper than all those holes
  const slab = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 0.12, 0.66, HALF * 2 + 0.12), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  slab.position.y = -0.43; slab.castShadow = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshLambertMaterial({ color: '#5a3216' }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.3; 
  scene.add(board, floor, slab);
}

/* ---------- marbles ---------- */
const ballGeo = new THREE.SphereGeometry(BALL, 40, 28);
const ballMats = COLORS.map((col, i) => new THREE.MeshPhysicalMaterial({
  roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.5,
  map: paint(256, 128, (c, w, h) => {
    c.fillStyle = col; c.fillRect(0, 0, w, h);
    c.strokeStyle = STRIPES[i]; c.lineCap = 'round';
    [[0.3, 9], [0.62, 4]].forEach(([y, lw]) => {
      c.lineWidth = lw; c.beginPath();
      for (let x = -10; x <= w + 10; x += 6) c.lineTo(x, h * y + Math.sin(x / w * Math.PI * 4 + i) * h * 0.13);
      c.stroke();
    });
  }),
}));
const balls = [0, 1, 2, 3].map(seat => [0, 1, 2, 3].map(m => {
  const b = new THREE.Mesh(ballGeo, ballMats[seat]);
  b.castShadow = b.receiveShadow = true;
  b.rotation.set(seat + m * 1.7, m * 2.3, seat * 0.8);
  scene.add(b); return b;
}));
function placeBalls() {
  balls.forEach((row, s) => row.forEach((b, m) => {
    b.material = ballMats[hue(s)]; b.visible = game.seats.includes(s);
    b.position.copy(spot(s, game.pos[s][m], m));
  }));
}

/* ---------- die and its leather mat ---------- */
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]],
  5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
const FACES = [2, 5, 1, 6, 3, 4]; // +x -x +y -y +z -z
const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const die = new THREE.Mesh(new RoundedBoxGeometry(DIE * 2, DIE * 2, DIE * 2, 5, 0.2), FACES.map(n => new THREE.MeshPhysicalMaterial({
  roughness: 0.25, clearcoat: 0.6,
  map: paint(256, 256, (c, w) => {
    c.fillStyle = '#fbf4e2'; c.fillRect(0, 0, w, w);
    for (const [x, y] of PIPS[n]) { c.fillStyle = n === 1 ? '#b8321f' : '#20303f'; c.beginPath(); c.arc(w / 2 + x * 62, w / 2 + y * 62, n === 1 ? 34 : 25, 0, 7); c.fill(); }
  }),
})));
die.castShadow = true;
const mat = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.06, 0.12, 64), new THREE.MeshStandardMaterial({ color: '#7a3b22', roughness: 0.75 }));
const stitch = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.025, 6, 80), new THREE.MeshStandardMaterial({ color: '#e9c998', roughness: 0.8 }));
stitch.rotation.x = Math.PI / 2; stitch.position.y = 0.06; mat.add(stitch);
mat.receiveShadow = mat.castShadow = true;
scene.add(mat, die);
const FLOOR = TABLE + 0.12;
const _m = new THREE.Matrix4();
function seatDie(bounce) { // lowest corner always rests on the mat
  const e = _m.makeRotationFromQuaternion(die.quaternion).elements;
  die.position.y = FLOOR + bounce + Math.min(DIE * 1.45, (DIE - 0.2) * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) + 0.2);
}
const facing = (n, yaw) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
  .multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...NORMALS[FACES.indexOf(n)]), new THREE.Vector3(0, 1, 0)));
die.quaternion.copy(facing(6, 0.4));

/* ---------- landing marker ---------- */
const markers = Array.from({ length: 4 }, () => {
  const r = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.075, 10, 40), new THREE.MeshBasicMaterial({ color: '#20303f' }));
  r.rotation.x = -Math.PI / 2; r.visible = false; scene.add(r); return r;
});
function mark(moves) {
  markers.forEach((r, i) => { r.visible = i < moves.length; if (r.visible) { r.position.copy(spot(moves[i].seat, moves[i].to, moves[i].marble)); r.position.y = 0.06; } });
  wake();
}

/* ---------- camera ---------- */
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enablePan: false, enableDamping: true, minPolarAngle: 0.02, maxPolarAngle: 1.25, rotateSpeed: 0.6 });
controls.addEventListener('change', () => wake(400, false));
let overhead = false, sharpness = 1.5;
function fit(keepAngle) {
  const w = innerWidth, h = innerHeight, narrow = w <= 760;
  renderer.setPixelRatio(Math.min(devicePixelRatio, sharpness));
  renderer.setSize(w, h, false);
  const beside = (narrow ? w : w - 210) / h > 0.98;
  const spotX = beside ? 11.2 : 0, spotZ = beside ? 3.5 : 11.2;
  mat.position.set(spotX, TABLE + 0.06, spotZ); die.position.x = spotX; die.position.z = spotZ; seatDie(0);
  const safe = narrow ? { l: 8, r: 8, t: 134, b: 76 } : { l: 208, r: 14, t: 66, b: 74 };
  const dir = keepAngle ? camera.position.clone().normalize()
    : new THREE.Vector3().setFromSphericalCoords(1, overhead ? 0.02 : narrow ? 0.5 : 0.68, 0);
  const pts = [];
  for (const x of [-HALF, HALF]) for (const z of [-HALF, HALF]) pts.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, TABLE, z));
  for (const a of [-2, 2]) pts.push(new THREE.Vector3(spotX + a, TABLE, spotZ), new THREE.Vector3(spotX, TABLE, spotZ + a));
  camera.clearViewOffset(); camera.aspect = w / h; camera.updateProjectionMatrix();
  let lo = 15, hi = 140, box;
  const v = new THREE.Vector3();
  const measure = d => {
    camera.position.copy(dir).multiplyScalar(d); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    box = [1e9, -1e9, 1e9, -1e9];
    for (const p of pts) { v.copy(p).project(camera); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; box = [Math.min(box[0], x), Math.max(box[1], x), Math.min(box[2], y), Math.max(box[3], y)]; }
    return box[1] - box[0] <= w - safe.l - safe.r && box[3] - box[2] <= h - safe.t - safe.b;
  };
  for (let i = 0; i < 22; i++) { const d = (lo + hi) / 2; if (measure(d)) hi = d; else lo = d; }
  measure(hi);
  camera.setViewOffset(w, h, (box[0] + box[1]) / 2 - (safe.l + w - safe.r) / 2, (box[2] + box[3]) / 2 - (safe.t + h - safe.b) / 2, w, h);
  scene.fog.near = hi * 1.1; scene.fog.far = hi * 2.6;
  controls.minDistance = hi * 0.4; controls.maxDistance = hi * 1.25;
  controls.update(); wake();
}

/* ---------- clock: tweens drive the whole game, so pausing them pauses it ---------- */
let tweens = [], awakeUntil = 0, last = 0;
const wake = (ms = 400, moved = true) => { if (moved) renderer.shadowMap.needsUpdate = true; awakeUntil = Math.max(awakeUntil, performance.now() + ms); };
const tween = (ms, step) => new Promise(done => { tweens.push({ t: 0, ms, step, done }); });
const wait = ms => tween(ms / prefs.speed, null);
const paused = () => !!document.querySelector('dialog[open]');
function tick(dt) {
  if (paused()) return;
  for (const w of [...tweens]) {
    w.t += dt; const k = Math.min(1, w.t / w.ms);
    w.step?.(k);
    if (k === 1) { tweens.splice(tweens.indexOf(w), 1); w.done(); }
    if (w.step) wake(100);
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  tick(Math.min(250, now - last)); last = now;
  controls.update();
  if (now < awakeUntil) { renderer.render(scene, camera); placeTags(); pace(now); } else lastDraw = 0;
}
// Slow graphics? Trade a little sharpness for smooth motion.
let lastDraw = 0, slow = 0, drawn = 0;
function pace(now) {
  if (lastDraw && now - lastDraw < 1000) { slow += now - lastDraw; drawn++; }
  lastDraw = now;
  if (drawn < 20) return;
  if (slow / drawn > 26 && sharpness > 0.75) {
    sharpness = Math.max(0.75, Math.min(sharpness, devicePixelRatio) - 0.25);
    renderer.setPixelRatio(Math.min(devicePixelRatio, sharpness));
  }
  slow = drawn = 0;
}

/* ---------- sound ---------- */
let ac;
function tap(freq, len, vol, type = 'sine', when = 0, slide = 1) {
  if (!prefs.sound || !ac) return;
  const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
}
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
function unlock() { try { ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume(); } catch { /* no audio */ } }
const sfx = {
  hop: () => { tap(1250 + Math.random() * 250, 0.05, 0.09, 'triangle'); tap(310, 0.06, 0.1); },
  knock: v => tap(150 + Math.random() * 60, 0.07, 0.22 * v, 'triangle', 0, 0.6),
  bump: () => { tap(1700, 0.09, 0.16, 'triangle'); tap(520, 0.45, 0.12, 'sine', 0.05, 0.3); },
  home: () => [523, 659, 784].forEach((f, i) => tap(f, 0.25, 0.09, 'triangle', i * 0.08)),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tap(f, 0.35, 0.11, 'triangle', i * 0.13)),
};

/* ---------- animation ---------- */
async function throwDie(n) {
  const x1 = mat.position.x, z1 = mat.position.z, end = facing(n, Math.random() * 6.28);
  const axis = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).normalize();
  const ox = (Math.random() - 0.5) * 2.4, oz = 3.2, q = new THREE.Quaternion();
  const hits = [0.42, 0.72, 0.9]; let hit = 0;
  await tween((calm ? 250 : 950) / Math.sqrt(prefs.speed), k => {
    const e = 1 - (1 - k) ** 2.4;
    const seg = [[0, 0.42, 3.2], [0.42, 0.72, 1.1], [0.72, 0.9, 0.35], [0.9, 1.001, 0]].find(s => k < s[1]) ?? [0, 1, 0];
    const u = (k - seg[0]) / (seg[1] - seg[0]);
    const y = seg[0] === 0 ? seg[2] * (1 - u * u) : seg[2] * 4 * u * (1 - u);
    die.position.x = x1 + ox * (1 - e); die.position.z = z1 + oz * (1 - e);
    die.quaternion.copy(q.setFromAxisAngle(axis, (1 - e) * 13)).multiply(end);
    seatDie(calm ? 0 : y);
    if (hit < 3 && k >= hits[hit]) { sfx.knock(1 - hit * 0.3); hit++; }
  });
}
function hop(ball, to, ms, height) {
  const from = ball.position.clone(), axis = new THREE.Vector3(to.z - from.z, 0, from.x - to.x).normalize();
  const q0 = ball.quaternion.clone(), q = new THREE.Quaternion(), angle = from.distanceTo(to) / BALL;
  return tween(ms, k => {
    ball.position.lerpVectors(from, to, k); ball.position.y += (calm ? 0.2 : height) * 4 * k * (1 - k);
    ball.quaternion.copy(q.setFromAxisAngle(axis, k * angle)).multiply(q0);
  });
}
async function playMove(mv) {
  const ball = balls[mv.seat][mv.marble];
  for (const p of mv.path) {
    const to = spot(mv.seat, p, mv.marble), far = ball.position.distanceTo(to);
    await hop(ball, to, (150 + far * 45) / prefs.speed, 0.35 + far * 0.18);
    if (p !== mv.to || !mv.bump) sfx.hop();
  }
  applyMove(game, mv);
  if (mv.bump) {
    sfx.bump();
    const { seat, marble } = mv.bump;
    await hop(balls[seat][marble], spot(seat, BASE, marble), 620 / prefs.speed, 3);
    sfx.hop();
  }
  if (mv.kind === 'home') sfx.home();
  showPlayers();
}

/* ---------- words and scores ---------- */
function say(text) { $('say').textContent = text; $('say').hidden = !text; }
function shout(text) { const s = $('shout'); s.textContent = text; s.classList.remove('on'); void s.offsetWidth; s.classList.add('on'); }
function showPlayers() {
  $('players').replaceChildren(...game.seats.map(s => {
    const li = document.createElement('li'), n = game.pos[s].filter(isHome).length;
    li.style.setProperty('--c', COLORS[hue(s)]);
    if (s === game.turn && game.winner === null) { li.className = 'on'; li.setAttribute('aria-current', 'true'); }
    li.innerHTML = `<i></i><b>${NAMES[s]}</b><span class="pips" role="img" aria-label="${n} of 4 home">${[0, 1, 2, 3].map(i => `<u class="${i < n ? 'in' : ''}"></u>`).join('')}</span>`;
    return li;
  }));
}

/* ---------- your turn ---------- */
let rollNow = null, pick = null; // pick: { moves, chosen, done }
function askRoll() {
  $('roll').hidden = false;
  if (document.activeElement === document.body) $('roll').focus({ preventScroll: true });
  return new Promise(done => { rollNow = () => { rollNow = null; $('roll').hidden = true; document.activeElement?.blur?.(); done(); }; });
}
$('roll').onclick = () => rollNow?.();

const WORD = { out: 'Out', move: 'Move', home: 'Home', center: 'Center', leave: 'Here' };
const word = mv => mv.bump ? 'Bump' : WORD[mv.kind];
let tags = [];
function askMove(moves) { return new Promise(done => { pick = { moves, chosen: null, done }; showTags(); }); }
// One tag per marble; if that marble has several places to go, tags move to the holes.
function showTags() {
  const groups = pick.chosen === null
    ? [...new Set(pick.moves.map(m => m.marble))].map(b => pick.moves.filter(m => m.marble === b))
    : pick.moves.filter(m => m.marble === pick.chosen).map(m => [m]);
  tags = groups.map((moves, i) => {
    const el = document.createElement('button'), mv = moves[0], atHole = pick.chosen !== null;
    const label = moves.length > 1 ? 'Choose' : word(mv);
    el.textContent = `${i + 1} ${label}`;
    el.setAttribute('aria-label', `${i + 1}: ${moves.map(m => m.bump ? `bump ${NAMES[m.bump.seat]}` : label.toLowerCase()).join(' or ')}`);
    const preview = () => mark(moves), clear = () => mark(pick?.chosen != null ? pick.moves.filter(m => m.marble === pick.chosen) : []);
    el.onpointerenter = el.onfocus = preview; el.onpointerleave = el.onblur = clear;
    el.onclick = () => choose(moves);
    const pos = atHole ? spot(mv.seat, mv.to, mv.marble) : balls[mv.seat][mv.marble].position;
    return { el, moves, pos };
  });
  $('tags').replaceChildren(...tags.map(t => t.el));
  tags.forEach(t => { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; });
  mark(pick.chosen !== null ? tags.flatMap(t => t.moves) : []);
  placeTags();
}
function choose(moves) {
  if (!pick) return;
  if (moves.length > 1) { pick.chosen = moves[0].marble; say('Pick where it goes'); showTags(); return; }
  const { done } = pick; clearPick(); done(moves[0]);
}
function clearPick() { pick = null; tags = []; $('tags').replaceChildren(); mark([]); }

const _v = new THREE.Vector3();
function screen(p, lift = 0) { _v.copy(p); _v.y += lift; _v.project(camera); return [(_v.x + 1) / 2 * innerWidth, (1 - _v.y) / 2 * innerHeight]; }
function placeTags() {
  const done = [];
  for (const t of tags.map(t => { const [x, y] = screen(t.pos, 0.5); return { t, x: Math.min(innerWidth - t.w - 4, Math.max(4, x - t.w / 2)), y: y - t.h - 5 }; }).sort((a, b) => b.y - a.y)) {
    for (let i = 0; i < 6; i++) {
      const o = done.find(o => t.x < o.x + o.t.w + 3 && o.x < t.x + t.t.w + 3 && t.y < o.y + o.t.h + 3 && o.y < t.y + t.t.h + 3);
      if (!o) break; t.y = o.y - t.t.h - 4;
    }
    t.t.el.style.transform = `translate(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px)`; done.push(t);
  }
}
// What's under the pointer: a marble you can move, a landing hole, or the die
function under(e) {
  if (rollNow) { const [x, y] = screen(die.position); if (Math.hypot(x - e.clientX, y - e.clientY) < 60) return { roll: true }; }
  let best = null, near = 26;
  for (const t of tags) { const [x, y] = screen(t.pos), d = Math.hypot(x - e.clientX, y - e.clientY); if (d < near) { near = d; best = t; } }
  return best;
}
let down = null, over = null;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 7) return;
  const u = under(e);
  if (u?.roll) rollNow(); else if (u) choose(u.moves);
  else if (pick && pick.chosen !== null) { pick.chosen = null; say('Pick a marble'); showTags(); }
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  const u = under(e); canvas.style.cursor = u ? 'pointer' : 'grab';
  if (u !== over && pick) mark(u?.moves ?? (pick.chosen !== null ? tags.flatMap(t => t.moves) : []));
  over = u;
});
addEventListener('keydown', e => {
  if (paused() || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === ' ' && rollNow && (document.activeElement === document.body || document.activeElement === canvas)) { e.preventDefault(); rollNow(); }
  else if (tags[e.key - 1]) choose(tags[e.key - 1].moves);
  else if (e.key === 'Escape' && pick && pick.chosen !== null) { pick.chosen = null; say('Pick a marble'); showTags(); }
});

/* ---------- the game ---------- */
const save = () => store.set('game', game && game.winner === null ? { game, match } : null);
function describe(mv) {
  const me = mv.seat === 0, who = NAMES[mv.seat];
  if (mv.bump) return mv.bump.seat === 0 ? `${who} sends your marble back to base` : `${me ? 'You send' : who + ' sends'} ${NAMES[mv.bump.seat]} back to base`;
  if (mv.kind === 'center') return `${me ? 'You take' : who + ' takes'} the center hole`;
  if (mv.kind === 'home') return `${me ? 'You get' : who + ' gets'} a marble home`;
  if (mv.kind === 'out') return `${me ? 'You bring' : who + ' brings'} a marble out`;
  return '';
}
async function run() {
  // Starting another game drops every pending tween and prompt, so an old loop simply never wakes.
  while (game.winner === null) {
    const seat = game.turn, me = seat === 0;
    showPlayers();
    if (me) { say(game.again ? 'You rolled a 6. Go again' : 'Your turn'); await askRoll(); }
    else { say(game.again ? `${NAMES[seat]} goes again` : `${NAMES[seat]}’s turn`); await wait(350); }
    const n = 1 + Math.floor(Math.random() * 6);
    game.stats[seat].rolls++;
    await throwDie(n);
    const moves = legalMoves(game, seat, n);
    say(`${me ? 'You' : NAMES[seat]} rolled a ${n}`);
    if (!moves.length) {
      const stuck = game.pos[seat].every(p => p === BASE || isHome(p)) && game.pos[seat].includes(BASE);
      say(`${me ? 'You' : NAMES[seat]} rolled a ${n}. ${me && stuck ? 'You need a 1 or 6 to come out' : 'No move'}`);
      await wait(me ? 1100 : 700);
    } else {
      let mv;
      if (!me) { await wait(350); mv = chooseMove(game, moves, match.level); }
      else if (moves.length === 1 && prefs.auto) { await wait(350); mv = moves[0]; }
      else { say(`You rolled a ${n}. Pick a marble`); mv = await askMove(moves); }
      const text = describe(mv); if (text) say(text);
      await playMove(mv);
      if (mv.kind === 'center') shout('Wahoo!');
      await wait(mv.bump ? 700 : text ? 450 : 200);
    }
    game.again = n === 6;
    if (n !== 6 && game.winner === null) game.turn = nextSeat(game);
    save();
  }
  finish();
}
async function finish() {
  const w = game.winner, s = game.stats[0];
  showPlayers(); say(''); sfx.win(); shout('Wahoo!');
  if (!calm) for (let r = 0; r < 3; r++) await Promise.all(balls[w].map((b, m) => tween(140 * m + 1, null).then(() => hop(b, spot(w, game.pos[w][m], m), 380, 1.4))));
  $('t-end').textContent = w === 0 ? 'You win!' : `${NAMES[w]} wins`;
  const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
  $('end-text').textContent = `You rolled ${times(s.rolls)}, sent a rival back ${s.bumps ? times(s.bumps) : 'not once'}, and got sent back ${s.bumped ? times(s.bumped) : 'not once'}.`;
  $('d-end').showModal();
}
function begin(saved) {
  tweens = []; rollNow = null; clearPick(); $('roll').hidden = true;
  if (saved) ({ game, match } = saved);
  else {
    match = { level: prefs.level, color: prefs.color };
    const seats = [[0, 2], [0, 1, 2], [0, 1, 2, 3]][prefs.foes - 1];
    game = newGame(seats, seats[Math.floor(Math.random() * seats.length)]);
  }
  paintBoard(); placeBalls(); fit(true); showPlayers(); save(); run();
}

/* ---------- menus ---------- */
const form = $('d-new').querySelector('form');
function openNew() {
  for (const k of ['foes', 'level', 'color']) form.elements[k].value = prefs[k];
  form.elements.auto.checked = prefs.auto;
  $('resume').hidden = !(playing && game.winner === null) && !savedGame;
  $('d-new').returnValue = '';
  $('d-new').showModal(); $('start').focus();
}
let playing = false, savedGame = store.get('game');
if (!Array.isArray(savedGame?.game?.pos) || !savedGame.match) savedGame = null;
$('d-new').addEventListener('close', () => {
  prefs.auto = form.elements.auto.checked;
  if ($('d-new').returnValue === 'start') {
    for (const k of ['foes', 'level', 'color']) prefs[k] = +form.elements[k].value;
    playing = true; savedGame = null; begin();
  } else if (!playing) { playing = true; begin(savedGame); savedGame = null; }
  savePrefs(); wake();
});
$('d-end').addEventListener('close', () => { if ($('d-end').returnValue === 'again') openNew(); });
$('b-new').onclick = openNew;
$('b-rules').onclick = () => $('d-rules').showModal();
$('b-view').onclick = () => { overhead = !overhead; fit(); };
$('b-view').title = 'Switch between tilted and overhead';
const labels = () => { $('b-speed').textContent = `Speed ${prefs.speed}×`; $('b-sound').textContent = prefs.sound ? 'Sound on' : 'Sound off'; };
$('b-speed').onclick = () => { prefs.speed = { 1: 2, 2: 4 }[prefs.speed] ?? 1; labels(); savePrefs(); };
$('b-sound').onclick = () => { prefs.sound = !prefs.sound; labels(); savePrefs(); };

/* ---------- go ---------- */
labels();
match = savedGame?.match ?? { level: prefs.level, color: prefs.color };
game = savedGame?.game ?? newGame([0, 1, 2, 3]);
paintBoard(); placeBalls(); showPlayers(); fit();
addEventListener('resize', () => fit(true));
requestAnimationFrame(frame);
openNew();
