import * as THREE from 'three';
import { animateAvatar, buildAvatar, resetWave, waveAvatar } from './avatar.js';
import { skyTexture } from './textures.js';
import { buildSchool, LAYOUT } from './world.js';

// ================= Flutter ilə əlaqə =================
const outbox = [];
const send = (msg) => {
  outbox.push(msg);
  try {
    window.FlutterBridge?.postMessage(JSON.stringify(msg));
  } catch (_) {}
};
const $ = (id) => document.getElementById(id);

// ================= Renderer =================
const canvas = $('c');
// ---------- Qrafika keyfiyyəti ----------
// 'auto' | 'low' | 'high'. Flutter ?q=low ilə və ya setQuality ilə dəyişir.
const params = new URLSearchParams(location.search);
let qualityPref = params.get('q') || 'auto';
const weakDevice =
  (navigator.hardwareConcurrency || 8) <= 4 ||
  (navigator.deviceMemory || 8) <= 3 ||
  Math.min(screen.width, screen.height) * (window.devicePixelRatio || 1) < 700;
let low = qualityPref === 'low' || (qualityPref === 'auto' && weakDevice);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: low ? 'low-power' : 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 250);
let roomLight = null;

function applyQuality() {
  renderer.setPixelRatio(low ? Math.min(window.devicePixelRatio || 1, 1) : Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = !low;
  if (sun) sun.castShadow = !low;
  camera.far = low ? 90 : 250;
  camera.updateProjectionMatrix();
  if (scene.fog) {
    scene.fog.near = low ? 30 : 45;
    scene.fog.far = low ? 85 : 110;
  }
  if (roomLight) roomLight.visible = !low;
  // Materialları yenidən tərtib et (kölgə dəyişdi)
  scene.traverse((o) => {
    if (o.material) o.material.needsUpdate = true;
  });
  resize();
}

function setQuality(q) {
  qualityPref = q || 'auto';
  low = qualityPref === 'low' || (qualityPref === 'auto' && weakDevice);
  fps.frames = 0;
  fps.time = 0;
  fps.checked = false;
  applyQuality();
}

// Avto rejimdə FPS aşağıdırsa sadə rejimə keç
const fps = { frames: 0, time: 0, checked: false };
function watchFps(dt) {
  if (qualityPref !== 'auto' || low || fps.checked || mode !== 'school') return;
  fps.frames++;
  fps.time += dt;
  if (fps.time >= 4) {
    fps.checked = true;
    if (fps.frames / fps.time < 28) {
      low = true;
      applyQuality();
    }
  }
}
let scene = new THREE.Scene();
let sun = null;

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function baseScene(bg, outdoor) {
  const s = new THREE.Scene();
  if (outdoor) {
    s.background = skyTexture();
    s.fog = new THREE.Fog('#CFE9FA', 45, 110);
  } else {
    s.background = new THREE.Color(bg);
  }
  s.add(new THREE.HemisphereLight('#FFFFFF', '#8D7B68', 1.25));
  sun = new THREE.DirectionalLight('#FFF4E0', 2.2);
  sun.position.set(8, 16, 10);
  sun.castShadow = !low;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -16;
  sc.right = sc.top = 16;
  sc.near = 1;
  sc.far = 60;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  s.add(sun, sun.target);
  return s;
}

// ================= Vəziyyət =================
let mode = 'idle'; // creator | school
let avatar = null;
let school = null;
let paused = false;
let playerName = '';
const input = { x: 0, y: 0 };
let currentRoom = null;
let greeted = false;
let waveUntil = 0;
let creatorSpin = 0.4;
let path = []; // avtomatik gediş nöqtələri
const RADIUS = 0.32;

// Kamera
const cam = { yaw: Math.PI, pitch: 0.42, dist: 6.5, wantDist: 6.5, lastManual: -10 };
const camTarget = new THREE.Vector3();
const raycaster = new THREE.Raycaster();

// ================= Personaj yaratma =================
function showCreator(cfg) {
  mode = 'creator';
  scene = baseScene('#FFF8E1', false);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.2, 48), new THREE.MeshStandardMaterial({ color: '#80CBC4', roughness: 0.8 }));
  floor.position.y = -0.1;
  floor.receiveShadow = true;
  scene.add(floor);
  avatar = buildAvatar(cfg);
  avatar.traverse((o) => (o.castShadow = true));
  avatar.rotation.y = 0.4;
  scene.add(avatar);
  sun.target.position.set(0, 0, 0);
  camera.position.set(0, 1.35, 3.6);
  camera.lookAt(0, 0.95, 0);
  for (const id of ['hud', 'joy', 'panel', 'mapBtn', 'map']) $(id).style.display = 'none';
  waveUntil = performance.now() / 1000 + 1.5;
}

