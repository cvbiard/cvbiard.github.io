import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BASE, LAST, CENTER, isHome, newGame, legalMoves, backMoves, applyMove, nextSeat, chooseMove, MODS, income, stockShop, buy, chooseBuy, resale, sell, saleHelps, chooseSale, upgrade, canReroll, rerollCost, chooseReroll, SLOTS, full, bumps, paidOuts, outCost, chooseSwap, chooseOut, sameMove, versatile } from './rules.js?v=16';
import { openRoom, joinRoom, random } from './net.js?v=14';

const $ = id => document.getElementById(id);
const COLORS = ['#cf3a2b', '#2a5fc0', '#efb21e', '#1f7a4a'];
const STRIPES = ['#ffd9c8', '#a9dcff', '#a4521a', '#c9f0a0'];
const LEVELS = ['Easy', 'Fair', 'Sharp'];
const NAMES = ['Walt', 'Opal', 'Dewey', 'Mabel']; // computer players, by seat
const HALF = 10.4, HOLE = 0.36, BALL = 0.39, REST = 0.17, DIE = 0.62, TABLE = -0.75;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- saved choices and game ---------- */
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('wahoo-' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('wahoo-' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const prefs = Object.assign({ mode: 0, foes: 3, level: 1, color: 0, auto: true, speed: 1, sound: true }, store.get('prefs'));
const savePrefs = () => store.set('prefs', prefs);
let game = null;
let match = { level: 1, color: 0 }; // settings of the game on the table
let me = 0; // my seat. Everyone sees their own seat nearest to them.
const view = seat => (seat - me + 4) % 4;
const hue = seat => (match.color + seat) % 4;

/* ---------- where the holes are ---------- */
const spin = ([x, z], k) => { for (; k > 0; k--) [x, z] = [-z, x]; return [x, z]; };
const TRACK = [];
for (let k = 0; k < 4; k++) {
  const run = [[0, 9], [-1, 9], [-2, 9]];
  for (let z = 9; z >= 3; z--) run.push([-3, z]);
  for (let x = -4; x >= -9; x--) run.push([x, 3]);
  run.push([-9, 2], [-9, 1]);
  run.forEach(p => TRACK.push(spin(p, k)));
}
const BASES = [[-6.6, 5.5], [-7.7, 6.6], [-5.5, 6.6], [-6.6, 7.7]];
function spot(seat, p, m) {
  const [x, z] = p === BASE ? spin(BASES[m], view(seat)) : p === CENTER ? [0, 0]
    : p > LAST ? spin([0, 9 - (p - LAST)], view(seat)) : TRACK[(view(seat) * 18 + 3 + p) % 72];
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
Object.assign(sun.shadow.camera, { left: -18.5, right: 18.5, top: 18.5, bottom: -18.5, near: 2, far: 50 });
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
  c.strokeStyle = dark; c.lineWidth = 0.1; c.strokeRect(0.45 - HALF, 0.45 - HALF, 2 * HALF - 0.9, 2 * HALF - 0.9);
  // the cross
  line(TRACK, dark, 1.14, true); line(TRACK, cream, 0.98, true);
  for (let k = 0; k < 4; k++) {
    const col = COLORS[hue(k + me)], at = p => spin(p, k);
    line([at([0, 9]), at([0, 5])], dark, 1.14); line([at([0, 9]), at([0, 5])], col, 0.98);
    disc(...at([-3, 9]), 0.57, dark); disc(...at([-3, 9]), 0.49, col); // start hole
    // base: a painted diamond, with a stripe to its start hole
    const d = 2.15, [bx, bz] = [-6.6, 6.6];
    line([at([-5.35, 8.2]), at([-3.75, 8.82])], dark, 0.26); line([at([-5.35, 8.2]), at([-3.75, 8.82])], col, 0.14);
    const dia = [[bx, bz - d], [bx + d, bz], [bx, bz + d], [bx - d, bz]].map(at);
    c.beginPath(); dia.forEach(p => c.lineTo(...p)); c.closePath();
    c.fillStyle = col; c.fill(); c.strokeStyle = dark; c.lineWidth = 0.09; c.stroke();
    c.beginPath(); dia.forEach(([x, z]) => { const [ox, oz] = at([bx, bz]); c.lineTo(ox + (x - ox) * 0.86, oz + (z - oz) * 0.86); });
    c.closePath(); c.strokeStyle = cream; c.lineWidth = 0.06; c.stroke();
    // star point towards the inner corner hole
    const tri = [[0, 0], [-0.85, 0.05], [-2.4, 2.4], [-0.05, 0.85]].map(at);
    c.beginPath(); tri.forEach(p => c.lineTo(...p)); c.closePath(); c.fillStyle = col; c.fill();
    c.strokeStyle = dark; c.lineWidth = 0.06; c.stroke();
  }
  disc(0, 0, 0.74, dark); disc(0, 0, 0.67, cream);
  topTex.needsUpdate = true;
}

const holes = [...TRACK, [0, 0]];
for (let k = 0; k < 4; k++) { BASES.forEach(b => holes.push(spin(b, k))); for (let z = 5; z <= 8; z++) holes.push(spin([0, z], k)); }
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
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshLambertMaterial({ color: '#5a3216' }));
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
  dressBalls();
}
// Party Mode: a ring around a marble with one coloured section per modifier
const rings = balls.map(row => row.map(() => { const g = new THREE.Group(); scene.add(g); return g; }));
const ringMats = Object.fromEntries(Object.entries(MODS).map(([id, m]) => [id, new THREE.MeshBasicMaterial({ color: m.color })]));
const ringGeos = Object.keys(MODS).map((_, i) => new THREE.TorusGeometry(0.5, 0.1, 10, 40, Math.PI * 2 / (i + 1)));
function dressBalls() {
  rings.forEach((row, s) => row.forEach((g, m) => {
    const ids = game.party && game.seats.includes(s) ? game.mods[s][m] : [];
    g.clear();
    ids.forEach((id, i) => {
      const r = new THREE.Mesh(ringGeos[ids.length - 1], ringMats[id]);
      r.rotation.set(-Math.PI / 2, 0, Math.PI * 2 * i / ids.length); g.add(r);
    });
  }));
  wake();
}
const followBalls = () => rings.forEach((row, s) => row.forEach((g, m) => { if (g.children.length) { g.position.copy(balls[s][m].position); g.position.y -= REST - 0.09; } }));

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

/* ---------- whose turn: a bright frame around their base ---------- */
const turnFrame = new THREE.Group();
for (const [outer, inner, y, color] of [[2.78, 2.14, 0.012, '#20303f'], [2.68, 2.24, 0.02, '#fff8e0']]) {
  const s = new THREE.Shape(), h = new THREE.Path();
  for (const [x, z] of [[0, 1], [1, 0], [0, -1], [-1, 0], [0, 1]]) { s.lineTo(x * outer, z * outer); h.lineTo(x * inner, z * inner); }
  s.holes.push(h);
  const f = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  f.rotation.x = -Math.PI / 2; f.position.y = y; turnFrame.add(f);
}
scene.add(turnFrame);
function frameTurn() {
  turnFrame.visible = game.winner === null;
  const [x, z] = spin([-6.6, 6.6], view(game.turn)); turnFrame.position.set(x, 0, z);
  wake();
}

