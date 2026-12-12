import * as THREE from 'three';
import { animateAvatar, buildAvatar, resetWave, stopTalk, talkAvatar, waveAvatar } from './avatar.js';
import { boardTexture, labelTexture, skyTexture } from './textures.js';
import { buildSchool, LAYOUT } from './world.js';
import { music } from './music.js';

// ================= Flutter ilə əlaqə =================
const outbox = [];
const send = (msg) => {
  outbox.push(msg);
  if (msg.type === 'say' || msg.type === 'ask') music.duck(msg.type === 'ask' ? 6 : 3);
  try {
    window.FlutterBridge?.postMessage(JSON.stringify(msg));
  } catch (_) {}
};
// Səs bitənə qədər gözləmək: Flutter səsi çalıb qurtaranda sayDone(sid) çağırır
let sayId = 0;
const sayWaits = new Map();
function sayWait(ids) {
  const sid = ++sayId;
  send({ type: 'say', ids, sid });
  if (!window.FlutterBridge) return Promise.resolve();
  return new Promise((res) => {
    sayWaits.set(sid, res);
    setTimeout(() => sayDone(sid), 15000);
  });
}
function sayDone(sid) {
  const r = sayWaits.get(sid);
  if (!r) return;
  sayWaits.delete(sid);
  r();
}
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
renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 250);
let roomLight = null;

function applyQuality() {
  renderer.setPixelRatio(low ? Math.min(window.devicePixelRatio || 1, 0.85) : Math.min(window.devicePixelRatio || 1, 1.25));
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
  if (qualityPref !== 'auto' || low || mode !== 'school' || fading) return;
  fps.frames++;
  fps.time += dt;
  if (fps.time >= 3) {
    const f = fps.frames / fps.time;
    fps.frames = 0;
    fps.time = 0;
    // Oyun yavaşdırsa sadə rejimə keç (hər 3 saniyədən bir yoxlanır)
    if (f < 30) {
      low = true;
      applyQuality();
    }
  }
}
let scene = new THREE.Scene();
let sun = null;
let hemi = null;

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
  hemi = new THREE.HemisphereLight('#FFFFFF', '#8D7B68', 1.25);
  s.add(hemi);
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
let curFloor = 0;
let starCount = 0;
let unlockAll = false;
let camWalls = [];
let fading = false;
let running = false;
let sitting = null; // oturulan yer
let lying = null; // yataqda uzanıb
let sleeping = false;
let stuckT = 0;
let arrive = null; // avtomatik gediş bitəndə ediləcək iş
let homeGreeted = false;
let nextDay = null;
let held = null; // əldəki əşya
const flying = new Set(); // atılmış toplar
const RADIUS = 0.32;

// Kamera
const cam = { yaw: Math.PI, pitch: 0.42, dist: 6.5, wantDist: 6.5, lastManual: -10 };
const camTarget = new THREE.Vector3();
const raycaster = new THREE.Raycaster();

// ================= Personaj yaratma =================
function showCreator(cfg) {
  mode = 'creator';
  syncMusic();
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
  for (const id of ['hud', 'joy', 'panel', 'mapBtn', 'map', 'zoom', 'acts']) $(id).style.display = 'none';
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
  school = buildSchool(
    data.floors && data.floors.length ? data.floors : data.rooms || [],
    data.schoolName || 'Tutuquşu məktəbi',
    data.courts || [],
  );
  scene.add(school.group);
  unlockAll = !!data.unlockAll;
  starCount = data.stars || 0;
  // Hər mərtəbənin pilləkən zonası ayrıca "otaq"dır
  school.floors.forEach((f, i) => {
    f.stairs = { kind: 'stairs', floor: i, def: { id: '_stairs', emoji: '🪜', title: 'Pilləkən', color: '#455A64' } };
  });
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
  setFloor(p && p.f ? Math.min(p.f, school.floors.length - 1) : 0);
  if (p && !blocked(p.x, p.z)) {
    avatar.position.set(p.x, curFloor * school.FH, p.z);
    avatar.rotation.y = p.ry ?? Math.PI;
  } else {
    setFloor(0);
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
  $('zoom').style.display = 'flex';
  $('acts').style.display = 'flex';
  running = false;
  sitting = null;
  lying = null;
  sleeping = false;
  arrive = null;
  homeGreeted = false;
  held = null;
  flying.clear();
  actState = '';
  $('panel').style.display = 'none';
  $('name').textContent = data.className ? `${playerName} · ${data.className}` : playerName;
  setStars(data.stars || 0);
  setupNpcs(data);
  setupClass(data);
  music.setEnabled(data.music !== false);
  syncMusic();
  buildMap();
  placeCamera(1, true);
}

function setStars(n) {
  starCount = n;
  $('stars').textContent = '⭐ ' + n;
  if (currentRoom && currentRoom.kind === 'stairs') showPanel(currentRoom);
}

// ---------- Mərtəbələr ----------
function setFloor(i) {
  curFloor = i;
  school.floors.forEach((f, k) => (f.group.visible = k === i));
  camWalls = [...school.walls, ...school.floors[i].walls];
  if (avatar) avatar.position.y = i * school.FH;
}

function floorLocked(i) {
  const need = school.floors[i].need || 0;
  return !unlockAll && starCount < need ? need : 0;
}

/** Pilləkənlə başqa mərtəbəyə keç (qaralma effekti ilə). */
function changeFloor(i, after) {
  if (fading) return;
  if (i === curFloor) {
    after && after();
    return;
  }
  const need = floorLocked(i);
  if (need) {
    bubble(`🔒 Bu mərtəbə ${need} ⭐ ilə açılır. Səndə ${starCount} ⭐ var. Oyna, ulduz topla!`);
    send({ type: 'locked', floor: i, need });
    return;
  }
  fading = true;
  path = [];
  $('fade').style.opacity = '1';
  setTimeout(() => {
    if (sitting) standUp();
    setFloor(i);
    avatar.position.set(L_STAIR_X, i * school.FH, school.stairZ + 1.3);
    avatar.rotation.y = 0;
    cam.yaw = Math.PI;
    currentRoom = null;
    showPanel(null);
    placeCamera(1, true);
    const f = school.floors[i];
    bubble(`${f.emoji || '🏫'} ${i + 1}-ci mərtəbə: ${f.title}`);
    send({ type: 'floor', floor: i });
    $('fade').style.opacity = '0';
    setTimeout(() => {
      fading = false;
      after && after();
    }, 380);
  }, 380);
}
const L_STAIR_X = 0.9;

// ---------- Pilləkənlə ayaqla qalxmaq / düşmək ----------
// Sol yarı yuxarı qalxır, sağ yarı (2-ci mərtəbədən) aşağı düşür.
let stairBlock = 0;
function stairStep(dt) {
  if (fading || !school || lying) return;
  const p = avatar.position;
  const base = curFloor * school.FH;
  const z0 = school.stairZ - 0.59;
  let y = base;
  if (p.z < z0 && p.z > school.back && Math.abs(p.x) < LAYOUT.halfW) {
    // Hamar maili yol (pillələr görüntüdür): titrəmə olmasın
    const f = Math.min(1, (z0 - p.z) / 4.2);
    const top = p.z < school.back + 0.9;
    if (p.x < -0.15 && curFloor < school.floors.length - 1) {
      y = base + f * LAYOUT.wallH;
      if (top) climbTo(curFloor + 1);
    } else if (p.x > 0.15 && curFloor > 0) {
      y = base - f * school.FH;
      if (top) climbTo(curFloor - 1);
    }
  }
  p.y += (y - p.y) * Math.min(1, dt * 14);
}
function climbTo(i) {
  if (floorLocked(i)) {
    if (performance.now() - stairBlock > 2500) changeFloor(i); // qıfıl mesajı
    stairBlock = performance.now();
    avatar.position.z = school.back + 2.2; // geri qayıt
    path = [];
    return;
  }
  changeFloor(i);
}

// ---------- Toqquşma ----------
function blocked(x, z) {
  for (const c of school.floors[curFloor].colliders) {
    if (x + RADIUS > c.minX && x - RADIUS < c.maxX && z + RADIUS > c.minZ && z - RADIUS < c.maxZ) return true;
  }
  for (const c of school.colliders) {
    if (x + RADIUS > c.minX && x - RADIUS < c.maxX && z + RADIUS > c.minZ && z - RADIUS < c.maxZ) return true;
  }
  return false;
}

function roomAt(x, z) {
  for (const r of school.floors[curFloor].rooms) {
    const b = r.bounds;
    if (x > b.minX + 0.2 && x < b.maxX - 0.2 && z > b.minZ && z < b.maxZ) return r;
  }
  if (z < school.stairZ - 0.3 && Math.abs(x) < LAYOUT.halfW && z > school.back) return school.floors[curFloor].stairs;
  if (curFloor === 0 && inHouse(x, z)) return school.house;
  if (curFloor === 0 && z > LAYOUT.front) {
    for (const r of school.courts) {
      const b = r.bounds;
      if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) return r;
    }
  }
  return null;
}
const findTarget = (id) => (id === '_ev' ? school.house : school.rooms.find((x) => x.def.id === id) || school.courts.find((x) => x.def.id === id));
function inHouse(x, z) {
  const h = school && school.house;
  if (!h) return false;
  const b = h.bounds;
  return x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ;
}