function updateAvatar(cfg) {
  if (!avatar) return;
  const rot = avatar.rotation.y;
  const pos = avatar.position.clone();
  scene.remove(avatar);
  avatar = buildAvatar(cfg);
  avatar.traverse((o) => (o.castShadow = true));
  avatar.rotation.y = rot;
  avatar.position.copy(pos);
  scene.add(avatar);
  if (mode === 'creator') waveUntil = performance.now() / 1000 + 1.0;
}

// ================= Məktəb =================
function enterSchool(data) {
  mode = 'school';
  playerName = data.name || '';
  scene = baseScene('#BDE7FF', true);
  school = buildSchool(data.rooms || [], data.schoolName || 'Tutuquşu məktəbi');
  scene.add(school.group);
  // Sinif lampalarının işığı: bir işıq personajın olduğu otağa keçir
  roomLight = new THREE.PointLight('#FFF3D6', 9, 11, 1.6);
  roomLight.position.set(0, LAYOUT.wallH - 0.4, 0);
  scene.add(roomLight);
  if (data.quality) {
    qualityPref = data.quality;
    low = qualityPref === 'low' || (qualityPref === 'auto' && weakDevice);
  }
  applyQuality();
  avatar = buildAvatar(data.avatar);
  avatar.traverse((o) => (o.castShadow = true));
  const p = data.position;
  if (p && !blocked(p.x, p.z)) {
    avatar.position.set(p.x, 0, p.z);
    avatar.rotation.y = p.ry ?? Math.PI;
  } else {
    avatar.position.set(0, 0, 20);
    avatar.rotation.y = Math.PI;
  }
  scene.add(avatar);
  cam.yaw = avatar.rotation.y + Math.PI;
  greeted = false;
  currentRoom = null;
  path = [];
  $('hud').style.display = 'flex';
  $('joy').style.display = 'block';
  $('mapBtn').style.display = 'block';
  $('panel').style.display = 'none';
  $('name').textContent = playerName;
  setStars(data.stars || 0);
  buildMap();
  placeCamera(1, true);
}

function setStars(n) {
  $('stars').textContent = '⭐ ' + n;
}

// ---------- Toqquşma ----------
function blocked(x, z) {
  for (const c of school.colliders) {
    if (x + RADIUS > c.minX && x - RADIUS < c.maxX && z + RADIUS > c.minZ && z - RADIUS < c.maxZ) return true;
  }
  return false;
}

function roomAt(x, z) {
  for (const r of school.rooms) {
    const b = r.bounds;
    if (x > b.minX + 0.2 && x < b.maxX - 0.2 && z > b.minZ && z < b.maxZ) return r;
  }
  return null;
}