/* ---------- landing marker ---------- */
const markers = Array.from({ length: 16 }, () => {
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
  const spotX = beside ? HALF + 2.8 : 0, spotZ = beside ? 3.5 : HALF + 2.8;
  mat.position.set(spotX, TABLE + 0.06, spotZ); die.position.x = spotX; die.position.z = spotZ; seatDie(0);
  const safe = narrow ? { l: 8, r: 8, t: 150, b: 76 } : { l: 208, r: 14, t: 66, b: 74 };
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
const speed = () => (online?.role === 'guest' ? online.speed : prefs.speed) * (queue.length > 4 ? 4 : 1);
const wait = ms => tween(ms / speed(), null);
const dialogOpen = () => !!document.querySelector('dialog[open]');
const paused = () => !online?.started && dialogOpen(); // friends don't stop for your menus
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
  if (now < awakeUntil) { followBalls(); renderer.render(scene, camera); placeTags(); pace(now); } else lastDraw = 0;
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

// Browsers stop drawing hidden tabs, but an online game has to keep going.
setInterval(() => { if (document.hidden && online?.started) tick(500); }, 500);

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
  buy: () => [1320, 1760].forEach((f, i) => tap(f, 0.3, 0.1, 'triangle', i * 0.09)),
  home: () => [523, 659, 784].forEach((f, i) => tap(f, 0.25, 0.09, 'triangle', i * 0.08)),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tap(f, 0.35, 0.11, 'triangle', i * 0.13)),
};