// ---------- Kamera ----------
function placeCamera(dt, snap = false) {
  const p = avatar.position;
  const home = curFloor === 0 && inHouse(p.x, p.z);
  const inside = p.z < LAYOUT.front || home;
  // Bina içində kamera bir az yaxın və yuxarıdan
  // İçəridə tavan var: kamera alçaq və yaxın olur
  const baseDist = inside ? Math.min(cam.wantDist, 5) : cam.wantDist;
  const pitch = inside ? Math.min(cam.pitch, 0.36) : cam.pitch;
  const fy = curFloor * school.FH;
  camTarget.set(p.x, p.y + 1.3, p.z);
  // Divar kameranı bağlamasın: hədəfdən kameraya şüa
  const dir = new THREE.Vector3(
    Math.sin(cam.yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(cam.yaw) * Math.cos(pitch),
  );
  raycaster.set(camTarget, dir);
  raycaster.far = baseDist;
  const hit = raycaster.intersectObjects(camWalls, false)[0];
  const d = hit ? Math.max(1.0, hit.distance - 0.35) : baseDist;
  cam.dist += (d - cam.dist) * (snap ? 1 : Math.min(1, d < cam.dist ? dt * 18 : dt * 4));
  const want = camTarget.clone().addScaledVector(dir, cam.dist);
  // Kamera tavandan yuxarı çıxmasın (bina sərhədində də)
  const onStair = p.z < school.stairZ && Math.abs(p.x) < LAYOUT.halfW && Math.abs(p.y - fy) > 0.08;
  if (lying) {
    // Yataqda: yandan və yuxarıdan baxış
    const b = school.house.bed;
    want.set(b.x - 2.3, 2.3, b.z - 2.2);
    camTarget.set(b.x, 0.7, b.z);
  } else if (lesson && homeRoom) {
    // Dərs vaxtı: sinfin arxasından bütün sinfə və lövhəyə baxış
    want.set(homeRoom.side * (LAYOUT.halfW + 0.45), fy + 2.8, homeRoom.zc);
    camTarget.set(homeRoom.board.position.x, fy + 1.3, homeRoom.zc);
  } else if (onStair) {
    // Pilləkəndə kamera yandan və yuxarıdan baxır: personaj tam görünür
    const up = p.y > fy;
    want.set(up ? 1.7 : -1.4, up ? Math.min(p.y + 2.0, fy + LAYOUT.wallH + school.FH - 0.4) : fy + 2.7, Math.min(p.z + 2.6, school.stairZ - 0.2));
    camTarget.set(p.x, p.y + 0.9, p.z);
  } else if (home) {
    // Evin içi: kamera tavandan və divarlardan çıxmasın
    const b = school.house.bounds;
    want.y = Math.min(want.y, school.house.H - 0.3);
    want.x = Math.max(b.minX + 0.25, Math.min(b.maxX - 0.25, want.x));
    want.z = Math.max(b.minZ + 0.25, Math.min(b.maxZ - 0.25, want.z));
  } else if (inside || want.z < LAYOUT.front + 0.3) want.y = Math.min(want.y, fy + LAYOUT.wallH - 0.25);
  if (snap) camera.position.copy(want);
  else camera.position.lerp(want, Math.min(1, dt * 12));
  camera.lookAt(camTarget);
  // Kölgə işığı personajı izləyir
  sun.position.set(p.x + 8, fy + 16, p.z + 10);
  sun.target.position.set(p.x, fy, p.z);
  // Otaq işığı: personaj olduğu otağın tavanında, dəhlizdə isə üstündə
  if (roomLight && !low) {
    const r = roomAt(p.x, p.z);
    if (r && r.light) roomLight.position.copy(r.light);
    else roomLight.position.set(0, fy + LAYOUT.wallH - 0.4, Math.min(p.z, LAYOUT.front - 1));
    roomLight.intensity = inside ? (home ? 7 : 9) : 0;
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
  const mv = sleeping ? { x: 0, z: 0, mag: 0 } : moveVector();
  if (mv.mag > 0 && lying) getUp();
  if (mv.mag > 0 && sitting) standUp();
  if (arrive && joyActive) arrive = null;
  if (arrive && !path.length) {
    const f = arrive;
    arrive = null;
    f();
  }
  if (mv.mag > 0) {
    const step = SPEED * (running ? 1.8 : 1) * mv.mag * dt;
    const p = avatar.position;
    const nx = p.x + mv.x * step;
    const nz = p.z + mv.z * step;
    let moved = false;
    if (!blocked(nx, p.z) && !bumps(p.x, p.z, nx, p.z)) {
      p.x = nx;
      moved = true;
    }
    if (!blocked(p.x, nz) && !bumps(p.x, p.z, p.x, nz)) {
      p.z = nz;
      moved = true;
    }
    if (moved) stuckT = 0;
    else if (path.length) {
      // Kimsə yolu kəsib: yan addım at, çox ilişsə növbəti nöqtəyə keç
      stuckT += dt;
      const sx = p.x - mv.z * step;
      const sz = p.z + mv.x * step;
      if (!blocked(sx, sz) && !bumps(p.x, p.z, sx, sz)) p.set(sx, p.y, sz);
      if (stuckT > 1.2) {
        path.shift();
        stuckT = 0;
      }
    }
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
  if (t < waveUntil && !held) waveAvatar(avatar, t);
  else if (!held) resetWave(avatar);
  if (lying) liePose(avatar);
  else if (sitting) sitPose(avatar);
  else animateAvatar(avatar, dt, mv.mag * (running ? 1.7 : 1), t);
  if (held) holdPose(avatar);
  eatPose(t);
  stairStep(dt);
  updateBalls(dt, mv);
  updateActions();
  cullFar();

  // Otaq
  const room = roomAt(avatar.position.x, avatar.position.z);
  if (room !== currentRoom) {
    currentRoom = room;
    showPanel(room);
    if (room && room.kind === 'stairs') {
      path = [];
      bubble('🪜 Hansı mərtəbəyə qalxaq?');
    } else if (room && room.kind === 'house') {
      enterHome();
    } else if (room) {
      send({ type: 'enterRoom', room: room.def.id });
      bubble(room.kind === 'court' ? `${room.def.emoji} ${room.def.title}: oynayaq!` : `${room.def.emoji} ${room.def.title} otağına xoş gəldin!`);
      room.waveUntil = t + 2;
    }
  }
  // Müəllimlər
  for (const r of school.floors[curFloor].rooms) {
    animateAvatar(r.teacher, dt, 0, t + r.zc);
    if (r.waveUntil && t < r.waveUntil) waveAvatar(r.teacher, t);
    else if ((r.waveUntil && t < r.waveUntil + 3) || (r.talkUntil && t < r.talkUntil)) {
      resetWave(r.teacher);
      talkAvatar(r.teacher, t);
    } else {
      resetWave(r.teacher);
      stopTalk(r.teacher);
    }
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

  updateNpcs(dt, t);
  updateClass(dt, t);

  placeCamera(dt);
}

// ================= Danışan şagirdlər =================
// Həyətdəki cütlər bir-birinə sual verir; yaxınlaşanda sənə də sual verirlər.
// Məktəbin dəhlizlərində də şagirdlər gəzişir.
let npcQs = [];
let allNpcs = [];
let talk = null; // { npc, q, tries, done }
let talkCooldown = 0;
let lastQ = -1;
let talkSpr = null;
let chatSayAt = 0;
const walkerLooks = [
  { hair: 'buns', hairColor: '#5D4037', shirt: '#26A69A', pants: '#37474F', shoes: '#FFFFFF' },
  { hair: 'short', hairColor: '#212121', shirt: '#5C6BC0', pants: '#455A64', shoes: '#EF5350', skin: '#E0AC69', accessory: 'glasses' },
  { hair: 'long', hairColor: '#3E2723', shirt: '#FFA726', pants: '#6D4C41', shoes: '#42A5F5', skin: '#C68642' },
  { hair: 'spiky', hairColor: '#8D6E63', shirt: '#EF5350', pants: '#263238', shoes: '#FFEB3B' },
  { hair: 'curly', hairColor: '#1B1B1B', shirt: '#9CCC65', pants: '#3949AB', shoes: '#FFFFFF', skin: '#8D5524' },
  { hair: 'ponytail', hairColor: '#A1887F', shirt: '#F06292', pants: '#5D4037', shoes: '#26C6DA', accessory: 'bow' },
];
const nowS = () => performance.now() / 1000;

function setupNpcs(data) {
  npcQs = (data.npcQuestions || []).filter((q) => q.options && q.options.length >= 2);
  closeTalk();
  talkSpr = null; // köhnə səhnə ilə getdi
  talkCooldown = 0;
  for (const n of school.npcs) n.userData.floor = 0;
  school.walkers = [];
  const front = LAYOUT.front - 1.4;
  const backZ = school.stairZ + 1;
  school.floors.forEach((f, fi) => {
    const count = low ? 2 : 3;
    for (let k = 0; k < count; k++) {
      const a = buildAvatar(walkerLooks[(fi * 3 + k) % walkerLooks.length]);
      const z = backZ + ((k + 0.5) / count) * (front - backZ);
      a.position.set(k % 2 ? 1.6 : -1.6, 0, z);
      Object.assign(a.userData, { floor: fi, indoor: true, area: [-2.0, 2.0, backZ, front], target: a.position.clone(), wait: 1 + k * 1.5 });
      f.group.add(a);
      school.walkers.push(a);
    }
  });
  allNpcs = [...school.npcs, ...school.walkers];
}

// Başın üstündəki danışıq balonu (cüt üçün bir sprite)
function chatSprite(u) {
  if (!u.chat) {
    u.chat = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    u.chat.renderOrder = 10;
    u.chat.visible = false;
    scene.add(u.chat);
  }
  return u.chat;
}
function setChatText(spr, text, bg, sc = 4.4) {
  spr.scale.set(sc, (sc * 150) / 720, 1);
  if (spr.userData.text === text) return;
  spr.userData.text = text;
  if (spr.material.map) spr.material.map.dispose();
  spr.material.map = labelTexture(text, { w: 720, h: 150, bg, fg: '#263238', font: 50, radius: 40 });
  spr.material.needsUpdate = true;
}
const short = (s, n = 34) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

// ---------- Personajlar bir-birinin içindən keçməsin ----------
const BODY = 0.62; // iki personajın mərkəzləri arasında ən az məsafə
function charsOnFloor() {
  const l = [];
  for (const n of allNpcs) if (n.userData.floor === curFloor && n.visible) l.push(n);
  if (curFloor === 0) for (const m of mates) l.push(m);
  return l;
}
/** Oyunçu (ox,oz)-dan (nx,nz)-yə keçəndə kiminsə içinə girirmi? Uzaqlaşmaq olar. */
function bumps(ox, oz, nx, nz) {
  for (const c of charsOnFloor()) {
    const dn = Math.hypot(nx - c.position.x, nz - c.position.z);
    if (dn < BODY && dn < Math.hypot(ox - c.position.x, oz - c.position.z)) return true;
  }
  return false;
}
function npcBlocked(n, nx, nz) {
  const fl = n.userData.floor ?? 0;
  const ox = n.position.x;
  const oz = n.position.z;
  const hit = (x, z) => {
    const dn = Math.hypot(nx - x, nz - z);
    return dn < BODY && dn < Math.hypot(ox - x, oz - z);
  };
  if (avatar && fl === curFloor && hit(avatar.position.x, avatar.position.z)) return true;
  for (const c of allNpcs) if (c !== n && (c.userData.floor ?? 0) === fl && hit(c.position.x, c.position.z)) return true;
  if (fl === 0) for (const c of mates) if (c !== n && c.userData.state !== 'seated' && hit(c.position.x, c.position.z)) return true;
  return false;
}

function wander(n, dt, t, sp = 1.6) {
  const u = n.userData;
  const dx = u.target.x - n.position.x;
  const dz = u.target.z - n.position.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.2) {
    animateAvatar(n, dt, 0, t);
    return true;
  }
  const s = Math.min(d, sp * dt);
  const nx = n.position.x + (dx / d) * s;
  const nz = n.position.z + (dz / d) * s;
  if (npcBlocked(n, nx, nz)) {
    // Qarşısında kimsə var: dayanıb gözləyir, çox gözləsə yolunu dəyişir
    u.stuck = (u.stuck || 0) + dt;
    n.rotation.y = Math.atan2(dx, dz);
    animateAvatar(n, dt, 0, t);
    if (u.stuck > 1.5) {
      u.stuck = 0;
      if (u.path && u.path.length) {
        // Yol gedən şagird kənara çəkilib keçir
        n.position.x += (dz / d) * 0.35;
        n.position.z -= (dx / d) * 0.35;
      } else if (u.area) newTarget(u);
    }
    return false;
  }
  u.stuck = 0;
  n.position.x = nx;
  n.position.z = nz;
  n.rotation.y = Math.atan2(dx, dz);
  animateAvatar(n, dt, 0.45, t);
  return false;
}
function face(n, x, z, dt) {
  const target = Math.atan2(x - n.position.x, z - n.position.z);
  let d = target - n.rotation.y;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  n.rotation.y += d * Math.min(1, dt * 8);
}
function newTarget(u) {
  const [x0, x1, z0, z1] = u.area;
  u.target.set(x0 + Math.random() * (x1 - x0), 0, z0 + Math.random() * (z1 - z0));
}

function updateNpcs(dt, t) {
  const p = avatar.position;
  for (const n of allNpcs) {
    const u = n.userData;
    if (u.floor !== curFloor) continue;
    if (talk && talk.npc === n) {
      face(n, p.x, p.z, dt);
      animateAvatar(n, dt, 0, t);
      if (u.waveUntil && t < u.waveUntil) waveAvatar(n, t);
      else {
        resetWave(n);
        if (t < talk.speakUntil) talkAvatar(n, t);
        else stopTalk(n);
      }
      if (talkSpr) talkSpr.position.set(n.position.x, n.position.y + (u.indoor ? curFloor * school.FH : 0) + 2.35, n.position.z);
      continue;
    }
    if (u.talking) stopTalk(n);
    if (u.waveUntil && t > u.waveUntil) {
      resetWave(n);
      u.waveUntil = 0;
    }
    if (u.indoor || !u.partner) {
      // Dəhlizdə tək gəzən şagird
      if (wander(n, dt, t, 1.2)) {
        u.wait -= dt;
        if (u.wait <= 0) {
          newTarget(u);
          u.wait = 1.5 + Math.random() * 4;
        }
      }
      continue;
    }
    const mate = u.partner;
    if (!u.lead) {
      // Yoldaşının yanında dayanır
      if (wander(n, dt, t) && mate.userData.chatting) face(n, mate.position.x, mate.position.z, dt);
      continue;
    }
    const arrived = wander(n, dt, t);
    const mateHere = Math.hypot(mate.position.x - mate.userData.target.x, mate.position.z - mate.userData.target.z) < 0.25;
    if (!arrived || !mateHere) {
      if (u.chat) u.chat.visible = false;
      u.chatting = false;
      continue;
    }
    // İkisi də çatıb: söhbət edirlər
    face(n, mate.position.x, mate.position.z, dt);
    if (!u.chatting) {
      u.chatting = true;
      u.said = false;
      u.chatStart = t;
      u.q = npcQs.length ? npcQs[Math.floor(Math.random() * npcQs.length)] : null;
      u.wait = 7 + Math.random() * 3;
    }
    u.wait -= dt;
    const dist = Math.hypot(n.position.x - p.x, n.position.z - p.z);
    // Yaxındadırsa, sualı uşaq səsi ilə eşidirsən
    if (u.q && !u.said && dist < 8 && !talk && t > chatSayAt) {
      u.said = true;
      chatSayAt = t + 12;
      send({ type: 'say', ids: [isBoy(n.userData.cfg) ? u.q.audioB || u.q.audio : u.q.audio] });
    }
    const spr = chatSprite(u);
    const phase = Math.floor((t - u.chatStart) / 2.4) % 2; // 0: sual, 1: cavab
    if (u.q && dist < 14 && !talk && !bellState.active && !lesson) {
      const speaker = phase ? mate : n;
      if (phase) setChatText(spr, '💡 ' + short(String(u.q.options[u.q.correct])), '#E8F5E9');
      else setChatText(spr, '❓ ' + short(u.q.q), '#FFFFFF');
      spr.position.set(speaker.position.x, speaker.position.y + 2.35, speaker.position.z);
      spr.visible = true;
      talkAvatar(speaker, t, u.pair);
    } else spr.visible = false;
    if (u.wait <= 0) {
      u.chatting = false;
      spr.visible = false;
      newTarget(u);
      mate.userData.target.set(u.target.x + 1.3, 0, u.target.z + 0.3);
      u.wait = 3;
    }
  }
  // Yaxınlaşan uşağa sual
  if (talk) {
    const n = talk.npc;
    if (n.userData.floor !== curFloor || Math.hypot(n.position.x - p.x, n.position.z - p.z) > 4.5) closeTalk();
    return;
  }
  // Zəng vurulanda və dərs vaxtı uşaqlar sual vermir
  if (!npcQs.length || t < talkCooldown || fading || sitting || lying || path.length || bellState.active || lesson) return;
  let best = null;
  let bd = 2.3;
  for (const n of allNpcs) {
    if (n.userData.floor !== curFloor || !n.visible || t < (n.userData.quietUntil || 0)) continue;
    const d = Math.hypot(n.position.x - p.x, n.position.z - p.z);
    if (d < bd) {
      bd = d;
      best = n;
    }
  }
  if (best) openTalk(best, t);
}

function openTalk(n, t) {
  let i = Math.floor(Math.random() * npcQs.length);
  if (i === lastQ && npcQs.length > 1) i = (i + 1) % npcQs.length;
  lastQ = i;
  const q = npcQs[i];
  talk = { npc: n, q, tries: 0, done: false, speakUntil: t + 4 };
  if (!talkSpr) {
    talkSpr = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    talkSpr.renderOrder = 11;
    scene.add(talkSpr);
  }
  setChatText(talkSpr, '❓ ' + short(q.q, 40), '#FFF8E1', 2.4);
  talkSpr.visible = true;
  n.userData.waveUntil = t + 1.2;
  for (const m of allNpcs) if (m.userData.chat) m.userData.chat.visible = false;
  path = [];
  $('talkQ').textContent = '🙋 ' + q.q;
  $('talkV').textContent = q.visual || '';
  $('talkV').style.display = q.visual ? 'block' : 'none';
  const box = $('talkO');
  box.innerHTML = '';
  const order = q.options.map((_, k) => k).sort(() => Math.random() - 0.5);
  for (const k of order) {
    const b = document.createElement('button');
    b.className = 'topt';
    b.textContent = q.options[k];
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      answerTalk(k, b);
    });
    box.appendChild(b);
  }
  $('talk').style.display = 'block';
  const boy = isBoy(n.userData.cfg);
  talk.boy = boy;
  send({ type: 'say', ids: [boy ? 'kidb_hi' : 'kid_hi', boy ? q.audioB || q.audio : q.audio] });
}

function answerTalk(k, btn) {
  if (!talk || talk.done) return;
  const q = talk.q;
  if (k === q.correct) {
    talk.done = true;
    btn.classList.add('ok');
    talk.npc.userData.waveUntil = nowS() + 1.2;
    talk.speakUntil = nowS() + 3;
    setChatText(talkSpr, '⭐ Afərin, düzdür!', '#E8F5E9', 2.4);
    send({ type: 'npc', correct: true, boy: talk.boy });
    bubble('⭐ Afərin! Düz cavab!');
    setTimeout(() => closeTalk(12), 1400);
  } else {
    btn.classList.add('bad');
    btn.disabled = true;
    talk.tries++;
    talk.speakUntil = nowS() + 2;
    setChatText(talkSpr, '🤔 Yox, bir də fikirləş', '#FFEBEE', 2.4);
    send({ type: 'npc', correct: false, boy: talk.boy });
    if (talk.tries >= 2) {
      talk.done = true;
      const right = [...$('talkO').children].find((b) => b.textContent === String(q.options[q.correct]));
      if (right) right.classList.add('ok');
      setTimeout(() => closeTalk(10), 2200);
    }
  }
}

function closeTalk(cool = 8) {
  const el = $('talk');
  if (el) el.style.display = 'none';
  if (talkSpr) talkSpr.visible = false;
  if (talk) {
    talk.npc.userData.quietUntil = nowS() + 45;
    talkCooldown = nowS() + cool;
  }
  talk = null;
}
$('talkX').addEventListener('click', (e) => {
  e.stopPropagation();
  closeTalk();
});

// ================= Məktəb günü: cədvəl, zəng, dərs, tənəffüs, yeməkxana =================
const mateNames = ['Aysel', 'Murad', 'Nərmin', 'Elvin', 'Ləman', 'Tural', 'Zəhra', 'Kamran'];
const mateLooks = [
  { hair: 'ponytail', hairColor: '#4E342E', shirt: '#F48FB1', pants: '#3949AB', shoes: '#FFFFFF', accessory: 'bow' },
  { hair: 'short', hairColor: '#212121', shirt: '#4FC3F7', pants: '#37474F', shoes: '#EF5350', skin: '#E0AC69' },
  { hair: 'long', hairColor: '#6D4C41', shirt: '#FFB74D', pants: '#5D4037', shoes: '#26A69A' },
  { hair: 'spiky', hairColor: '#3E2723', shirt: '#81C784', pants: '#263238', shoes: '#FFEB3B', skin: '#C68642' },
  { hair: 'buns', hairColor: '#1B1B1B', shirt: '#BA68C8', pants: '#455A64', shoes: '#FFFFFF', skin: '#8D5524' },
  { hair: 'curly', hairColor: '#5D4037', shirt: '#E57373', pants: '#283593', shoes: '#42A5F5', accessory: 'glasses' },
  { hair: 'ponytail', hairColor: '#A1887F', shirt: '#4DB6AC', pants: '#6D4C41', shoes: '#F06292' },
  { hair: 'short', hairColor: '#8D6E63', shirt: '#FFD54F', pants: '#1A237E', shoes: '#FFFFFF', accessory: 'cap' },
];
const maleTeacherLook = { hair: 'short', hairColor: '#424242', shirt: '#546E7A', pants: '#263238', shoes: '#3E2723', skin: '#E0AC69', accessory: 'glasses' };
/** Saç düzümünə görə: oğlan, yoxsa qız? (səs seçimi üçün) */
const isBoy = (look) => !['ponytail', 'long', 'buns'].includes((look && look.hair) || 'short');

let mates = [];
let homeRoom = null;
let canteen = null;
let homeSeats = [];
let canteenSeats = [];
let playerSeat = null;
let day = { lessons: [] };
let dayIdx = 0;
let dayPhase = 'morning'; // morning | break | lunch | done
const bellState = { active: false, next: 0 };
let lesson = null;
let lessonTok = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const curLesson = () => day.lessons[dayIdx];

function setupClass(data) {
  day = data.day || { lessons: [] };
  dayIdx = 0;
  dayPhase = 'morning';
  mates = [];
  lesson = null;
  lessonTok++;
  bellState.active = false;
  bellState.next = nowS() + 60;
  for (const id of ['lesson', 'bellGo', 'hwBtn']) $(id).style.display = 'none';
  homeRoom = school.floors[0].rooms.find((r) => r.def.id === 'sinif') || null;
  canteen = school.floors[0].rooms.find((r) => r.def.id === 'yemekxana') || null;
  $('bellBtn').style.display = homeRoom ? 'block' : 'none';
  $('clock').style.display = homeRoom && day.lessons.length ? 'block' : 'none';
  if (!homeRoom) return;
  const inRoom = (r) => (s) => r && s.x > r.bounds.minX && s.x < r.bounds.maxX && s.z > r.bounds.minZ && s.z < r.bounds.maxZ;
  const bx = homeRoom.board.position.x;
  homeSeats = school.floors[0].seats.filter(inRoom(homeRoom)).sort((a, c) => Math.abs(c.x - bx) - Math.abs(a.x - bx));
  canteenSeats = school.floors[0].seats.filter(inRoom(canteen));
  playerSeat = homeSeats[0] || null;
  homeRoom.boardMap = homeRoom.board.material.map;
  // Kişi müəllim (riyaziyyat, informatika...): qadın müəllimlə növbələşir
  homeRoom.teacherF = homeRoom.teacher;
  const tm = buildAvatar(maleTeacherLook);
  tm.position.copy(homeRoom.teacher.position);
  tm.rotation.y = homeRoom.teacher.rotation.y;
  tm.visible = false;
  school.floors[0].group.add(tm);
  homeRoom.teacherM = tm;
  const n = Math.min(low ? 5 : 7, homeSeats.length - 1);
  for (let k = 0; k < n; k++) {
    const look = mateLooks[k % mateLooks.length];
    const a = buildAvatar(look);
    a.position.set(-9 + Math.random() * 18, 0, 11 + Math.random() * 12);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(mateNames[k], { w: 360, h: 110, bg: 'rgba(255,255,255,0.85)', fg: '#37474F', font: 56 }), transparent: true }));
    tag.scale.set(0.62, 0.19, 1);
    tag.position.y = 2.05;
    a.add(tag);
    Object.assign(a.userData, { floor: 0, tag, boy: isBoy(look), name: mateNames[k], state: 'yard', seat: homeSeats[homeSeats.length - 1 - k], cseat: canteenSeats[k % Math.max(1, canteenSeats.length)], area: [-11, 11, 11, 24], target: a.position.clone(), wait: Math.random() * 3, path: [] });
    school.floors[0].group.add(a);
    mates.push(a);
  }
  updateClock();
}