// ---------- Kamera ----------
function placeCamera(dt, snap = false) {
  const p = avatar.position;
  const inside = p.z < LAYOUT.front;
  // Bina içində kamera bir az yaxın və yuxarıdan
  // İçəridə tavan var: kamera alçaq və yaxın olur
  const baseDist = inside ? Math.min(cam.wantDist, 4.4) : cam.wantDist;
  const pitch = inside ? Math.min(cam.pitch, 0.36) : cam.pitch;
  camTarget.set(p.x, 1.3, p.z);
  // Divar kameranı bağlamasın: hədəfdən kameraya şüa
  const dir = new THREE.Vector3(
    Math.sin(cam.yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(cam.yaw) * Math.cos(pitch),
  );
  raycaster.set(camTarget, dir);
  raycaster.far = baseDist;
  const hit = raycaster.intersectObjects(school.walls, false)[0];
  const d = hit ? Math.max(1.0, hit.distance - 0.35) : baseDist;
  cam.dist += (d - cam.dist) * (snap ? 1 : Math.min(1, d < cam.dist ? dt * 18 : dt * 4));
  const want = camTarget.clone().addScaledVector(dir, cam.dist);
  // Kamera tavandan yuxarı çıxmasın (bina sərhədində də)
  if (inside || want.z < LAYOUT.front + 0.3) want.y = Math.min(want.y, LAYOUT.wallH - 0.25);
  if (snap) camera.position.copy(want);
  else camera.position.lerp(want, Math.min(1, dt * 12));
  camera.lookAt(camTarget);
  // Kölgə işığı personajı izləyir
  sun.position.set(p.x + 8, 16, p.z + 10);
  sun.target.position.set(p.x, 0, p.z);
  // Otaq işığı: personaj olduğu otağın tavanında, dəhlizdə isə üstündə
  if (roomLight && !low) {
    const r = roomAt(p.x, p.z);
    if (r && r.light) roomLight.position.copy(r.light);
    else roomLight.position.set(0, LAYOUT.wallH - 0.4, Math.min(p.z, LAYOUT.front - 1));
    roomLight.intensity = inside ? 9 : 0;
  }
}

// ---------- Hərəkət ----------
const SPEED = 4.4;
function moveVector() {
  // Avtomatik gediş
  if (path.length && !joyActive) {
    const t = path[0];
    const dx = t.x - avatar.position.x;
    const dz = t.z - avatar.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.3) {
      path.shift();
      return moveVector();
    }
    return { x: dx / d, z: dz / d, mag: 1 };
  }
  const mag = Math.min(1, Math.hypot(input.x, input.y));
  if (mag < 0.08) return { x: 0, z: 0, mag: 0 };
  // Joystik kameraya nisbətən: yuxarı = kameradan irəli
  const fx = -Math.sin(cam.yaw);
  const fz = -Math.cos(cam.yaw);
  const rx = -fz;
  const rz = fx;
  const mx = fx * -input.y + rx * input.x;
  const mz = fz * -input.y + rz * input.x;
  const l = Math.hypot(mx, mz) || 1;
  return { x: mx / l, z: mz / l, mag };
}

function updateSchool(dt, t) {
  const mv = moveVector();
  if (mv.mag > 0) {
    const step = SPEED * mv.mag * dt;
    const p = avatar.position;
    const nx = p.x + mv.x * step;
    const nz = p.z + mv.z * step;
    let moved = false;
    if (!blocked(nx, p.z)) {
      p.x = nx;
      moved = true;
    }
    if (!blocked(p.x, nz)) {
      p.z = nz;
      moved = true;
    }
    if (!moved && path.length) path.shift();
    const target = Math.atan2(mv.x, mv.z);
    let d = target - avatar.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    avatar.rotation.y += d * Math.min(1, dt * 12);
    // Barmaqla fırlatmayıbsa, kamera yavaşca arxaya keçir
    if (t - cam.lastManual > 1.8) {
      let dy = avatar.rotation.y + Math.PI - cam.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      cam.yaw += dy * Math.min(1, dt * 1.6);
    }
  }
  animateAvatar(avatar, dt, mv.mag, t);

  // Otaq
  const room = roomAt(avatar.position.x, avatar.position.z);
  if (room !== currentRoom) {
    currentRoom = room;
    showPanel(room);
    if (room) {
      send({ type: 'enterRoom', room: room.def.id });
      bubble(`${room.def.emoji} ${room.def.title} otağına xoş gəldin!`);
      room.waveUntil = t + 2;
    }
  }
  // Müəllimlər
  for (const r of school.rooms) {
    animateAvatar(r.teacher, dt, 0, t + r.zc);
    if (r.waveUntil && t < r.waveUntil) waveAvatar(r.teacher, t);
    else resetWave(r.teacher);
  }

  // Maskot
  const parrot = school.parrot;
  parrot.position.y = 1 + Math.abs(Math.sin(t * 2)) * 0.08;
  const pdx = avatar.position.x - parrot.position.x;
  const pdz = avatar.position.z - parrot.position.z;
  parrot.rotation.y = Math.atan2(pdx, pdz);
  const near = Math.hypot(pdx, pdz) < 3.5;
  parrot.userData.wings.forEach((w, i) => (w.rotation.z = near ? (i ? -1 : 1) * (0.3 + Math.sin(t * 18) * 0.5) : 0));
  if (near && !greeted) {
    greeted = true;
    send({ type: 'greet' });
    bubble(`Xoş gəldin, ${playerName}! 👋`);
  }
  if (Math.hypot(pdx, pdz) > 8) greeted = false;

  // Bayraq
  const pos = school.flag.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, Math.sin(x * 3 + t * 4) * 0.09 * (x + 1));
  }
  pos.needsUpdate = true;

  // Həyətdəki şagirdlər
  for (const n of school.npcs) {
    const u = n.userData;
    const dx = u.target.x - n.position.x;
    const dz = u.target.z - n.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.2) {
      u.wait -= dt;
      animateAvatar(n, dt, 0, t);
      if (u.wait <= 0) {
        u.target.set(-16 + Math.random() * 32, 0, 11 + Math.random() * 17);
        u.wait = 2 + Math.random() * 4;
      }
    } else {
      const sp = 1.6 * dt;
      n.position.x += (dx / d) * sp;
      n.position.z += (dz / d) * sp;
      n.rotation.y = Math.atan2(dx, dz);
      animateAvatar(n, dt, 0.45, t);
    }
  }

  placeCamera(dt);
}

