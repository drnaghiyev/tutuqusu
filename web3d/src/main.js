import * as THREE from 'three';
import { animateAvatar, buildAvatar, resetWave, waveAvatar } from './avatar.js';
import { buildSchool } from './world.js';

// ---- Flutter ilə əlaqə ----
const send = (msg) => {
  try {
    window.FlutterBridge?.postMessage(JSON.stringify(msg));
  } catch (_) {}
};

const $ = (id) => document.getElementById(id);

// ---- Renderer ----
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
let scene = new THREE.Scene();

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function baseScene(bg) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(bg);
  s.add(new THREE.HemisphereLight('#FFFFFF', '#B0A090', 1.6));
  const sun = new THREE.DirectionalLight('#FFFFFF', 1.6);
  sun.position.set(6, 12, 8);
  s.add(sun);
  return s;
}

// ---- Vəziyyət ----
let mode = 'idle'; // creator | school
let avatar = null;
let school = null;
let paused = false;
let playerName = '';
const input = { x: 0, y: 0 };
let nearDoor = null;
let greeted = false;
let waveUntil = 0;
let creatorSpin = 0.4;

// ---- Personaj yaratma rejimi ----
function showCreator(cfg) {
  mode = 'creator';
  scene = baseScene('#FFF8E1');
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(1.3, 1.4, 0.2, 48),
    new THREE.MeshStandardMaterial({ color: '#80CBC4', roughness: 0.8 }),
  );
  floor.position.y = -0.1;
  scene.add(floor);
  avatar = buildAvatar(cfg);
  avatar.rotation.y = 0.4;
  scene.add(avatar);
  camera.position.set(0, 1.35, 3.6);
  camera.lookAt(0, 0.95, 0);
  $('hud').style.display = 'none';
  $('joy').style.display = 'none';
  $('enter').style.display = 'none';
  waveUntil = performance.now() / 1000 + 1.5;
}

function updateAvatar(cfg) {
  if (!avatar) return;
  const rot = avatar.rotation.y;
  const pos = avatar.position.clone();
  scene.remove(avatar);
  avatar = buildAvatar(cfg);
  avatar.rotation.y = rot;
  avatar.position.copy(pos);
  scene.add(avatar);
  if (mode === 'creator') waveUntil = performance.now() / 1000 + 1.0;
}

// ---- Məktəb rejimi ----
function enterSchool(data) {
  mode = 'school';
  playerName = data.name || '';
  scene = baseScene('#BDE7FF');
  scene.fog = new THREE.Fog('#BDE7FF', 35, 80);
  school = buildSchool(data.rooms || [], data.schoolName || 'Tutuquşu məktəbi');
  scene.add(school.group);
  avatar = buildAvatar(data.avatar);
  const p = data.position;
  if (p && school.walkable(p.x, p.z)) {
    avatar.position.set(p.x, 0, p.z);
    avatar.rotation.y = p.ry || Math.PI;
  } else {
    avatar.position.set(0, 0, 18);
    avatar.rotation.y = Math.PI;
  }
  scene.add(avatar);
  greeted = false;
  $('hud').style.display = 'flex';
  $('joy').style.display = 'block';
  $('name').textContent = playerName;
  setStars(data.stars || 0);
  placeCamera(true);
}

function setStars(n) {
  $('stars').textContent = '⭐ ' + n;
}

const camOffset = new THREE.Vector3(0, 7.5, 8.5);
const camTarget = new THREE.Vector3();
function placeCamera(snap) {
  const insideCorridor = avatar.position.z < school.front;
  const off = insideCorridor ? new THREE.Vector3(0, 9, 6.5) : camOffset;
  const want = avatar.position.clone().add(off);
  if (snap) camera.position.copy(want);
  else camera.position.lerp(want, 0.08);
  camTarget.lerp(avatar.position.clone().add(new THREE.Vector3(0, 1, insideCorridor ? -1.5 : -1)), snap ? 1 : 0.15);
  camera.lookAt(camTarget);
}