/* ---------- animation ---------- */
async function throwDie(n) {
  const x1 = mat.position.x, z1 = mat.position.z, end = facing(n, Math.random() * 6.28);
  const axis = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).normalize();
  const ox = (Math.random() - 0.5) * 2.4, oz = 3.2, q = new THREE.Quaternion();
  const hits = [0.42, 0.72, 0.9]; let hit = 0;
  await tween((calm ? 250 : 950) / Math.sqrt(speed()), k => {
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
  peek(null);
  applyMove(game, mv);
  if (mv.kind === 'swap') {
    const o = mv.other;
    await Promise.all([hop(ball, spot(mv.seat, mv.to, mv.marble), 800 / speed(), 1.6), hop(balls[o.seat][o.marble], spot(o.seat, o.to, o.marble), 800 / speed(), 3.2)]);
    sfx.hop();
  }
  for (const p of mv.path) {
    const to = spot(mv.seat, p, mv.marble), far = ball.position.distanceTo(to);
    await hop(ball, to, (150 + far * 45) / speed(), 0.35 + far * 0.18);
    const hit = mv.door && p === 0 ? mv.door : p === mv.to && mv.bump;
    if (!hit) { sfx.hop(); continue; }
    sfx.bump();
    await hop(balls[hit.seat][hit.marble], spot(hit.seat, BASE, hit.marble), 620 / speed(), 3);
    sfx.hop();
  }
  if (mv.kind === 'home') sfx.home();
  showPlayers();
}

/* ---------- words and scores ---------- */
const nameOf = seat => seat === me ? 'You' : match.names?.[seat] || NAMES[seat];
const does = (seat, verb) => seat === me ? `You ${verb}` : `${nameOf(seat)} ${verb}s`;
const whose = (seat, by) => seat === me ? 'your' : seat === by ? 'their own' : `${nameOf(seat)}’s`;
function say(text) { $('say').textContent = text; $('say').hidden = !text; }
function shout(text) { const s = $('shout'); s.textContent = text; s.classList.remove('on'); void s.offsetWidth; s.classList.add('on'); }
function make(tag, props = {}, ...kids) { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; }
function showPlayers() {
  frameTurn();
  $('players').replaceChildren(...[...game.seats].sort((a, b) => view(a) - view(b)).map(s => {
    const n = game.pos[s].filter(isHome).length, away = match.away?.includes(s);
    const pips = make('span', { className: 'pips' }, ...[0, 1, 2, 3].map(i => make('u', { className: i < n ? 'in' : '' })));
    pips.setAttribute('role', 'img'); pips.setAttribute('aria-label', `${n} of 4 home${game.party ? `, $${game.money[s]}` : ''}`);
    if (game.party) { pips.classList.add('party'); pips.append(make('span', { className: 'cash', textContent: `$${game.money[s]}` })); }
    const li = make('li', {}, make('i'), make('b', { textContent: nameOf(s) + (away ? ' (away)' : '') }), ...(s !== me && !match.names?.[s] ? [make('small', { textContent: LEVELS[match.level], title: 'How well this computer player plays' })] : []), pips);
    li.style.setProperty('--c', COLORS[hue(s)]);
    if (s === game.turn && game.winner === null) { li.className = 'on'; li.setAttribute('aria-current', 'true'); }
    return li;
  }));
}
function describe(mv) {
  const by = mv.by ?? mv.seat, bumped = bumps(mv)[0]?.seat;
  if (mv.paid) return `${does(by, 'pay')} $${mv.paid} to bring a marble out${mv.bump ? ` and bump${by === me ? '' : 's'} ${whose(bumped, by)} marble` : ''}`;
  if (mv.kind === 'back') return `${does(by, 'move')} ${whose(mv.seat, by)} marble ${mv.ahead ? 'forward' : 'back'} ${mv.path.length}`
    + (mv.bump ? ` and bump${by === me ? '' : 's'} ${whose(bumped, by)} marble` : '');
  if (mv.door && mv.bump) return `${does(by, 'send')} two marbles back to base`;
  if (bumps(mv).length) return `${does(by, 'send')} ${whose(bumped, by)} marble back to base`;
  if (mv.kind === 'swap') return mv.other.seat === by ? `${does(by, 'swap')} two of ${by === me ? 'your' : 'their'} marbles` : `${does(by, 'swap')} places with ${whose(mv.other.seat, by)} marble`;
  if (mv.kind === 'stay') return does(by, 'stay') + ' put';
  if (mv.kind === 'reverse') return `${does(by, 'move')} a marble back ${mv.path.length}`;
  return { center: does(by, 'take') + ' the center hole', home: does(by, 'get') + ' a marble home', out: does(by, 'bring') + ' a marble out' }[mv.kind] ?? '';
}

/* ---------- your turn ---------- */
let rollNow = null, pick = null; // pick: { moves, chosen, done }
function askRoll() {
  $('roll').hidden = false;
  if (document.activeElement === document.body && !dialogOpen()) $('roll').focus({ preventScroll: true });
  return new Promise(done => { rollNow = () => { rollNow = null; $('roll').hidden = true; document.activeElement?.blur?.(); done(); }; });
}
$('roll').onclick = () => rollNow?.();

const WORD = { out: 'Out', move: 'Move', home: 'Home', center: 'Center', leave: 'Here', back: 'Back', reverse: 'Back', swap: 'Swap' };
const word = mv => bumps(mv).length ? 'Bump' : mv.ahead ? 'Forward' : WORD[mv.kind];
const key = mv => `${mv.seat}-${mv.marble}`;
let tags = [];
// Moving zero (or having no move at all) is a button; everything else is a tag on the board.
function askMove(all) {
  const stay = all.find(m => m.kind === 'stay'), moves = all.filter(m => m !== stay);
  return new Promise(done => {
    pick = { moves, stay: stay ?? null, chosen: null, done };
    $('stay').textContent = stay ? 'Stay put' : 'Pass'; $('stay').hidden = !stay && moves.length > 0;
    showTags();
  });
}
const chosenMoves = () => pick && pick.chosen !== null ? pick.moves.filter(m => key(m) === pick.chosen) : [];
// One tag per marble; if that marble has several places to go, tags move to the holes.
function showTags() {
  const zoomed = pick.chosen !== null;
  const groups = zoomed ? chosenMoves().sort((a, b) => (a.kind === 'reverse') - (b.kind === 'reverse')).map(m => [m])
    : [...new Set(pick.moves.map(key))].map(k => pick.moves.filter(m => key(m) === k));
  tags = groups.map((moves, i) => {
    const mv = moves[0], back = mv.kind === 'back', label = moves.length > 1 ? 'Choose' : word(mv);
    const many = zoomed && groups.length > 4, far = (mv.kind === 'reverse' ? '−' : '+') + mv.path.length; // lots of choices: show how far each goes
    const el = make('button', { textContent: back && !mv.bump && !pick.moves.some(m => m.ahead) ? i + 1 : many && mv.kind !== 'swap' ? (['Move', 'Back'].includes(label) ? far : `${far} ${label}`) : `${i + 1} ${label}` });
    el.setAttribute('aria-label', `${i + 1}: ${back ? `${whose(mv.seat, me)} marble ${moves.map(m => `${m.ahead ? 'forward' : 'back'} ${m.path.length}${m.bump ? `, bump ${nameOf(m.bump.seat)}` : ''}`).join(' or ')}`
      : moves.map(m => (bumps(m).length ? `bump ${bumps(m).map(b => nameOf(b.seat)).join(' and ')}` : m.kind === 'swap' ? `swap with ${m.other.seat === me ? 'your own marble' : nameOf(m.other.seat)}` : word(m).toLowerCase()) + (zoomed && ['move', 'reverse'].includes(m.kind) ? ` ${m.path.length}` : '')).join(' or ')}`);
    if (back) el.style.setProperty('--c', COLORS[hue(mv.seat)]), el.className = 'owned';
    el.onpointerenter = el.onfocus = () => mark(moves); el.onpointerleave = el.onblur = () => mark(chosenMoves());
    el.onclick = () => choose(moves);
    return { el, moves, pos: zoomed ? spot(mv.seat, mv.to, mv.marble) : balls[mv.seat][mv.marble].position };
  });
  $('tags').replaceChildren(...tags.map(t => t.el));
  tags.forEach(t => { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; });
  mark(chosenMoves());
  placeTags();
}
function choose(moves) {
  if (!pick) return;
  if (moves.length > 1) { pick.chosen = key(moves[0]); say('Pick where it goes'); showTags(); return; }
  const { done } = pick; clearPick(); done(moves[0]);
}
function unchoose() { if (pick && pick.chosen !== null) { pick.chosen = null; say('Pick a marble'); showTags(); } }
$('stay').onclick = () => { if (pick) { const { done, stay } = pick; clearPick(); done(stay); } };
function clearPick() { pick = null; $('stay').hidden = true; tags = []; $('tags').replaceChildren(); mark([]); }
function clearPrompts() { rollNow = null; $('roll').hidden = true; $('shop').hidden = true; offerSale(false); $('buy-out').hidden = true; clearPick(); }

/* ---------- Party Mode shop ---------- */
function askShop(shop) {
  const { offers, rerolls } = shop;
  const cash = game.money[me], used = game.mods[me][shop.marble].length, noRoom = full(game, me, shop.marble);
  $('wallet').textContent = `You have $${cash}`;
  $('slots').textContent = `This marble has ${used} of ${SLOTS} modifiers.${noRoom ? ' Sell one of them to make room.' : ''}`;
  return new Promise(done => {
    const pickOne = id => { $('shop').hidden = true; document.activeElement?.blur?.(); done(id); };
    $('offers').replaceChildren(...!offers.length ? [make('p', { textContent: 'You bought everything on offer.' })] : offers.map(id => {
      const { name, text, price: cost, color } = MODS[id], short = cost - cash;
      const b = make('button', { disabled: short > 0 || noRoom, onclick: () => pickOne(id) }, make('b', { textContent: name }), make('span', { textContent: text }),
        make('em', { textContent: short > 0 ? `$${cost}. You need $${short} more` : noRoom ? `$${cost}. No room` : `Buy for $${cost}` }));
      b.style.setProperty('--c', color); return b;
    }));
    $('leave-shop').onclick = () => pickOne(null);
    $('reroll').textContent = `Reroll for $${rerollCost(game, me, rerolls)}`; $('reroll').disabled = !canReroll(game, me, shop);
    $('reroll').onclick = () => { $('reroll').disabled = true; reply('reroll', true); }; // the shop is then asked again with new offers
    $('shop').hidden = false;
    if (!dialogOpen()) $('shop').focus({ preventScroll: true }); // not a button, so Space can't buy by accident
  });
}
// Selling: the button shows whenever the game is waiting for you and you own a modifier.
const place = p => p === BASE ? 'In base' : p === CENTER ? 'In the center' : isHome(p) ? 'In your home row' : p ? `${p} space${p > 1 ? 's' : ''} from your start hole` : 'On your start hole';
function offerSale(on) { $('t-sell').textContent = 'Sell modifiers'; $('sell').hidden = !(on && game.party && game.mods[me].some(ids => ids.length)); $('sellbox').hidden = true; }
$('sell').onclick = () => {
  if (!$('sellbox').hidden) return closeSale();
  $('t-sell').textContent = 'Sell modifiers';
  $('purse').textContent = `You have $${game.money[me]}`;
  $('owned').replaceChildren(...game.mods[me].flatMap((ids, marble) => !ids.length ? [] : [make('h3', { textContent: `Marble: ${place(game.pos[me][marble]).toLowerCase()}` }), ...ids.map(id => {
    const b = make('button', { onclick: () => { offerSale(false); reply('sell', { marble, id }); } }, make('span', { textContent: MODS[id].name }), make('span', { textContent: `Sell for $${resale(game, me, marble, id)}` }));
    b.style.setProperty('--c', MODS[id].color);
    b.onpointerenter = b.onfocus = () => mark([{ seat: me, to: game.pos[me][marble], marble }]);
    b.onpointerleave = b.onblur = () => mark(chosenMoves());
    return b;
  })]));
  $('sellbox').hidden = false; $('sellbox').focus({ preventScroll: true });
};
// Paying to bring a marble out, before you roll. If your marbles in base differ, you choose which.
function offerOut() {
  const b = $('buy-out');
  b.hidden = !game.party || !!game.back || !game.pos[me].includes(BASE);
  if (b.hidden) return;
  const options = paidOuts(game, me), cost = outCost(game, me), poor = game.money[me] < cost;
  b.textContent = `Bring one out: $${cost}`; b.disabled = !options.length;
  b.title = options.length ? '' : poor ? `You have $${game.money[me]}` : 'Your start hole is blocked';
  b.onclick = () => {
    if (options.length === 1) { b.disabled = true; return reply('out', { marble: options[0].marble }); }
    if (!$('sellbox').hidden) return closeSale();
    $('t-sell').textContent = 'Which marble?'; $('purse').textContent = `You have $${game.money[me]}`;
    $('owned').replaceChildren(...options.map(({ marble }) => {
      const ids = game.mods[me][marble], o = make('button', { onclick: () => { closeSale(); reply('out', { marble }); } }, make('span', { textContent: ids.length ? ids.map(id => MODS[id].name).join(', ') : 'No modifiers' }), make('span', { textContent: `Pay $${cost}` }));
      o.style.setProperty('--c', ids.length ? MODS[ids[0]].color : 'var(--line)');
      o.onpointerenter = o.onfocus = () => mark([{ seat: me, to: BASE, marble }]); o.onpointerleave = o.onblur = () => mark([]);
      return o;
    }));
    $('sellbox').hidden = false; $('sellbox').focus({ preventScroll: true });
  };
}
function closeSale() { $('sellbox').hidden = true; document.activeElement?.blur?.(); mark(chosenMoves()); }
$('close-sell').onclick = closeSale;
// What a marble's modifiers do, shown while you point at it or after a tap
let peeked = null;
function peek(at) {
  const id = at ? at.join() : null;
  if (id === peeked) return;
  peeked = id; $('peek').hidden = !at;
  if (!at) return;
  const [s, m] = at;
  $('peek').replaceChildren(...game.mods[s][m].map(id => {
    const p = make('p', {}, make('i'), make('b', { textContent: MODS[id].name + (id === 'snow' ? ` (now +${game.streak[s][m]})` : '') + (game.pos[s][m] === BASE && !MODS[id].base ? ' (off in base)' : '') }), ` ${MODS[id].text}`);
    p.style.setProperty('--c', MODS[id].color); return p;
  }));
  const [x, y] = screen(balls[s][m].position), w = $('peek').offsetWidth, h = $('peek').offsetHeight;
  $('peek').style.transform = `translate(${Math.max(8, Math.min(innerWidth - w - 8, x - w / 2))}px,${y + 24 + h > innerHeight - 8 ? Math.max(8, y - h - 24) : y + 24}px)`;
}
function marbleUnder(e) {
  let best = null, near = 22;
  if (game.party) for (const s of game.seats) game.mods[s].forEach((ids, m) => {
    if (!ids.length) return;
    const [x, y] = screen(balls[s][m].position), d = Math.hypot(x - e.clientX, y - e.clientY);
    if (d < near) { near = d; best = [s, m]; }
  });
  return best;
}

const _v = new THREE.Vector3();
function screen(p, lift = 0) { _v.copy(p); _v.y += lift; _v.project(camera); return [(_v.x + 1) / 2 * innerWidth, (1 - _v.y) / 2 * innerHeight]; }
function placeTags() {
  const done = [];
  for (const t of tags.map(t => { const [x, y] = screen(t.pos, 0.5); return { t, x: Math.min(innerWidth - t.w - 4, Math.max(4, x - t.w / 2)), y: y - t.h - 5 }; }).sort((a, b) => b.y - a.y)) {
    for (let i = 0; i < 16; i++) {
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
  if (u?.roll) rollNow(); else if (u) choose(u.moves); else unchoose();
  peek(u ? null : marbleUnder(e));
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  peek(e.buttons ? null : marbleUnder(e));
  const u = under(e); canvas.style.cursor = u ? 'pointer' : 'grab';
  if (u !== over && pick) mark(u?.moves ?? chosenMoves());
  over = u;
});
addEventListener('keydown', e => {
  if (dialogOpen() || e.metaKey || e.ctrlKey || e.altKey) return;
  if (!$('sellbox').hidden) { if (e.key === 'Escape') closeSale(); return; }
  if (e.key === ' ' && rollNow && (document.activeElement === document.body || document.activeElement === canvas)) { e.preventDefault(); rollNow(); }
  else if (tags[e.key - 1]) choose(tags[e.key - 1].moves);
  else if (e.key === 'Escape') unchoose();
});

/* ---------- the game ----------
   One browser runs the game: yours when you play alone, the host's when you play
   online. It announces every step as an event, and every browser, including that
   one, plays events through show(). Guests send back only their rolls and picks. */
let waiting = null; // the host is waiting for { seat, kind, moves, done }
let asked = 0;
let queue = [], pumping = false, epoch = 0; // events a guest hasn't shown yet

const clone = o => JSON.parse(JSON.stringify(o));
const save = () => store.set('game3', game.winner === null ? { game, match, room: online ? { code: online.code, people: online.people.map(({ token, name, seat }) => ({ token, name, seat })) } : null } : null);
const announce = ev => { if (online) for (const p of online.people) p.link?.send(ev); return show(ev); };
const movesFor = (seat, n) => game.back ? backMoves(game, seat, n) : legalMoves(game, seat, n);

async function show(ev) {
  if (ev.t !== 'ask') clearPrompts();
  if (ev.t === 'turn') {
    if (online?.role === 'guest') { ({ game, match } = ev); online.speed = ev.speed; placeBalls(); wake(); }
    showPlayers();
    const s = game.turn, ways = versatile(game, s) ? 'back or forward' : 'back';
    say(game.back?.more ? `${nameOf(s)} rolled a 6. ${s === me ? `Roll to move another marble ${ways}` : 'Going again'}`
      : game.back ? (s === me ? `You’re in the middle! Roll to move a marble ${ways}` : `${nameOf(s)} rolls to move a marble ${ways}`)
      : game.again ? (s === me ? 'You rolled a 6. Go again' : `${nameOf(s)} goes again`)
      : s === me ? 'Your turn' : `${nameOf(s)}’s turn`);
  } else if (ev.t === 'roll') {
    await throwDie(ev.n);
    say(`${nameOf(ev.seat)} rolled a ${ev.n}`);
  } else if (ev.t === 'ask') {
    if (ev.seat !== me) { if (ev.kind === 'shop') say(`${nameOf(ev.seat)} is in the shop`); if (ev.kind === 'move') say(`${nameOf(ev.seat)} rolled a ${ev.n} and is choosing`); return; }
    // Selling asks the same question again, so only the latest one may answer.
    const now = epoch, id = ++asked, current = () => now === epoch && id === asked;
    if (ev.kind === 'roll') { offerSale(true); offerOut(); await askRoll(); if (current()) { offerSale(false); reply('roll', true); } return; }
    if (ev.kind === 'shop') { say(full(game, me, ev.marble) ? 'This marble is full' : ev.bought ? 'Buy more or leave the shop' : ev.invited ? 'You were swapped into the middle! Pick a modifier for that marble' : 'Pick a modifier for this marble'); offerSale(true); const id = await askShop(ev); if (current()) { offerSale(false); reply('shop', { id }); } return; }
    const moves = movesFor(me, ev.n);
    let mv;
    if (moves.length === 1 && prefs.auto && !saleHelps(game, me, ev.n)) { await wait(350); mv = moves[0]; }
    else {
      say(game.back ? `Pick a marble to move ${versatile(game, me) ? 'back or forward' : 'back'} ${ev.n}` : `You rolled a ${ev.n}. ${moves.some(m => m.kind !== 'stay') ? 'Pick a marble' : moves.length ? 'You can only stay put' : 'No move unless you sell something'}`);
      offerSale(true); mv = await askMove(moves);
    }
    if (current()) offerSale(false), reply('move', mv && { seat: mv.seat, marble: mv.marble, to: mv.to, kind: mv.kind });
  } else if (ev.t === 'none') {
    const mine = ev.seat === me, base = game.pos[ev.seat];
    const stuck = !game.back && base.includes(BASE) && base.every(p => p === BASE || isHome(p));
    say(`${nameOf(ev.seat)} rolled a ${ev.n}. ${mine && stuck ? 'You need a 1 or 6 to come out' : 'No move'}`);
    await wait(mine ? 1100 : 700);
  } else if (ev.t === 'move') {
    const { mv } = ev, text = describe(mv);
    if (text) say(text);
    await playMove(mv);
    if (mv.kind === 'center') shout('Wahoo!');
    await wait(mv.bump || mv.kind === 'back' ? 700 : text ? 450 : 200);
  } else if (ev.t === 'shop') {
    say(`${nameOf(ev.seat)} looks around the shop`); await wait(800);
  } else if (ev.t === 'sell') {
    say(`${does(ev.seat, 'sell')} ${MODS[ev.id].name} for $${resale(game, ev.seat, ev.marble, ev.id)}`);
    sell(game, ev.seat, ev.marble, ev.id); sfx.buy(); dressBalls(); showPlayers();
    if (ev.seat !== me) await wait(1000);
  } else if (ev.t === 'reroll') {
    game.money[ev.seat] -= ev.cost; sfx.knock(1); showPlayers();
    say(`${does(ev.seat, 'pay')} $${ev.cost} to reroll the shop`);
    if (ev.seat !== me) await wait(1000);
  } else if (ev.t === 'buy') {
    const cost = ev.id && MODS[ev.id].price;
    if (ev.id) { buy(game, ev.seat, ev.marble, ev.id); sfx.buy(); dressBalls(); showPlayers(); }
    say(ev.id ? `${does(ev.seat, 'buy')} ${MODS[ev.id].name} for $${cost}` : `${does(ev.seat, 'leave')} the shop${ev.bought ? '' : ' without buying'}`);
    await wait(ev.seat === me ? 700 : 1300);
  } else if (ev.t === 'end') {
    if (online?.role === 'guest') { game = ev.game; placeBalls(); }
    await finish();
  }
}

// Who decides for a seat: me, a friend (maybe away), or a computer
const friend = seat => online?.role === 'host' ? online.people.find(p => p.seat === seat && seat !== me) : null;
const isComputer = seat => seat !== me && !friend(seat);
function decide(seat, kind, n, shop) { // shop: { marble, offers }
  return new Promise(done => {
    waiting = { seat, kind, n, shop, done, moves: kind === 'move' ? movesFor(seat, n) : null, since: Date.now() };
    announce({ t: 'ask', seat, kind, n, ...shop }); watchSeat();
  });
}
function answer(seat, kind, value) {
  const w = waiting;
  if (!w || w.selling || w.seat !== seat || w.kind !== kind) return;
  if (kind === 'move' && !(value === null && !w.moves.length)) {
    value = value ? w.moves.find(m => sameMove(m, value)) : null;
    if (!value) return; // not a legal move
  }
  waiting = null; $('nudge').hidden = true; w.done(kind === 'shop' ? w.shop : value);
}
// Selling can happen whenever the game is waiting for that player, and buying or rerolling whenever
// they're in the shop. Then the game asks again.
async function sellFor(seat, value) {
  const w = waiting, marble = value?.marble, id = value?.id;
  if (!w || w.selling || w.seat !== seat || !game.party || !game.mods[seat][marble]?.includes(id)) return;
  await interrupt(w, { t: 'sell', seat, marble, id });
}
async function outFor(seat, value) {
  const w = waiting;
  if (!w || w.selling || w.seat !== seat || w.kind !== 'roll') return;
  const mv = paidOuts(game, seat).find(m => m.marble === value?.marble);
  if (mv) await interrupt(w, { t: 'move', mv });
}
async function buyFor(seat, id) {
  const w = waiting;
  if (!w || w.selling || w.seat !== seat || w.kind !== 'shop' || !w.shop.offers.includes(id) || full(game, seat, w.shop.marble) || MODS[id].price > game.money[seat]) return;
  w.shop = without(w.shop, id);
  await interrupt(w, { t: 'buy', seat, marble: w.shop.marble, id });
}
const without = (shop, id) => ({ ...shop, offers: shop.offers.filter(o => o !== id), bought: true });
async function rerollFor(seat) {
  const w = waiting;
  if (!w || w.selling || w.seat !== seat || w.kind !== 'shop' || !canReroll(game, seat, w.shop)) return;
  const cost = rerollCost(game, seat, w.shop.rerolls);
  w.shop = restock(seat, w.shop);
  await interrupt(w, { t: 'reroll', seat, cost });
}
const restock = (seat, shop) => ({ ...shop, offers: stockShop(game, seat, shop.marble, Math.random, shop.offers), rerolls: shop.rerolls + 1 });
async function interrupt(w, ev) {
  const { seat } = w;
  w.selling = true;
  const shown = announce(ev);
  if (w.kind === 'move') w.moves = movesFor(seat, w.n);
  await shown; w.selling = false;
  if (waiting === w) announce({ t: 'ask', seat, kind: w.kind, n: w.n, ...w.shop });
}
const take = (seat, kind, value) => kind === 'sell' ? sellFor(seat, value) : kind === 'out' ? outFor(seat, value) : kind === 'reroll' ? rerollFor(seat) : kind === 'shop' && value?.id ? buyFor(seat, value.id) : answer(seat, kind, value);
const reply = (kind, value) => online?.role === 'guest' ? online.link?.send({ t: 'reply', kind, value }) : take(me, kind, value);
const cover = async () => {
  const w = waiting; if (!w) return;
  let s; // only sells a friend's modifiers if nothing could ever move otherwise
  while (game.party && w.kind === 'roll' && !game.back && waiting === w && !w.selling && (s = chooseSale(game, w.seat, 0))) await sellFor(w.seat, s);
  while (w.kind === 'shop' && waiting === w && !w.selling && !full(game, w.seat, w.shop.marble) && (s = chooseBuy(game, w.seat, w.shop.offers, match.level))) await buyFor(w.seat, s);
  if (waiting === w) answer(w.seat, w.kind, w.kind === 'move' ? chooseMove(game, w.moves, match.level, w.n) : true);
};
// If a friend drops out, a computer covers for them after a few seconds. If they
// are just slow, the host gets a button to move for them.
function watchSeat() {
  const w = waiting, p = w && friend(w.seat);
  $('nudge').hidden = true;
  if (!p) return;
  if (!p.link) setTimeout(() => { if (waiting === w && !p.link) cover(); }, Math.max(900, 8000 - (Date.now() - p.lostAt)));
  else setTimeout(() => { if (waiting === w && p.link) { $('nudge').textContent = `Play for ${p.name}`; $('nudge').hidden = false; } }, 25000);
}
$('nudge').onclick = cover;

// The one die in the game: the same fair roll for every player at every difficulty.
// The Dev menu can replace your own rolls, and only when you play alone.
const rollDie = () => 1 + Math.floor(Math.random() * 6);

async function computerSales(seat, n) {
  let s;
  while (game.party && !game.back && (s = chooseSale(game, seat, match.level, n))) await announce({ t: 'sell', seat, ...s });
}
async function visitShop(seat, marble, invited = false) {
  let shop = { marble, invited, offers: stockShop(game, seat, marble), rerolls: 0, bought: false }, id;
  if (isComputer(seat)) {
    await announce({ t: 'shop', seat });
    do {
      while (chooseReroll(game, seat, shop, match.level)) {
        const cost = rerollCost(game, seat, shop.rerolls);
        shop = restock(seat, shop); await announce({ t: 'reroll', seat, cost });
      }
      const swap = chooseSwap(game, seat, shop, match.level);
      if (swap) await announce({ t: 'sell', seat, marble, id: swap });
      id = full(game, seat, marble) ? null : chooseBuy(game, seat, shop.offers, match.level);
      if (id) { shop = without(shop, id); await announce({ t: 'buy', seat, marble, id }); }
    } while (id);
    if (shop.bought) return;
  } else shop = await decide(seat, 'shop', 0, shop);
  await announce({ t: 'buy', seat, marble, id: null, bought: shop.bought });
}

async function run() {
  // Starting another game drops every pending tween and prompt, so an old loop simply never wakes.
  while (game.winner === null) {
    const seat = game.turn, back = game.back;
    if (game.party && !game.paid) { game.money[seat] += income(game, seat); game.paid = true; } // once a turn, not for extra rolls
    save();
    match.away = online ? online.people.filter(p => !p.link && p.seat !== me).map(p => p.seat) : [];
    announce({ t: 'turn', game: clone(game), match: clone(match), speed: prefs.speed });
    const visit = game.invited?.find(v => v.seat === seat); // a rival's Trickster put this player in the center
    if (visit) {
      if (isComputer(seat)) await wait(350);
      await visitShop(seat, visit.marble, true);
      game.invited = game.invited.filter(v => v !== visit);
      continue; // then the turn starts as usual
    }
    if (isComputer(seat)) { await wait(350); await computerSales(seat); const out = chooseOut(game, seat, match.level); if (out) await announce({ t: 'move', mv: out }); } else await decide(seat, 'roll');
    const n = (seat === me && !online && devRoll) || rollDie();
    game.stats[seat].rolls++;
    await announce({ t: 'roll', seat, n });
    if (isComputer(seat)) await computerSales(seat, n);
    const moves = movesFor(seat, n);
    let mv = null;
    if (moves.length || (!isComputer(seat) && saleHelps(game, seat, n))) {
      if (isComputer(seat)) { await wait(350); mv = chooseMove(game, moves, match.level, n); }
      else mv = await decide(seat, 'move', n);
    }
    if (mv) await announce({ t: 'move', mv }); else await announce({ t: 'none', seat, n });
    if (game.party && mv?.kind === 'center') await visitShop(seat, mv.marble);
    // Taking the centre earns the backward roll first, then any extra turn from a 6.
    if (mv?.kind === 'center') game.back = { six: n === 6 };
    else if (back && n === 6) game.back = { ...back, more: true }; // a 6 earns another backward roll
    else {
      game.back = null; game.again = back ? back.six : n === 6 && mv?.kind !== 'swap'; // a swap gives up the extra roll
      if (!game.again && game.winner === null) { game.turn = nextSeat(game); game.paid = false; }
    }
  }
  save();
  announce({ t: 'end', game: clone(game) });
}
async function finish() {
  const w = game.winner, s = game.stats[me], now = epoch;
  showPlayers(); say(''); sfx.win(); shout('Wahoo!');
  if (!calm) for (let r = 0; r < 3; r++) await Promise.all(balls[w].map((b, m) => tween(140 * m + 1, null).then(() => hop(b, spot(w, game.pos[w][m], m), 380, 1.4))));
  if (now !== epoch) return;
  $('t-end').textContent = w === me ? 'You win!' : `${nameOf(w)} wins`;
  const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
  $('end-text').textContent = `You rolled ${times(s.rolls)}, sent a rival back to base ${s.bumps ? times(s.bumps) : 'not once'}, and got sent back ${s.bumped ? times(s.bumped) : 'not once'}.`
    + (online?.role === 'guest' ? ` ${online.host} can start another game.` : '');
  $('again').hidden = online?.role === 'guest';
  $('d-end').returnValue = '';
  if (!dialogOpen()) $('d-end').showModal();
}
function reset() { tweens = []; epoch++; queue = []; pumping = false; waiting = null; $('nudge').hidden = true; clearPrompts(); }
function setTable() { paintBoard(); placeBalls(); fit(true); showPlayers(); labels(); }
function begin(saved) {
  reset(); me = 0;
  if (saved) ({ game, match } = saved);
  else {
    match = { level: prefs.level, color: prefs.color };
    const seats = [[0, 2], [0, 1, 2], [0, 1, 2, 3]][prefs.foes - 1];
    game = newGame(seats, seats[Math.floor(Math.random() * seats.length)], !!prefs.mode);
  }
  setTable(); run();
}

/* ---------- playing online ---------- */
let online = null; // { role, code, room, started, people | link, host, speed }
const cleanName = n => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Friend';
const inviteUrl = code => `${location.origin}${location.pathname}#join-${code}`;
const readCode = text => (String(text).toUpperCase().match(/(?:JOIN-|^\s*)([A-Z2-9]{6})\s*$/) ?? [])[1];
const TROUBLE = {
  'peer-unavailable': 'No game found with that code. Check it, and make sure the host still has the game open.',
  timeout: 'Couldn’t reach the host. One of your networks may block direct connections. Try another network, such as a phone hotspot.',
  other: 'Couldn’t connect to the online service. Check your internet connection and try again.',
};
const lobbyNote = (text, bad = false) => { $('on-note').textContent = text; $('on-note').hidden = !text; $('on-note').classList.toggle('bad', bad); };

function openOnline(code = '') {
  if (!online) {
    $('on-setup').hidden = false; $('on-lobby').hidden = true;
    $('on-name').value = prefs.name ?? ''; $('on-code').value = code;
    $('on-create').hidden = !!code; lobbyNote('');
  }
  if (!$('d-online').open) $('d-online').showModal();
  if (!online) (prefs.name && code ? $('on-join') : $('on-name')).focus();
}
function takeName() {
  const name = $('on-name').value.trim();
  if (!name) { lobbyNote('Enter your name first.', true); $('on-name').focus(); return false; }
  prefs.name = cleanName(name); savePrefs(); return true;
}
function showLobby(people, mine, isHost, party) {
  $('on-setup').hidden = true; $('on-lobby').hidden = false;
  $('on-url').value = inviteUrl(online.code); $('on-codeis').textContent = online.code;
  $('on-people').replaceChildren(...people.map((n, i) => make('li', { textContent: n + (i === mine ? ' (you)' : i === 0 ? ' (host)' : '') })));
  $('on-host').hidden = $('on-start').hidden = !isHost;
  $('on-game').hidden = isHost; $('on-game').textContent = `Game: ${party ? 'Party Mode' : 'Classic'}`;
  if (isHost) for (const r of document.getElementsByName('on-mode')) r.checked = +r.value === +party;
  if (isHost) {
    const full = people.length === 4, alone = people.length === 1;
    $('on-fill').closest('label').hidden = full;
    $('on-start').disabled = alone && !$('on-fill').checked;
    lobbyNote(alone ? 'Send the invite link, and friends will appear here.' : '');
  } else lobbyNote(`Waiting for ${people[0]} to start the game…`);
}
function sendLobby() {
  if (online?.role !== 'host' || online.started) return;
  const names = online.people.map(p => p.name);
  online.people.forEach((p, i) => p.link?.send({ t: 'lobby', names, you: i, party: !!prefs.mode }));
  showLobby(names, 0, true, !!prefs.mode);
}
function leave() {
  if (!online) return;
  const o = online; online = null;
  if (o.role === 'host') o.people.forEach(p => p.link?.send({ t: 'closed' }));
  setTimeout(() => o.room?.close(), 300);
  clearTimeout(o.retry); history.replaceState(null, '', location.pathname + location.search);
}

/* hosting */
async function hostGame(saved) {
  const o = online = { role: 'host', code: saved?.room.code ?? random(6), started: !!saved, people: [] };
  if (saved) o.people = saved.room.people.map(p => ({ ...p, link: null, lostAt: Date.now() }));
  else { o.people = [{ token: 'host', name: prefs.name, seat: 0, link: null }]; lobbyNote('Setting up your game…'); $('on-create').disabled = true; }
  const failed = () => {
    if (online !== o) return;
    if (o.started) { say('Online service unreachable. Retrying…'); o.room?.close(); o.retry = setTimeout(connect, 5000); }
    else { leave(); openOnline(); lobbyNote(TROUBLE.other, true); }
    $('on-create').disabled = false;
  };
  const connect = async () => {
    try {
      const room = await openRoom(o.code, { failed, message: (l, m) => { if (online === o) fromGuest(l, m); }, lost: l => { if (online === o) guestLost(l); },
        ready: () => { $('on-create').disabled = false; if (online === o) sendLobby(); } });
      if (online === o) o.room = room; else room.close();
    } catch { failed(); }
  };
  await connect();
}
function fromGuest(link, m) {
  const mine = online.people.find(p => p.link === link);
  if (m.t === 'reply') { if (mine && online.started) take(mine.seat, m.kind, m.value); return; }
  if (m.t !== 'hello' || mine) return;
  const token = String(m.token ?? '').slice(0, 40), name = cleanName(m.name);
  let p = online.people.find((p, i) => i > 0 && p.token === token);
  if (!p && online.started) p = online.people.find((p, i) => i > 0 && !p.link); // take over an empty chair
  if (!p && !online.started && online.people.length < 4) online.people.push(p = {});
  if (!p) { link.send({ t: 'full' }); return; }
  p.link?.close();
  Object.assign(p, { token, name, link });
  if (!online.started) { sendLobby(); return; }
  match.names[p.seat] = name; match.away = (match.away ?? []).filter(s => s !== p.seat);
  showPlayers(); sync(p); watchSeat();
}
function sync(p) {
  const ask = waiting && { t: 'ask', seat: waiting.seat, kind: waiting.kind, n: waiting.n, ...waiting.shop };
  p.link.send({ t: 'sync', game: clone(game), match: clone(match), seat: p.seat, host: online.people[0].name, speed: prefs.speed, ask });
}
function guestLost(link) {
  const p = online.people.find(p => p.link === link);
  if (!p) return;
  p.link = null; p.lostAt = Date.now();
  if (!online.started) { online.people = online.people.filter(q => q !== p); sendLobby(); return; }
  match.away = [...new Set([...(match.away ?? []), p.seat])];
  showPlayers(); watchSeat();
}
function startOnline() {
  const all = $('on-fill').checked, n = all ? 4 : online.people.length;
  const seats = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] }[n];
  // two friends sit across from each other
  const order = online.people.length === 2 ? [0, 2] : seats;
  online.people.forEach((p, i) => { p.seat = order[i]; });
  reset(); me = 0;
  match = { level: prefs.level, color: prefs.color, names: {} };
  for (const p of online.people) match.names[p.seat] = p.name;
  game = newGame(seats, seats[Math.floor(Math.random() * seats.length)], !!prefs.mode);
  online.started = playing = true;
  $('d-online').close('started');
  setTable(); online.people.forEach(p => p.link && sync(p)); run();
}
function backToLobby() {
  reset(); online.started = false; labels();
  online.people = online.people.filter((p, i) => i === 0 || p.link);
  openOnline(); sendLobby();
}