// ---------- Avtomatik yol: hər hansı otağa və ya həyətə ----------
function routeTo(target, targetRoom) {
  const pts = [];
  const p = avatar.position;
  const here = roomAt(p.x, p.z);
  const outside = p.z > LAYOUT.front - 0.2;
  if (here && here !== targetRoom) pts.push(here.door.clone().setX(here.door.x * 0.6), here.corridor.clone());
  if (outside && targetRoom) pts.push(new THREE.Vector3(0, 0, Math.max(p.z, LAYOUT.front + 2)), new THREE.Vector3(0, 0, LAYOUT.front - 1.2));
  if (!outside && !targetRoom && !here) pts.push(new THREE.Vector3(0, 0, p.z));
  if (targetRoom && here !== targetRoom) pts.push(targetRoom.corridor.clone(), targetRoom.door.clone().setX(targetRoom.door.x * 1.25));
  if (!targetRoom && !outside) pts.push(new THREE.Vector3(0, 0, LAYOUT.front - 1), new THREE.Vector3(0, 0, LAYOUT.front + 3));
  pts.push(target.clone());
  path = pts;
}

function goToRoom(id) {
  const r = school.rooms.find((x) => x.def.id === id);
  if (!r) return;
  // Lövhənin qarşısına
  const t = r.center.clone();
  t.x = r.door.x + r.side * 4.0;
  routeTo(t, r);
  hideMap();
}

// ---------- Panel: otaqdakı dərslər ----------
function showPanel(room) {
  const panel = $('panel');
  if (!room) {
    panel.style.display = 'none';
    return;
  }
  const lessons = room.def.lessons || [];
  panel.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'phead';
  head.textContent = `${room.def.emoji} ${room.def.title}`;
  head.style.background = room.def.color;
  panel.appendChild(head);
  const row = document.createElement('div');
  row.className = 'prow';
  lessons.forEach((l, i) => {
    const b = document.createElement('button');
    b.className = 'lesson';
    b.innerHTML = `<span class="le">${l.emoji}</span><span class="lt">${l.title}</span>`;
    b.style.borderColor = room.def.color;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      send({ type: 'lesson', room: room.def.id, index: i, position: savePos() });
    });
    row.appendChild(b);
  });
  panel.appendChild(row);
  panel.style.display = 'block';
}

// ---------- Xəritə ----------
function buildMap() {
  const list = $('mapList');
  list.innerHTML = '';
  const yard = document.createElement('button');
  yard.className = 'mapItem';
  yard.textContent = '🌳 Həyət';
  yard.style.background = '#8BC34A';
  yard.onclick = () => {
    routeTo(new THREE.Vector3(0, 0, 14), null);
    hideMap();
  };
  list.appendChild(yard);
  for (const r of school.rooms) {
    const b = document.createElement('button');
    b.className = 'mapItem';
    b.textContent = `${r.def.emoji} ${r.def.title}`;
    b.style.background = r.def.color;
    b.onclick = () => goToRoom(r.def.id);
    list.appendChild(b);
  }
}
const hideMap = () => ($('map').style.display = 'none');
$('mapBtn').addEventListener('click', () => ($('map').style.display = $('map').style.display === 'flex' ? 'none' : 'flex'));
$('mapClose').addEventListener('click', hideMap);

let bubbleTimer = 0;
function bubble(text) {
  const b = $('bubble');
  b.textContent = text;
  b.style.display = 'block';
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => (b.style.display = 'none'), 3200);
}