function updateClock() {
  const l = curLesson();
  let s;
  if (dayPhase === 'done' || !l) s = `🏠 ${day.weekday || ''} · dərslər bitdi`;
  else if (lesson) s = `📖 ${l.start} ${dayIdx + 1}-ci dərs: ${l.emoji} ${l.title}`;
  else if (dayPhase === 'lunch') s = `🍽️ Böyük tənəffüs · sonra ${l.emoji} ${l.title}`;
  else if (dayPhase === 'break') s = `🧃 Tənəffüs · sonra ${l.emoji} ${l.title} (${l.start})`;
  else s = `🌤️ ${day.weekday || ''} · ${l.start} ${l.emoji} ${l.title}`;
  $('clock').textContent = s;
}

function showSchedule() {
  const box = $('mapList');
  box.innerHTML = '';
  $('mapBox').querySelector('h2').textContent = `📅 ${day.weekday || 'Bu gün'}: dərs cədvəli`;
  day.lessons.forEach((l, i) => {
    const d = document.createElement('div');
    d.className = 'sched' + (i === dayIdx && dayPhase !== 'done' ? ' now' : '') + (i < dayIdx || dayPhase === 'done' ? ' past' : '');
    d.textContent = `${i + 1}. ${l.start}–${l.end}  ${l.emoji} ${l.title}`;
    box.appendChild(d);
    if (i === (day.lunchAfter ?? 1)) {
      const b = document.createElement('div');
      b.className = 'sched lunch';
      b.textContent = '🍽️ Böyük tənəffüs: yeməkxana';
      box.appendChild(b);
    }
  });
  $('map').style.display = 'flex';
  $('map').dataset.sched = '1';
}