/* joining */
function joinGame(code) {
  let token; try { token = sessionStorage.getItem('wahoo-token') ?? random(16); sessionStorage.setItem('wahoo-token', token); } catch { token = random(16); }
  const o = online = { role: 'guest', code, started: false, link: null, host: 'the host', speed: 1, tries: 0 };
  lobbyNote('Connecting…'); $('on-join').disabled = true;
  const again = () => { if (online === o) { say('Lost the connection. Reconnecting…'); clearPrompts(); o.link = null; o.retry = setTimeout(connect, 2500); } };
  const failed = kind => {
    if (online !== o) return;
    if (o.known && o.tries++ < 40) return again();
    giveUp(TROUBLE[kind] ?? TROUBLE.other);
  };
  const connect = async () => {
    try {
      const room = await joinRoom(code, { failed, message: (_, m) => { if (online === o) fromHost(m); }, lost: () => { if (o.started || o.known) again(); else failed('timeout'); },
        open: l => { if (online !== o) return; o.link = l; l.send({ t: 'hello', token, name: prefs.name }); } });
      if (online === o) o.room = room; else room.close();
    } catch { failed('other'); }
  };
  connect();
}
function giveUp(text) {
  const mid = online?.started; leave(); reset(); say('');
  if (mid) { me = 0; playing = false; }
  $('on-join').disabled = false;
  for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'd-online') d.close('started');
  openOnline(); lobbyNote(text, true);
}
function fromHost(m) {
  const o = online;
  if (m.t === 'full') giveUp('That game is already full.');
  else if (m.t === 'closed') giveUp(`${o.host === 'the host' ? 'The host' : o.host} closed the game.`);
  else if (m.t === 'lobby') {
    Object.assign(o, { known: true, tries: 0, started: false, host: m.names[0] }); $('on-join').disabled = false;
    reset(); say(''); labels(); history.replaceState(null, '', inviteUrl(o.code));
    for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'd-online') d.close('started');
    openOnline(); showLobby(m.names, m.you, false, m.party);
  } else if (m.t === 'sync') {
    Object.assign(o, { known: true, tries: 0, started: true, host: m.host, speed: m.speed }); $('on-join').disabled = false;
    history.replaceState(null, '', inviteUrl(o.code));
    for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'd-rules') d.close('started');
    reset(); playing = true; savedGame = null; ({ game, match, seat: me } = m);
    setTable(); receive({ t: 'turn', game, match, speed: m.speed });
    if (m.ask) receive(m.ask);
  } else if (o.started) receive(m);
}
function receive(ev) { queue.push(ev); if (!pumping) pump(); }
async function pump() {
  const now = epoch; pumping = true;
  while (queue.length && now === epoch) {
    if (queue.length > 12) { const i = queue.findLastIndex(e => e.t === 'turn'); if (i > 0) queue.splice(0, i); } // far behind: skip ahead
    const ev = queue.shift(), shown = show(ev);
    if (ev.t !== 'ask') await shown; // a prompt mustn't hold up later events
  }
  if (now === epoch) pumping = false;
}