// ================= Joystik =================
const joy = $('joy');
const knob = $('knob');
let joyId = null;
let joyActive = false;
let joyCenter = { x: 0, y: 0 };
const R = 62;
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
  e.stopPropagation();
  joyId = e.pointerId;
  joyActive = true;
  path = [];
  joy.setPointerCapture(e.pointerId);
  const r = joy.getBoundingClientRect();
  joyCenter = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  joyMove(e);
});
joy.addEventListener('pointermove', (e) => e.pointerId === joyId && joyMove(e));
const joyEnd = (e) => {
  if (e.pointerId !== joyId) return;
  joyId = null;
  joyActive = false;
  input.x = input.y = 0;
  knob.style.transform = 'translate(0,0)';
};
joy.addEventListener('pointerup', joyEnd);
joy.addEventListener('pointercancel', joyEnd);

// ================= Ekran jestləri: fırlat, yaxınlaşdır, toxun-get =================
const pointers = new Map();
let pinchStart = 0;
let pinchDist = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
    pinchDist = cam.wantDist;
  }
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x;
  const dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;
  if (mode === 'creator') {
    if (avatar) avatar.rotation.y += dx * 0.01;
    creatorSpin = 0;
    return;
  }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    cam.wantDist = THREE.MathUtils.clamp(pinchDist * (pinchStart / Math.max(20, d)), 2.5, 12);
  } else {
    cam.yaw -= dx * 0.008;
    cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * 0.005, 0.12, 1.25);
  }
  cam.lastManual = performance.now() / 1000;
});
const ptrUp = (e) => {
  const p = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  if (!p || mode !== 'school') return;
  const moved = Math.hypot(e.clientX - p.sx, e.clientY - p.sy);
  if (moved < 12 && performance.now() - p.t < 350 && pointers.size === 0) tap(e.clientX, e.clientY);
};
canvas.addEventListener('pointerup', ptrUp);
canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
canvas.addEventListener('wheel', (e) => {
  cam.wantDist = THREE.MathUtils.clamp(cam.wantDist + e.deltaY * 0.01, 2.5, 12);
});

/** Toxunulan yerə get; qapıya/otağa/lövhəyə toxunanda həmin otağa gir. */
function tap(cx, cy) {
  const ndc = new THREE.Vector2((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  raycaster.far = 200;
  const hits = raycaster.intersectObjects(school.group.children, true);
  for (const h of hits) {
    let o = h.object;
    while (o && !o.userData.board && !o.userData.teacher && !o.userData.room) o = o.parent;
    if (!o) continue;
    const id = o.userData.board || o.userData.teacher || o.userData.room;
    const r = school.rooms.find((x) => x.def.id === id);
    if (!r) continue;
    if (currentRoom === r && (o.userData.board || o.userData.teacher)) {
      send({ type: 'room', room: id, position: savePos() });
      return;
    }
    if (o.userData.room && currentRoom === r) {
      path = [h.point.clone()];
      return;
    }
    goToRoom(id);
    return;
  }
  const p = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) {
    const targetRoom = roomAt(p.x, p.z);
    if (targetRoom && targetRoom !== currentRoom) routeTo(p, targetRoom);
    else path = [p];
  }
}

$('menu').addEventListener('click', () => send({ type: 'menu', position: savePos() }));

function savePos() {
  return avatar ? { x: avatar.position.x, z: avatar.position.z, ry: avatar.rotation.y } : null;
}

// ================= Əsas dövr =================
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (paused) return;
  watchFps(dt);
  step(dt, now / 1000);
  renderer.render(scene, camera);
}
function step(dt, t) {
  if (mode === 'creator' && avatar) {
    avatar.rotation.y += creatorSpin * dt;
    animateAvatar(avatar, dt, 0, t);
    if (t < waveUntil) waveAvatar(avatar, t);
    else resetWave(avatar);
  } else if (mode === 'school' && avatar) {
    updateSchool(dt, t);
  }
}
requestAnimationFrame(loop);

// ================= Flutter-dən çağırılan API =================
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
  goToRoom,
  setQuality,
  quality: () => (low ? 'low' : 'high'),
  // Avtomatik testlər üçün
  _debug: {
    outbox,
    step: (seconds) => {
      for (let i = 0; i < seconds * 30; i++) step(1 / 30, performance.now() / 1000 + i / 30);
      renderer.render(scene, camera);
    },
    position: () => avatar && { x: avatar.position.x, z: avatar.position.z },
    room: () => currentRoom && currentRoom.def.id,
    input,
    tap,
    cam,
    calls: () => renderer.info.render.calls,
  },
};
send({ type: 'ready' });