function bellSound() {
  try {
    const ac = bellSound.ac || (bellSound.ac = new (window.AudioContext || window.webkitAudioContext)());
    ac.resume();
    const t0 = ac.currentTime;
    for (let k = 0; k < 8; k++) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'triangle';
      o.frequency.value = k % 2 ? 660 : 880;
      const s = t0 + k * 0.3;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.3, s + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.28);
      o.connect(g).connect(ac.destination);
      o.start(s);
      o.stop(s + 0.3);
    }
  } catch (_) {}
}

const V = (x, z) => new THREE.Vector3(x, 0, z);
const FUT = () => school.courts.find((c) => c.def.id === 'futbol');
/** Bir yerdən digərinə: həyət ↔ dəhliz ↔ otaq. */
function pathTo(a, dest) {
  const p = a.position;
  const pts = [];
  const inside = p.z < LAYOUT.front - 0.3;
  const room = (homeRoom && a.userData.state === 'seated') || a.userData.where === 'class' ? homeRoom : a.userData.where === 'canteen' ? canteen : null;
  if (inside && room) pts.push(V(p.x, room.zc), V(room.side * (LAYOUT.halfW + 0.9), room.zc), V(0, room.zc));
  if (dest.room) {
    const r = dest.room;
    if (!inside) pts.push(V(-0.8 + Math.random() * 1.6, LAYOUT.front + 2), V(-0.5 + Math.random(), LAYOUT.front - 1.5));
    pts.push(V(-0.6 + Math.random() * 1.2, r.zc), V(r.side * (LAYOUT.halfW + 0.9), r.zc), V(dest.seat.x, r.zc), V(dest.seat.x, dest.seat.z));
  } else {
    if (inside) pts.push(V(0, LAYOUT.front - 1.5), V(0, LAYOUT.front + 2));
    pts.push(V(dest.x, dest.z));
  }
  return pts;
}
function sendMates(where) {
  const f = FUT();
  for (const a of mates) {
    const u = a.userData;
    mateStand(a);
    u.tag.visible = true;
    let dest;
    if (where === 'class') dest = { room: homeRoom, seat: u.seat };
    else if (where === 'canteen' && canteen && u.cseat) dest = { room: canteen, seat: u.cseat };
    else if (where === 'pe' && f) {
      const b = f.bounds;
      dest = { x: b.minX + 3 + Math.random() * (b.maxX - b.minX - 6), z: b.minZ + 3 + Math.random() * (b.maxZ - b.minZ - 6) };
    } else dest = { x: -9 + Math.random() * 18, z: 12 + Math.random() * 10 };
    u.path = pathTo(a, dest);
    u.where = where;
    u.state = 'go';
    if (where === 'pe' && f) {
      const b = f.bounds;
      u.area = [b.minX + 2, b.maxX - 2, b.minZ + 2, b.maxZ - 2];
    } else u.area = [-11, 11, 11, 24];
  }
}