$('on-create').onclick = () => { if (takeName()) hostGame(); };
$('on-join').onclick = () => {
  const code = readCode($('on-code').value);
  if (!code) { lobbyNote('Enter the 6-character code from your invite.', true); $('on-code').focus(); return; }
  if (takeName()) joinGame(code);
};
$('on-setup').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); ($('on-code').value ? $('on-join') : $('on-create')).click(); } });
$('on-copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('on-url').value); $('on-copy').textContent = 'Copied'; }
  catch { $('on-url').select(); $('on-copy').textContent = 'Press copy'; }
  setTimeout(() => { $('on-copy').textContent = 'Copy link'; }, 1800);
};
$('on-url').onfocus = () => $('on-url').select();
$('on-fill').onchange = sendLobby;
for (const r of document.getElementsByName('on-mode')) r.onchange = () => { prefs.mode = +r.value; savePrefs(); sendLobby(); };
$('on-start').onclick = startOnline;
$('on-leave').onclick = () => $('d-online').close('leave');
$('d-online').addEventListener('close', () => {
  const how = $('d-online').returnValue; $('d-online').returnValue = '';
  $('on-create').disabled = $('on-join').disabled = false;
  if (how === 'started') return;
  leave(); reset(); say(''); openNew();
});
addEventListener('hashchange', () => { if (readCode(location.hash)) location.reload(); });