const SPEED = 4.2;
function updateSchool(dt, t) {
  const mag = Math.min(1, Math.hypot(input.x, input.y));
  if (mag > 0.08) {
    const vx = input.x * SPEED * dt;
    const vz = input.y * SPEED * dt;
    const p = avatar.position;
    if (school.walkable(p.x + vx, p.z)) p.x += vx;
    if (school.walkable(p.x, p.z + vz)) p.z += vz;
    const target = Math.atan2(input.x, input.y);
    let d = target - avatar.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    avatar.rotation.y += d * Math.min(1, dt * 12);
  }
  animateAvatar(avatar, dt, mag, t);

  // Maskot
  const parrot = school.parrot;
  parrot.position.y = 1 + Math.abs(Math.sin(t * 2)) * 0.08;
  const dx = avatar.position.x - parrot.position.x;
  const dz = avatar.position.z - parrot.position.z;
  parrot.rotation.y = Math.atan2(dx, dz);
  const flap = Math.hypot(dx, dz) < 3.5;
  for (const [i, w] of parrot.userData.wings.entries()) {
    w.rotation.z = flap ? (i ? -1 : 1) * (0.3 + Math.sin(t * 18) * 0.5) : 0;
  }
  if (flap && !greeted) {
    greeted = true;
    send({ type: 'greet' });
    bubble(`Xoş gəldin, ${playerName}! 👋`);
  }
  if (!flap && Math.hypot(dx, dz) > 8) greeted = false;

  // Bayraq dalğalanır
  const pos = school.flag.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, Math.sin(x * 3 + t * 4) * 0.08 * (x + 0.9));
  }
  pos.needsUpdate = true;

  // Yaxındakı qapı
  let best = null;
  let bestD = 1.7;
  for (const d of school.doors) {
    const dist = Math.hypot(d.pos.x - avatar.position.x, d.pos.z - avatar.position.z);
    if (dist < bestD) {
      best = d;
      bestD = dist;
    }
  }
  if (best !== nearDoor) {
    nearDoor = best;
    const btn = $('enter');
    if (best) {
      btn.textContent = `${best.room.emoji}  ${best.room.title} — Gir`;
      btn.style.background = best.room.color;
      btn.style.display = 'block';
      send({ type: 'near', room: best.room.id });
    } else {
      btn.style.display = 'none';
    }
  }
  for (const d of school.doors) {
    const open = d === nearDoor;
    d.mesh.rotation.y += ((open ? d.side * -0.5 : 0) - d.mesh.rotation.y) * 0.15;
  }

  placeCamera(false);
}

let bubbleTimer = 0;
function bubble(text) {
  const b = $('bubble');
  b.textContent = text;
  b.style.display = 'block';
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => (b.style.display = 'none'), 3000);
}

// ---- Joystik ----
const joy = $('joy');
const knob = $('knob');
let joyId = null;
let joyCenter = { x: 0, y: 0 };
const R = 60;
function joyMove(e) {
  const dx = e.clientX - joyCenter.x;
  const dy = e.clientY - joyCenter.y;
  const len = Math.hypot(dx, dy);
  const k = len > R ? R / len : 1;
  knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  input.x = (dx * k) / R;
  input.y = (dy * k) / R;
}
joy.addEventListener('pointerdown', (e) => {
  joyId = e.pointerId;
  joy.setPointerCapture(e.pointerId);
  const r = joy.getBoundingClientRect();
  joyCenter = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  joyMove(e);
});
joy.addEventListener('pointermove', (e) => e.pointerId === joyId && joyMove(e));
const joyEnd = (e) => {
  if (e.pointerId !== joyId) return;
  joyId = null;
  input.x = input.y = 0;
  knob.style.transform = 'translate(0,0)';
};
joy.addEventListener('pointerup', joyEnd);
joy.addEventListener('pointercancel', joyEnd);

// Ekrana toxunub getmək (joystiksiz): toxunulan nöqtəyə doğru gəz
let tapTarget = null;
const raycaster = new THREE.Raycaster();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
canvas.addEventListener('pointerdown', (e) => {
  if (mode === 'creator') {
    dragX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (mode !== 'school') return;
  const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(school.group.children, false);
  const hitRoom = hits.find((h) => h.object.userData.room);
  if (hitRoom) {
    const door = school.doors.find((d) => d.room.id === hitRoom.object.userData.room);
    if (door) {
      tapTarget = door.pos.clone();
      return;
    }
  }
  const p = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(ground, p)) tapTarget = p;
});
let dragX = null;
canvas.addEventListener('pointermove', (e) => {
  if (mode === 'creator' && dragX !== null && avatar) {
    avatar.rotation.y += (e.clientX - dragX) * 0.01;
    dragX = e.clientX;
    creatorSpin = 0;
  }
});
canvas.addEventListener('pointerup', () => (dragX = null));

$('enter').addEventListener('click', () => {
  if (nearDoor) send({ type: 'room', room: nearDoor.room.id, position: savePos() });
});
$('menu').addEventListener('click', () => send({ type: 'menu', position: savePos() }));

function savePos() {
  return avatar ? { x: avatar.position.x, z: avatar.position.z, ry: avatar.rotation.y } : null;
}

// ---- Əsas dövr ----
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (paused) return;
  const t = now / 1000;
  if (mode === 'creator' && avatar) {
    avatar.rotation.y += creatorSpin * dt;
    animateAvatar(avatar, dt, 0, t);
    if (t < waveUntil) waveAvatar(avatar, t);
    else resetWave(avatar);
  } else if (mode === 'school' && avatar) {
    if (tapTarget && joyId === null) {
      const dx = tapTarget.x - avatar.position.x;
      const dz = tapTarget.z - avatar.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.25) {
        tapTarget = null;
        input.x = input.y = 0;
      } else {
        input.x = dx / d;
        input.y = dz / d;
        const before = avatar.position.clone();
        updateSchool(dt, t);
        if (before.distanceTo(avatar.position) < 0.001) {
          tapTarget = null; // divara dirəndi
          input.x = input.y = 0;
        }
        renderer.render(scene, camera);
        return;
      }
    }
    updateSchool(dt, t);
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

// ---- Flutter-dən çağırılan API ----
window.game = {
  showCreator,
  updateAvatar,
  enterSchool,
  setStars,
  pause: (p) => {
    paused = !!p;
    if (!p) last = performance.now();
  },
  bubble,
};
send({ type: 'ready' });