function ringBell() {
  if (!homeRoom || bellState.active || lesson) return;
  const l = curLesson();
  if (!l) {
    bubble('🏠 Bu gün dərslər bitib. Evə get, dincəl, sonra yat: sabah yeni gün!');
    return;
  }
  bellState.active = true;
  dayPhase = 'call';
  bellSound();
  send({ type: 'say', ids: ['t_bell'] });
  closeTalk();
  if (l.pe) {
    bubble(`🔔 ${dayIdx + 1}-ci dərs: ⚽ İdman! Futbol meydançasına gəl!`);
    $('bellGo').textContent = '⚽ Meydançaya get';
    sendMates('pe');
  } else {
    bubble(`🔔 ${dayIdx + 1}-ci dərs: ${l.emoji} ${l.title}. ${homeRoom.def.title}nə gəl!`);
    $('bellGo').textContent = '🏫 Sinfə get';
    sendMates('class');
  }
  $('bellGo').dataset.to = '';
  $('bellGo').style.display = 'block';
  updateClock();
}

function mateSit(a) {
  const u = a.userData;
  u.sitting = true;
  for (const c of a.children) {
    if (c.isSprite) continue;
    if (c.userData.baseY === undefined) c.userData.baseY = c.position.y;
    c.position.y = c.userData.baseY - 0.25;
  }
}
function mateStand(a) {
  const u = a.userData;
  if (!u.sitting) return;
  u.sitting = false;
  for (const c of a.children) if (c.userData.baseY !== undefined) c.position.y = c.userData.baseY;
  u.legs.forEach((l) => (l.rotation.x = 0));
}
function seatMate(a, room, seat) {
  const u = a.userData;
  u.tag.visible = false;
  u.state = 'seated';
  u.path = [];
  a.position.set(seat.x, 0, seat.z);
  a.rotation.y = room === canteen ? (seat.z > room.zc ? Math.PI : 0) : (room.side * Math.PI) / 2;
  mateSit(a);
}

function updateClass(dt, t) {
  if (!homeRoom) return;
  if (!bellState.active && !lesson && dayPhase !== 'done' && t > bellState.next) ringBell();
  for (const a of mates) {
    const u = a.userData;
    if (u.state === 'yard') {
      if (wander(a, dt, t, u.where === 'pe' ? 2.2 : 1.3)) {
        u.wait -= dt;
        if (u.wait <= 0) {
          newTarget(u);
          u.wait = 1 + Math.random() * 3;
        }
      }
    } else if (u.state === 'go') {
      const target = u.path[0];
      if (!target) {
        if (u.where === 'class') seatMate(a, homeRoom, u.seat);
        else if (u.where === 'canteen' && u.cseat) seatMate(a, canteen, u.cseat);
        else {
          u.state = 'yard';
          u.target.copy(a.position);
        }
        continue;
      }
      u.target.copy(target);
      if (wander(a, dt, t, 2.6)) u.path.shift();
    } else if (u.state === 'seated') {
      animateAvatar(a, dt, 0, t);
      u.legs.forEach((l) => (l.rotation.x = -1.45));
      if (u.raise) {
        talkAvatar(a, t);
        u.arms[1].rotation.z = 2.9;
      } else if (u.where === 'canteen') {
        // Yemək yeyir: qaşıq ağıza
        u.arms[1].rotation.x = -1.2 - Math.max(0, Math.sin(t * 3 + a.id)) * 0.9;
        u.arms[0].rotation.x = -0.5;
      } else {
        stopTalk(a);
        resetWave(a);
        u.arms.forEach((ar) => (ar.rotation.x = -0.6));
      }
    }
  }
  if (bellState.active && !lesson && curLesson()) {
    const l = curLesson();
    if (l.pe ? currentRoom && currentRoom.def.id === 'futbol' : curFloor === 0 && currentRoom === homeRoom) startLesson();
  }
  if (lesson && !lesson.pe && (curFloor !== 0 || currentRoom !== homeRoom)) endLesson(true);
}

function setBoard(q) {
  const m = homeRoom.board.material;
  if (m.map !== homeRoom.boardMap) m.map.dispose();
  const l = curLesson();
  m.map = q ? boardTexture(`${l ? l.emoji + ' ' + l.title : ''}`, [q.emoji && q.emoji.length <= 24 ? q.emoji : '', q.prompt].filter(Boolean)) : homeRoom.boardMap;
  m.needsUpdate = true;
}

/** Müəllim danışır: kişi müəllimdə səs faylının sonu _m olur. */
function tId(id) {
  const l = curLesson();
  return l && l.male ? `${id}_m` : id;
}
async function teacherSay(ids, sec) {
  // Müəllim cümləsini sona qədər deyir, sonra dərs davam edir
  homeRoom.talkUntil = nowS() + 30;
  await Promise.all([wait(sec * 1000), ids.length ? sayWait(ids) : null]);
  homeRoom.talkUntil = 0;
}

function syncMusic() {
  // Dərsdə, pauzada və personaj yaradanda fon musiqisi səslənmir
  music.block(paused || !!lesson || mode !== 'school');
}
window.addEventListener('pointerdown', () => music.unlock(), { capture: true });

function startLesson() {
  const l = curLesson();
  if (!l) return;
  const tok = ++lessonTok;
  lesson = { tok, i: 0, waiting: null, pe: !!l.pe };
  bellState.active = false;
  syncMusic();
  closeTalk();
  $('bellGo').style.display = 'none';
  path = [];
  updateClock();
  if (l.pe) {
    runPe(tok);
    return;
  }
  $('panel').style.display = 'none';
  $('acts').style.display = 'none';
  // Fənnin müəllimi: kişi və ya qadın
  homeRoom.teacherF.visible = !l.male;
  homeRoom.teacherM.visible = !!l.male;
  homeRoom.teacher = l.male ? homeRoom.teacherM : homeRoom.teacherF;
  for (const a of mates) if (a.userData.state !== 'seated' || a.userData.where !== 'class') {
    a.userData.where = 'class';
    seatMate(a, homeRoom, a.userData.seat);
  }
  if (playerSeat) {
    if (sitting) standUp();
    sitting = { seat: playerSeat, back: avatar.position.clone() };
    avatar.position.set(playerSeat.x, 0, playerSeat.z);
    avatar.rotation.y = (homeRoom.side * Math.PI) / 2;
    cam.yaw = avatar.rotation.y + Math.PI;
  }
  runLesson(tok);
}

async function runPe(tok) {
  bubble('⚽ İdman dərsi! Müəllimi dinlə və hərəkət et!');
  send({ type: 'say', ids: ['t_pe_m'] });
  for (const a of mates) a.userData.state = 'yard';
  await wait(3500);
  if (!lesson || lesson.tok !== tok) return;
  // Hərəkət məşqləri (Flutter ekranı); qayıdanda dərs bitir
  send({ type: 'lesson', room: 'idman', index: 0, position: savePos() });
  await wait(1500);
  if (lesson && lesson.tok === tok) endLesson(false);
}

async function runLesson(tok) {
  const alive = () => lesson && lesson.tok === tok;
  const l = curLesson();
  await teacherSay([tId('t_hello')], 3.5);
  const qs = l.questions || [];
  for (let i = 0; i < qs.length && alive(); i++) {
    const q = qs[i];
    lesson.i = i;
    setBoard(q);
    $('lessonN').textContent = `${i + 1} / ${qs.length}`;
    if (i % 3 === 2 && mates.length) {
      // Sinif yoldaşı əl qaldırıb cavab verir
      await teacherSay(q.audio, 3);
      if (!alive()) return;
      await teacherSay([tId('t_who')], 1.5);
      if (!alive()) return;
      const m = mates[Math.floor(Math.random() * mates.length)];
      m.userData.raise = true;
      await Promise.all([wait(1300), sayWait([m.userData.boy ? 'kidb_me' : 'kid_me'])]);
      if (!alive()) return;
      const spr = chatSprite(m.userData);
      setChatText(spr, `💬 ${q.answer}`, '#E8F5E9', 2.2);
      spr.position.set(m.position.x, 2.5, m.position.z);
      spr.visible = true;
      await wait(2000);
      m.userData.raise = false;
      spr.visible = false;
      if (!alive()) return;
      await teacherSay([tId('t_good')], 1.8);
    } else {
      const ok = await playerTurn(q, tok);
      if (!alive()) return;
      await teacherSay([tId(ok ? 't_good' : 't_try')], 1.8);
    }
  }
  if (!alive()) return;
  setBoard(null);
  const last = dayIdx === day.lessons.length - 1;
  await teacherSay([tId('t_end'), ...(last ? [tId('t_homework')] : [])], last ? 6 : 3);
  if (alive()) endLesson(false);
}