/* ---------- menus ---------- */
const form = $('d-new').querySelector('form');
function openNew() {
  for (const k of ['mode', 'foes', 'level', 'color']) form.elements[k].value = prefs[k];
  form.elements.auto.checked = prefs.auto;
  $('resume').hidden = !(playing && (online?.started || game.winner === null)) && !savedGame;
  $('leaving').hidden = !online; $('b-online').hidden = !!online;
  $('d-new').returnValue = '';
  $('d-new').showModal(); $('start').focus();
}
let devRoll = 0; // 0 = random. Lasts until the page is closed.
let playing = false, savedGame = store.get('game3');
if (!Array.isArray(savedGame?.game?.pos) || !savedGame.match) savedGame = null;
else upgrade(savedGame.game);
$('d-new').addEventListener('close', () => {
  const how = $('d-new').returnValue;
  if (how === 'started') return;
  prefs.auto = form.elements.auto.checked;
  if (how === 'start' || how === 'online') for (const k of ['mode', 'foes', 'level', 'color']) prefs[k] = +form.elements[k].value;
  savePrefs(); wake();
  if (how === 'online') { openOnline(); return; }
  if (how === 'start' || !playing) {
    leave(); playing = true;
    const saved = how === 'start' ? null : savedGame; savedGame = null;
    if (saved?.room) hostGame(saved);
    begin(saved);
  }
});
$('d-end').addEventListener('close', () => { if ($('d-end').returnValue === 'again') { if (online) backToLobby(); else openNew(); } });
$('b-new').onclick = openNew;
$('b-rules').onclick = () => $('d-rules').showModal();
$('b-view').onclick = () => { overhead = !overhead; fit(); };
$('b-view').title = 'Switch between tilted and overhead';
function labels() {
  $('b-speed').textContent = `Speed ${prefs.speed}×`; $('b-sound').textContent = prefs.sound ? 'Sound on' : 'Sound off';
  $('b-speed').hidden = online?.role === 'guest'; // the host sets the pace
  $('b-dev').hidden = !!online; if (online) showDev(false);
  $('b-dev').textContent = devRoll ? `Dev: ${devRoll}` : 'Dev';
  for (const b of $('dev').querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.roll === devRoll);
}
function showDev(open) { $('dev').hidden = !open; $('b-dev').setAttribute('aria-expanded', open); }
$('b-dev').onclick = () => showDev($('dev').hidden);
$('dev').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  devRoll = +b.dataset.roll; labels();
  if (e.detail) b.blur(); // after a click, Space should roll again
};
$('b-speed').onclick = () => { prefs.speed = { 1: 2, 2: 4 }[prefs.speed] ?? 1; labels(); savePrefs(); };
$('b-sound').onclick = () => { prefs.sound = !prefs.sound; labels(); savePrefs(); };

$('mod-list').append(...Object.values(MODS).map(m => make('li', {}, make('b', { textContent: `${m.name} ($${m.price}):` }), ` ${m.text}`)));

/* ---------- go ---------- */
match = savedGame?.match ?? { level: prefs.level, color: prefs.color };
game = savedGame?.game ?? newGame([0, 1, 2, 3]);
paintBoard(); placeBalls(); showPlayers(); labels(); fit();
addEventListener('resize', () => fit(true));
requestAnimationFrame(frame);
if (readCode(location.hash)) openOnline(readCode(location.hash)); else openNew();