function optionButton(q, k) {
  const b = document.createElement('button');
  b.className = 'topt';
  const c = q.colors && q.colors[k];
  if (c) {
    b.style.background = c;
    b.textContent = ' ';
    b.style.minHeight = '48px';
  } else b.textContent = q.options[k];
  return b;
}

function playerTurn(q, tok) {
  return new Promise((resolve) => {
    let tries = 0;
    const box = $('lessonO');
    $('lessonQ').textContent = '👩‍🏫 ' + q.prompt;
    $('lessonV').textContent = q.emoji && q.emoji.length <= 40 ? q.emoji : '';
    const canSay = q.targets && q.targets.length;
    $('lessonS').textContent = '👂 Müəllimi dinlə...';
    box.innerHTML = '';
    const done = (ok) => {
      if (!lesson || lesson.tok !== tok || !lesson.waiting) return;
      lesson.waiting = null;
      send({ type: 'classAnswer', correct: ok });
      if (ok) bubble('⭐ Afərin! Düz cavab!');
      setTimeout(() => ($('lesson').style.display = 'none'), ok ? 700 : 1400);
      resolve(ok);
    };
    q.options.forEach((o, k) => {
      const b = optionButton(q, k);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (k === q.correct) {
          b.classList.add('ok');
          done(true);
        } else {
          b.classList.add('bad');
          b.disabled = true;
          send({ type: 'say', ids: [tId('t_try')] });
        }
      });
      box.appendChild(b);
    });
    $('lesson').style.display = 'block';
    const l = curLesson();
    const ask = (ids) => {
      const id = `${tok}-${lesson.i}-${tries}`;
      lesson.askId = id;
      homeRoom.talkUntil = nowS() + 3;
      send({ type: 'ask', id, ids, targets: q.targets, male: !!(l && l.male) });
    };
    lesson.waiting = {
      listening: () => ($('lessonS').textContent = '🎤 Danış, səni dinləyirəm...'),
      result: (r) => {
        if (r.id && r.id !== lesson.askId) return;
        if (r.ok) {
          $('lessonS').textContent = `✅ "${r.heard}" — düzdür!`;
          [...box.children][q.correct].classList.add('ok');
          done(true);
        } else if (!r.available) {
          $('lessonS').textContent = 'Düzgün cavabı seç 👇';
        } else {
          tries++;
          $('lessonS').textContent = r.heard ? `Eşitdim: "${r.heard}". Bir də de!` : 'Eşitmədim. Bir də de!';
          if (tries < 2) ask([tId('t_try')]);
          else $('lessonS').textContent = (r.heard ? `Eşitdim: "${r.heard}". ` : '') + 'Düzgün cavabı seç 👇';
        }
      },
    };
    if (canSay) ask(q.audio);
    else {
      send({ type: 'say', ids: q.audio });
      homeRoom.talkUntil = nowS() + 3;
      $('lessonS').textContent = 'Düzgün cavabı seç 👇';
    }
  });
}

function endLesson(aborted) {
  if (!lesson) return;
  const wasPe = lesson.pe;
  lesson = null;
  lessonTok++;
  syncMusic();
  $('lesson').style.display = 'none';
  $('bellGo').style.display = 'none';
  $('acts').style.display = 'flex';
  setBoard(null);
  homeRoom.talkUntil = 0;
  if (sitting && !aborted) standUp();
  if (aborted) {
    // Uşaq dərsdən çıxdı: zəng bir az sonra yenə vurulur
    dayPhase = 'break';
    bellState.next = nowS() + 45;
    sendMates('yard');
    updateClock();
    return;
  }
  dayIdx++;
  for (const a of mates) {
    a.userData.raise = false;
    if (a.userData.chat) a.userData.chat.visible = false;
    stopTalk(a);
    resetWave(a);
  }
  if (dayIdx >= day.lessons.length) {
    dayPhase = 'done';
    sendMates('yard');
    send({ type: 'say', ids: ['t_dayend'] });
    bubble('🏠 Dərslər bitdi! Evə gedək: yemək ye, ev tapşırığını et, sonra yat.');
    $('hwBtn').style.display = 'block';
    $('bellGo').textContent = '🏠 Evə get';
    $('bellGo').dataset.to = '_ev';
    $('bellGo').style.display = 'block';
    setSky('evening');
  } else if (dayIdx === (day.lunchAfter ?? 1) + 1) {
    dayPhase = 'lunch';
    bellState.next = nowS() + 150;
    sendMates('canteen');
    send({ type: 'say', ids: ['t_lunch'] });
    bubble('🍽️ Böyük tənəffüs! Yeməkxanaya gedək.');
    $('bellGo').textContent = '🍽️ Yeməkxanaya get';
    $('bellGo').style.display = 'block';
    $('bellGo').dataset.to = 'yemekxana';
  } else {
    dayPhase = 'break';
    bellState.next = nowS() + 90;
    sendMates('yard');
    send({ type: 'say', ids: ['t_break'] });
    bubble(wasPe ? '⚽ Əla idman etdin! Tənəffüs!' : '🧃 Tənəffüs! Dincəl, oyna.');
  }
  updateClock();
}

// ---------- Yemək, çay ----------
let eating = null;
function eatAction(kind) {
  if (eating) return;
  if (!sitting) {
    const s = nearbySeat();
    if (s) sitDown();
  }
  const colors = { soup: '#FFB74D', tea: '#8D6E63', apple: '#E53935' };
  const geo = kind === 'tea' ? new THREE.CylinderGeometry(0.07, 0.06, 0.14, 12) : new THREE.SphereGeometry(kind === 'apple' ? 0.09 : 0.06, 12, 10);
  const item = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colors[kind] || '#FFB74D' }));
  item.position.set(0, -0.62, 0.08);
  avatar.userData.arms[1].add(item);
  eating = { item, until: nowS() + 4 };
  send({ type: 'eat', kind });
  bubble(kind === 'tea' ? '🍵 Çay içirsən... Nuş olsun!' : kind === 'apple' ? '🍎 Alma yeyirsən... Nuş olsun!' : '🍲 Nahar edirsən... Nuş olsun!');
}
function eatPose(t) {
  if (!eating) return;
  const arm = avatar.userData.arms[1];
  if (t > eating.until) {
    arm.remove(eating.item);
    eating.item.geometry.dispose();
    eating = null;
    arm.rotation.x = 0;
    return;
  }
  arm.rotation.x = -1.5 - Math.max(0, Math.sin(t * 3.2)) * 0.9;
}

$('bellBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  if (lesson) return;
  if (bellState.active) goToRoom(curLesson() && curLesson().pe ? 'futbol' : 'sinif');
  else ringBell();
});
$('bellGo').addEventListener('click', (e) => {
  e.stopPropagation();
  const to = $('bellGo').dataset.to;
  $('bellGo').dataset.to = '';
  if (to) {
    goToRoom(to);
    $('bellGo').style.display = 'none';
  } else goToRoom(curLesson() && curLesson().pe ? 'futbol' : 'sinif');
});
$('lessonX').addEventListener('click', (e) => {
  e.stopPropagation();
  endLesson(true);
});
$('hwBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  send({ type: 'homework' });
});
$('clock').addEventListener('click', (e) => {
  e.stopPropagation();
  showSchedule();
});

// ================= Ev: yemək, çay, dərs, yatmaq =================
function walkThen(pt, fn) {
  path = [pt.clone()];
  arrive = fn;
}
function enterHome() {
  if (dayPhase === 'done' && !homeGreeted) {
    homeGreeted = true;
    send({ type: 'home' });
    bubble('🏠 Evə xoş gəldin! Əllərini yu, yemək hazırdır.');
    if ($('bellGo').dataset.to === '_ev') $('bellGo').style.display = 'none';
  } else bubble('🏠 Evim: yemək ye, çay iç, dərslərini et, yat.');
}
function houseAction(i) {
  const h = school.house;
  if (!h || sleeping) return;
  if (lying) getUp();
  if (sitting) standUp();
  const act = typeof i === 'string' ? i : (h.def.lessons[i] || {}).act;
  if (['soup', 'tea', 'apple'].includes(act)) {
    walkThen(h.spots.kitchen, () => eatAction(act));
  } else if (act === 'desk') {
    walkThen(h.spots.desk, () => {
      if (!sitting) sitDown();
      avatar.rotation.y = Math.PI / 2;
      bubble('📒 Ev tapşırığı vaxtı!');
      send({ type: 'homework' });
    });
  } else if (act === 'sofa') {
    walkThen(h.spots.sofa, () => {
      if (!sitting) sitDown();
      avatar.rotation.y = Math.PI;
      bubble('🛋️ Divanda dincəlirsən. 📺 Cizgi filmi gedir!');
    });
  } else if (act === 'bed') {
    walkThen(h.spots.bed, goSleep);
  }
}
function lieDown() {
  const b = school.house.bed;
  if (held) drop(false);
  if (sitting) standUp();
  path = [];
  lying = { back: avatar.position.clone(), ry: avatar.rotation.y };
  avatar.position.set(b.x, 0.88, b.z - 0.7);
  avatar.rotation.set(Math.PI / 2, Math.PI, 0);
  b.blanket.visible = true;
  b.fold.visible = false;
  send({ type: 'action', action: 'lie' });
}
function getUp() {
  if (!lying) return;
  const b = school.house.bed;
  avatar.position.copy(lying.back);
  avatar.rotation.set(0, lying.ry, 0);
  lying = null;
  b.blanket.visible = false;
  b.fold.visible = true;
  const u = avatar.userData;
  u.legs.forEach((l) => (l.rotation.x = 0));
  u.arms.forEach((a) => (a.rotation.x = 0));
}
function liePose(a) {
  const u = a.userData;
  u.legs.forEach((l) => (l.rotation.x = 0));
  u.arms.forEach((ar) => (ar.rotation.x = 0.15));
}
async function goSleep() {
  if (sleeping || lesson) return;
  lieDown();
  if (dayPhase !== 'done') {
    bubble('😴 Bir az uzandın. Dərslər bitəndən sonra yatsan, yeni gün başlayar.');
    return;
  }
  sleeping = true;
  closeTalk();
  nextDay = null;
  bubble('😴 Şirin yuxular!');
  send({ type: 'sleep' });
  await wait(1600);
  $('night').classList.add('on');
  await wait(3200);
  applyDay(nextDay || day);
  setSky('day');
  $('night').classList.remove('on');
  await wait(700);
  sleeping = false;
  send({ type: 'say', ids: ['h_morning'] });
  bubble(`☀️ Sabahın xeyir! Bu gün ${day.weekday || 'yeni gün'}. Səhər yeməyini ye, məktəbə get!`);
  await wait(1400);
  getUp();
}
function applyDay(d) {
  day = d || { lessons: [] };
  dayIdx = 0;
  dayPhase = 'morning';
  homeGreeted = false;
  bellState.active = false;
  bellState.next = nowS() + 90;
  $('hwBtn').style.display = 'none';
  $('bellGo').textContent = '🏫 Məktəbə get';
  $('bellGo').dataset.to = 'sinif';
  $('bellGo').style.display = homeRoom ? 'block' : 'none';
  for (const a of mates) {
    const u = a.userData;
    mateStand(a);
    a.position.set(-9 + Math.random() * 18, 0, 11 + Math.random() * 12);
    u.state = 'yard';
    u.where = 'yard';
    u.path = [];
    u.area = [-11, 11, 11, 24];
    u.target.copy(a.position);
  }
  updateClock();
}
function setSky(kind) {
  if (!scene || !sun) return;
  if (kind === 'evening') {
    scene.background = new THREE.Color('#F3A86B');
    if (scene.fog) scene.fog.color.set('#F6C08F');
    sun.color.set('#FFB074');
    sun.intensity = 1.4;
    if (hemi) hemi.intensity = 0.9;
  } else {
    scene.background = skyTexture();
    if (scene.fog) scene.fog.color.set('#CFE9FA');
    sun.color.set('#FFF4E0');
    sun.intensity = 2.2;
    if (hemi) hemi.intensity = 1.25;
  }
}
function routeHome() {
  const h = school.house;
  const p = avatar.position;
  if (inHouse(p.x, p.z)) {
    path = [h.center.clone()];
    return;
  }
  if (p.z > 60.3) {
    path = [V(0, 68.6), h.center.clone()];
    return;
  }
  routeTo(V(0, 58.5), null);
  path.push(V(0, 61.5), V(0, 68.6), h.center.clone());
}

// ---------- Hərəkətlər: qaç, otur, götür, at ----------
const _v = new THREE.Vector3();
function worldPos(o) {
  return o.getWorldPosition(_v).clone();
}
function nearbyPickable() {
  const p = avatar.position;
  let best = null;
  let bd = 1.6;
  const list = [...school.pickables, ...school.floors[curFloor].pickables];
  for (const o of list) {
    if (o === held || !o.parent || !o.parent.visible) continue;
    const w = worldPos(o);
    if (Math.abs(w.y - p.y) > 2) continue;
    const d = Math.hypot(w.x - p.x, w.z - p.z);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}
function nearbySeat() {
  const p = avatar.position;
  const list = curFloor === 0 && p.z > LAYOUT.front ? school.seats : school.floors[curFloor].seats;
  let best = null;
  let bd = 1.8;
  for (const s of list) {
    const d = Math.hypot(s.x - p.x, s.z - p.z);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}
function sitDown() {
  if (lying) {
    if (!sleeping) getUp();
    return;
  }
  if (sitting) return standUp();
  path = [];
  const seat = nearbySeat();
  sitting = { seat, back: avatar.position.clone() };
  if (seat) {
    avatar.position.set(seat.x, curFloor * school.FH, seat.z);
  }
  send({ type: 'action', action: 'sit' });
}
function standUp() {
  if (!sitting) return;
  if (sitting.seat) avatar.position.copy(sitting.back);
  sitting = null;
  const u = avatar.userData;
  u.legs.forEach((l) => (l.rotation.x = 0));
  u.arms.forEach((a) => (a.rotation.x = 0));
  for (const c of avatar.children) if (c.userData.baseY !== undefined) c.position.y = c.userData.baseY;
}
function sitPose(a) {
  const u = a.userData;
  // Bütün bədəni aşağı sal, ayaqları irəli uzat
  const drop = sitting.seat ? 0.25 : 0.6;
  for (const c of a.children) {
    if (c.userData.baseY === undefined) c.userData.baseY = c.position.y;
    c.position.y = c.userData.baseY - drop;
  }
  u.legs.forEach((l) => (l.rotation.x = -1.45));
  u.arms.forEach((ar) => (ar.rotation.x = -0.4));
}
function holdPose(a) {
  // Sağ əl irəli, əşya ovucda
  a.userData.arms[1].rotation.x = -1.2;
}
function grab() {
  if (held) return drop(false);
  const o = nearbyPickable();
  if (!o) {
    bubble('✋ Yaxında götürüləcək əşya yoxdur');
    return;
  }
  if (sitting) standUp();
  flying.delete(o);
  const hand = avatar.userData.arms[1];
  hand.attach(o);
  o.position.set(0, -0.62, 0.18);
  held = o;
  bubble(`✋ ${o.userData.pick.name} səndədir! "At" düyməsi ilə at.`);
  send({ type: 'action', action: 'grab' });
}
function drop(throwIt) {
  const o = held;
  if (!o) return;
  held = null;
  avatar.userData.arms[1].rotation.x = 0;
  const floorGroup = avatar.position.z < LAYOUT.front ? school.floors[curFloor].group : school.group;
  floorGroup.attach(o);
  const dir = new THREE.Vector3(Math.sin(avatar.rotation.y), 0, Math.cos(avatar.rotation.y));
  o.userData.vel = throwIt ? dir.multiplyScalar(7).setY(5.5) : dir.multiplyScalar(0.8).setY(0);
  flying.add(o);
  send({ type: 'action', action: throwIt ? 'throw' : 'drop' });
}
function updateBalls(dt, mv) {
  const p = avatar.position;
  // Qaçarkən topa dəyəndə vurur
  if (!held && mv.mag > 0.3) {
    for (const o of [...school.pickables, ...school.floors[curFloor].pickables]) {
      if (!o.userData.pick.kick || !o.parent.visible) continue;
      const w = worldPos(o);
      if (Math.abs(w.y - p.y) < 1 && Math.hypot(w.x - p.x, w.z - p.z) < 0.55) {
        o.userData.vel = new THREE.Vector3(mv.x, 0, mv.z).multiplyScalar(running ? 9 : 5.5).setY(running ? 2.5 : 1);
        flying.add(o);
      }
    }
  }
  for (const o of flying) {
    const v = o.userData.vel;
    const r = o.userData.pick.r;
    v.y -= 9.8 * dt;
    const nx = o.position.x + v.x * dt;
    const nz = o.position.z + v.z * dt;
    if (!ballBlocked(nx, o.position.z, r)) o.position.x = nx;
    else v.x *= -0.5;
    if (!ballBlocked(o.position.x, nz, r)) o.position.z = nz;
    else v.z *= -0.5;
    o.position.y += v.y * dt;
    if (o.position.y < r) {
      o.position.y = r;
      v.y = Math.abs(v.y) > 1.2 ? -v.y * 0.55 : 0;
      v.x *= 0.82;
      v.z *= 0.82;
    }
    o.rotation.x += v.z * dt * 3;
    o.rotation.z -= v.x * dt * 3;
    checkScore(o, v);
    if (Math.hypot(v.x, v.y, v.z) < 0.15 && o.position.y <= r + 0.01) flying.delete(o);
  }
}
function ballBlocked(x, z, r) {
  const list = [...school.colliders, ...school.floors[curFloor].colliders];
  for (const c of list) {
    if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true;
  }
  return false;
}
let lastScore = 0;
function checkScore(o, v) {
  if (o.parent !== school.group) return;
  const now = performance.now();
  if (now - lastScore < 2000) return;
  const q = o.position;
  for (const g of school.goals) {
    if (Math.abs(q.x - g.x) < 2.4 && q.y < 2.2 && Math.sign(q.z - g.z) === g.dir && Math.abs(q.z - g.z) < 0.8 && Math.sign(v.z) === g.dir) {
      lastScore = now;
      bubble('⚽ QOL! Əla vurdun!');
      send({ type: 'score', sport: 'futbol' });
      return;
    }
  }
  for (const h of school.hoops) {
    if (v.y < 0 && Math.abs(q.y - h.y) < 0.35 && Math.hypot(q.x - h.x, q.z - h.z) < 0.45) {
      lastScore = now;
      bubble('🏀 Səbətə düşdü! Afərin!');
      send({ type: 'score', sport: 'basketbol' });
      return;
    }
  }
}
// Düymələr: vəziyyətə görə yazısı dəyişir
let actState = '';
function updateActions() {
  const near = !held && nearbyPickable();
  const st = `${running}|${!!sitting}|${!!held}|${!!near}`;
  if (st === actState) return;
  actState = st;
  $('actRun').classList.toggle('on', running);
  $('actSit').classList.toggle('on', !!sitting);
  $('actSit').innerHTML = sitting ? '🧍<small>Qalx</small>' : '🪑<small>Otur</small>';
  $('actGrab').innerHTML = held ? '⬇️<small>Qoy</small>' : '✋<small>Götür</small>';
  $('actGrab').classList.toggle('hint', !!near);
  $('actThrow').style.display = held ? 'flex' : 'none';
}
const onAct = (id, fn) =>
  $(id).addEventListener('click', (e) => {
    e.stopPropagation();
    if (mode === 'school' && avatar) fn();
  });
onAct('actRun', () => {
  running = !running;
  bubble(running ? '🏃 Qaçırıq!' : '🚶 Yavaş gedirik');
});
onAct('actSit', sitDown);
onAct('actGrab', grab);
onAct('actThrow', () => drop(true));
onAct('actWave', () => {
  waveUntil = performance.now() / 1000 + 1.6;
  send({ type: 'action', action: 'wave' });
});

// Uzaqdakı müəllim və şagirdləri çəkmə (zəif cihazlar üçün)
let cullTick = 0;
function cullFar() {
  if (++cullTick % 10) return;
  const p = avatar.position;
  const lim = low ? 14 : 22;
  for (const r of school.floors[curFloor].rooms) {
    r.teacher.visible = Math.hypot(r.teacher.position.x - p.x, r.teacher.position.z - p.z) < lim;
  }
  for (const n of school.npcs) n.visible = curFloor === 0 && Math.hypot(n.position.x - p.x, n.position.z - p.z) < (low ? 30 : 60);
  for (const n of school.walkers || []) n.visible = n.userData.floor === curFloor && Math.hypot(n.position.x - p.x, n.position.z - p.z) < lim;
}

// ---------- Avtomatik yol: hər hansı otağa və ya həyətə ----------
function routeTo(target, targetRoom) {
  const pts = [];
  const p = avatar.position;
  const here0 = roomAt(p.x, p.z);
  const here = here0 && here0.kind !== 'house' ? here0 : null;
  const outside = p.z > LAYOUT.front - 0.2;
  // Evdən və ya küçədən: qapıdan çıx, zebradan keç, darvazadan gir
  if (curFloor === 0 && inHouse(p.x, p.z)) pts.push(V(0, 72), V(0, 68.6));
  if (curFloor === 0 && (p.z > 60.3 || pts.length)) pts.push(V(0, 61.5), V(0, 58.5));
  if (here && here !== targetRoom) pts.push(here.door.clone().setX(here.door.x * 0.6), here.corridor.clone());
  if (outside && targetRoom) pts.push(new THREE.Vector3(0, 0, Math.min(58, Math.max(p.z, LAYOUT.front + 2))), new THREE.Vector3(0, 0, LAYOUT.front - 1.2));
  if (!outside && !targetRoom && !here) pts.push(new THREE.Vector3(0, 0, p.z));
  if (targetRoom && here !== targetRoom) pts.push(targetRoom.corridor.clone(), targetRoom.door.clone().setX(targetRoom.door.x * 1.25));
  if (!targetRoom && !outside) pts.push(new THREE.Vector3(0, 0, LAYOUT.front - 1), new THREE.Vector3(0, 0, LAYOUT.front + 3));
  pts.push(target.clone());
  path = pts;
}

function goToRoom(id) {
  const r = findTarget(id);
  if (!r) return;
  hideMap();
  const go = () => {
    if (r.kind === 'house') {
      routeHome();
      return;
    }
    if (r.kind === 'court') {
      routeTo(r.center.clone(), null);
      return;
    }
    // Lövhənin qarşısına
    const t = r.center.clone();
    t.x = r.door.x + r.side * 4.0;
    routeTo(t, r);
  };
  changeFloor(r.floor || 0, go);
}

// ---------- Panel: otaqdakı dərslər ----------
function showPanel(room) {
  const panel = $('panel');
  document.body.classList.toggle('inroom', !!room);
  if (!room) {
    panel.style.display = 'none';
    return;
  }
  if (room.kind === 'stairs') {
    panel.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'phead';
    head.textContent = '🪜 Pilləkən: hansı mərtəbə?';
    head.style.background = '#455A64';
    panel.appendChild(head);
    const row = document.createElement('div');
    row.className = 'prow';
    school.floors.forEach((f, i) => {
      const need = floorLocked(i);
      const b = document.createElement('button');
      b.className = 'lesson' + (need ? ' locked' : '');
      const here = i === curFloor ? ' (buradasan)' : '';
      b.innerHTML = `<span class="le">${need ? '🔒' : f.emoji || '🏫'}</span><span class="lt">${i + 1}. ${f.title}${here}</span>` + (need ? `<span class="lt">${need} ⭐ lazımdır</span>` : '');
      b.style.borderColor = need ? '#B0BEC5' : '#26A69A';
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        changeFloor(i);
      });
      row.appendChild(b);
    });
    panel.appendChild(row);
    panel.style.display = 'block';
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
      if (room.def.id === 'sinif') {
        if (!bellState.active) ringBell();
        return;
      }
      if (room.def.id === 'yemekxana') {
        eatAction(['soup', 'tea', 'apple'][i] || 'soup');
        return;
      }
      if (room.kind === 'house') {
        houseAction(i);
        return;
      }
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
  if (school.house) {
    const home = document.createElement('button');
    home.className = 'mapItem';
    home.textContent = '🏠 Evim';
    home.style.background = '#8D6E63';
    home.onclick = () => goToRoom('_ev');
    list.appendChild(home);
  }
  const headEl = (text) => {
    const h = document.createElement('div');
    h.className = 'mapHead';
    h.textContent = text;
    list.appendChild(h);
  };
  const item = (r, locked) => {
    const b = document.createElement('button');
    b.className = 'mapItem';
    b.textContent = `${locked ? '🔒' : r.def.emoji} ${r.def.title}`;
    b.style.background = locked ? '#B0BEC5' : r.def.color;
    b.onclick = () => goToRoom(r.def.id);
    list.appendChild(b);
  };
  if (school.courts.length) {
    headEl('🏟️ Həyətdə idman meydançaları');
    for (const c of school.courts) item(c, false);
  }
  school.floors.forEach((f, i) => {
    const need = floorLocked(i);
    headEl(`${f.emoji || '🏫'} ${i + 1}-ci mərtəbə: ${f.title || 'Dərslər'}${need ? ` (🔒 ${need} ⭐)` : ''}`);
    for (const r of f.rooms) item(r, !!need);
  });
}
const hideMap = () => ($('map').style.display = 'none');
$('mapBtn').addEventListener('click', () => {
  $('mapBox').querySelector('h2').textContent = '🗺️ Hara gedək?';
  if ($('map').style.display !== 'flex') buildMap();
  $('map').style.display = $('map').style.display === 'flex' ? 'none' : 'flex';
});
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
    cam.wantDist = THREE.MathUtils.clamp(pinchDist * (pinchStart / Math.max(20, d)), 1.4, 16);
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
  cam.wantDist = THREE.MathUtils.clamp(cam.wantDist + e.deltaY * 0.01, 1.4, 16);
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
    const r = findTarget(id);
    if (!r || r.floor !== curFloor) continue;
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
  if (raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -curFloor * school.FH), p)) {
    const targetRoom = roomAt(p.x, p.z);
    if (targetRoom && targetRoom !== currentRoom && !targetRoom.kind) routeTo(p, targetRoom);
    else path = [p];
  }
}

$('menu').addEventListener('click', () => send({ type: 'menu', position: savePos() }));
// Yaxınlaşdır / uzaqlaşdır düymələri (iki barmaqla da olur)
const zoomBy = (k) => {
  cam.wantDist = THREE.MathUtils.clamp(cam.wantDist * k, 1.4, 16);
  cam.lastManual = performance.now() / 1000;
};
$('zoomIn').addEventListener('click', (e) => {
  e.stopPropagation();
  zoomBy(0.75);
});
$('zoomOut').addEventListener('click', (e) => {
  e.stopPropagation();
  zoomBy(1.33);
});

function savePos() {
  return avatar ? { x: avatar.position.x, z: avatar.position.z, ry: avatar.rotation.y, f: curFloor } : null;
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
  setMusic: (v) => music.setEnabled(v),
  sayDone,
  setDay: (d) => {
    nextDay = d;
  },
  pause: (p) => {
    paused = !!p;
    syncMusic();
    if (!p) last = performance.now();
  },
  bubble,
  goToRoom,
  setQuality,
  lessonListening: () => lesson && lesson.waiting && lesson.waiting.listening(),
  lessonResult: (r) => lesson && lesson.waiting && lesson.waiting.result(r || {}),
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
    floor: () => curFloor,
    changeFloor,
    input,
    tap,
    cam,
    calls: () => renderer.info.render.calls,
    y: () => avatar.position.y,
    teleport: (x, z) => avatar.position.set(x, curFloor * school.FH, z),
 lesson: () => lesson && { i: lesson.i, waiting: !!lesson.waiting },
    mates: () => mates.map((m) => ({ s: m.userData.state, x: m.position.x, z: m.position.z })),
    ringBell,
    endLesson,
    goToRoom,
    houseAction,
    home: () => ({ lying: !!lying, sleeping, sitting: !!sitting, phase: dayPhase, idx: dayIdx, weekday: day.weekday, room: currentRoom && currentRoom.def.id, path: path.length }),
    finishDay: () => {
      dayIdx = day.lessons.length - 1;
      lesson = { pe: true };
      endLesson(false);
    },
    talk: () => talk && { q: talk.q.q, npc: allNpcs.indexOf(talk.npc) },
    npcs: () => allNpcs.map((n) => ({ x: n.position.x, z: n.position.z, f: n.userData.floor, v: n.visible, chat: !!n.userData.chatting })),
  },
};
send({ type: 'ready' });
