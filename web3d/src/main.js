import * as THREE from 'three';
import { animateAvatar, bagDown, bagUp, buildAvatar, eatArm, relaxAvatar, resetWave, setMouth, shakeAvatar, stopTalk, talkAvatar, waveAvatar } from './avatar.js';
import { sfx } from './sfx.js';
import { boardTexture, labelTexture, skyTexture } from './textures.js';
import { buildSchool, deskKit, LAYOUT } from './world.js';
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
function sayWait(ids, male) {
  const sid = ++sayId;
  send({ type: 'say', ids, sid, male: !!male });
  if (!window.FlutterBridge) return Promise.resolve();
  return new Promise((res) => {
    sayWaits.set(sid, res);
    gameDelay(() => sayDone(sid), 65000);
  });
}
/** Sinif yoldaşı cavabı səsli deyir (qız/oğlan səsi). */
function mateSay(text, boy, option = null) {
  const sid = ++sayId;
  send({ type: 'mateAnswer', text: String(text), boy: !!boy, sid, option });
  if (!window.FlutterBridge) return Promise.resolve();
  return new Promise((res) => {
    sayWaits.set(sid, res);
    gameDelay(() => sayDone(sid), 45000);
  });
}
function sayDone(sid) {
  const r = sayWaits.get(sid);
  if (!r) return;
  sayWaits.delete(sid);
  if (paused) gameDelay(r, 0);
  else r();
}
const $ = (id) => document.getElementById(id);

// ================= Renderer =================
const canvas = $('c');
// ---------- Qrafika keyfiyyəti ----------
// 'auto' | 'low' | 'high'. Flutter ?q=low ilə və ya setQuality ilə dəyişir.
const params = new URLSearchParams(location.search);
let qualityPref = params.get('q') || 'auto';
// Limit the physical render buffer on high-DPI tablets. DOM text stays native.
const touchTablet = (navigator.maxTouchPoints || 0) > 0 || /Android|iPad/i.test(navigator.userAgent || '');
const weakDevice = (navigator.hardwareConcurrency || 8) <= 4 ||
  (navigator.deviceMemory || 8) <= 3 || touchTablet ||
  Math.min(screen.width, screen.height) * (window.devicePixelRatio || 1) < 700;
let low = qualityPref === 'low' || (qualityPref === 'auto' && weakDevice);
let renderScale = 1;
function screenRatio() {
  const area = Math.max(1,window.innerWidth*window.innerHeight);
  const limit = low ? 720000 : qualityPref === 'auto' ? 1480000 : 2500000;
  return Math.min(window.devicePixelRatio || 1,low ? 0.92 : 1.25,Math.sqrt(limit/area))*renderScale;
}
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 250);
let roomLight = null;

function applyQuality() {
  renderScale = 1;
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
  if ((q || 'auto') === qualityPref) return;
  qualityPref = q || 'auto';
  low = qualityPref === 'low' || (qualityPref === 'auto' && weakDevice);
  fps.frames = 0;
  fps.time = 0;
  fps.smooth = 0;
  applyQuality();
}

// Use real frame intervals, not the movement time step. Use hysteresis to
// avoid repeatedly reallocating the render buffer on slow GPUs.
const fps = { frames:0, time:0, smooth:0 };
function watchFps(dt) {
  if (qualityPref !== 'auto' || mode !== 'school' || fading || dt > 0.8) return;
  fps.frames++;
  fps.time += dt;
  if (fps.time < 2.5) return;
  const rate = fps.frames / fps.time;
  fps.frames = fps.time = 0;
  if (!low && rate < 31) {
    low = true;
    applyQuality();
    return;
  }
  if (!low) return;
  fps.smooth = rate >= 28 ? fps.smooth + 1 : 0;
  const next = rate < 22 ? Math.max(0.68,renderScale-0.16) : fps.smooth >= 5 ? Math.min(1,renderScale+0.08) : renderScale;
  if (Math.abs(next-renderScale)>0.01) {
    renderScale = next;
    fps.smooth = 0;
    renderer.setPixelRatio(screenRatio());
  }
}
let scene = new THREE.Scene();
let sun = null;
let hemi = null;

function resize() {
  if (camera.view?.enabled) { roomScale = 1; fitKey = ''; }
  renderer.setPixelRatio(screenRatio());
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
// One school clock for movement, the bell, lesson steps and speech deadlines.
let pauseAt = 0, pausedMs = 0;
const schoolTime = () => (paused ? pauseAt : performance.now()) - pausedMs;
const delayedSteps = new Set();
function gameDelay(fn, ms) {
  const task = { fn, due: schoolTime() + ms };
  delayedSteps.add(task);
  return task;
}
function tickDelays() {
  const now = schoolTime();
  for (const task of delayedSteps) {
    if (task.due > now || paused) continue;
    delayedSteps.delete(task);
    task.fn();
  }
}
function pauseSchool(value) {
  if (paused === !!value) return;
  if (value) {
    pauseAt = performance.now();
    paused = true;
    joyEnd({pointerId:joyId});
    pointers.clear();
    bellSound.ac?.suspend().catch(() => {});
  } else {
    last = performance.now();
    pausedMs += last - pauseAt;
    paused = false;
    bellSound.ac?.resume().catch(() => {});
  }
  syncMusic();
}

let playerName = '';
const input = { x: 0, y: 0 };
let currentRoom = null;
let greeted = false;
let waveUntil = 0;
let shakeUntil = 0; // əl verib görüşmə
let creatorSpin = 0.4;
let path = []; // avtomatik gediş nöqtələri
let curFloor = 0;
let starCount = 0;
let unlockAll = false;
let camWalls = [];
let fading = false;
let running = false;
let sitting = null; // oturulan yer
let pendingClassroom = null;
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
  resetClassView();
  deskControls(null,false);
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
  waveUntil = schoolTime() / 1000 + 1.5;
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
  if (mode === 'creator') waveUntil = schoolTime() / 1000 + 1.0;
}

// ================= Məktəb =================
function enterSchool(data) {
  overview = false;
  resetClassView();
  mode = 'school';
  playerName = data.name || '';
  scene = baseScene('#BDE7FF', true);
  school = buildSchool(
    data.floors && data.floors.length ? data.floors : data.rooms || [],
    data.schoolName || 'Tutuquşu məktəbi',
    data.courts || [],
  );
  scene.add(school.group);
  indexScenery();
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
  voiceOn = data.soundOn !== false;
  if (data.quality) {
    qualityPref = data.quality;
    low = qualityPref === 'low' || (qualityPref === 'auto' && weakDevice);
  }
  applyQuality();
  avatar = buildAvatar({ ...data.avatar, bag: data.avatar?.bag || '#1565C0' });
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
  gameDelay(() => { if (mode === 'school') friends.start(); }, 0);
  $('joy').style.display = 'block';
  $('mapBtn').style.display = 'block';
  $('zoom').style.display = 'flex';
  $('acts').style.display = 'flex';
  running = false;
  sitting = null;
  seatWalk = null;
  pendingClassroom = null;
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
  gameDelay(() => {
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
    gameDelay(() => {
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
// Keep the clock out of the Friends hit area, even in portrait mode.
const deskUI = document.createElement('div');
deskUI.id = 'deskTools';
deskUI.innerHTML = `<button id="deskSeat">🪑 Otur</button><button id="roomFit">Tam sinif</button>`;
document.body.appendChild(deskUI);
const schoolStyle = document.createElement('style');
schoolStyle.textContent = `
#map {z-index:55}
#hud {gap:8px;z-index:4;justify-content:flex-start}
#hud>div:first-child{min-width:0;flex:0 1 auto}
#hud #name{min-width:0;max-width:17vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#hud #menu,#hud #stars,#hud #schoolFriends{flex:none}
#hud #clock{position:static;transform:none;pointer-events:auto;flex:1;min-width:0;max-width:none}
#hud #stars{margin-left:auto}
#deskTools{position:fixed;top:78px;left:50%;transform:translateX(-50%);display:none;gap:8px;z-index:5;white-space:nowrap}
#deskTools button{border:2px solid white;min-height:46px;padding:9px 16px;border-radius:16px;font:bold 17px system-ui;box-shadow:0 3px 10px #16253640;background:#135889;color:white}
#deskTools #deskSeat{background:#00695c}
#deskTools button:active{transform:scale(.95)}
body.atDesk #actSit, body.inLesson #joy,body.inLesson #bellBtn,body.inLesson #hwBtn,body.inLesson #mapBtn{display:none!important}
body.atDesk #zoom{top:50%;transform:translateY(-50%);z-index:5;right:10px}
body.atDesk #zoom button{width:48px;height:48px;font-size:20px}
body.atDesk #panel{left:190px;right:75px;bottom:8px}
body.atDesk .phead{display:none}
body.atDesk .prow{padding:6px;gap:6px;border-radius:16px}
body.atDesk .lesson{min-width:106px;padding:5px 8px;border-width:2px}
body.atDesk .le{font-size:22px}body.atDesk .lt{font-size:14px}
body.atDesk #acts {bottom:95px;left:194px;gap:6px}
body.atDesk #acts button{width:50px;height:50px;font-size:19px}
body.atDesk #lesson{max-height:calc(100vh - 110px);overflow:auto;touch-action:pan-y;box-sizing:border-box;width:min(340px,36vw)}
body.atDesk #bellGo{top:auto;bottom:155px;right:10px;font-size:15px}
body.atDesk #mapBtn,body.atDesk #bellBtn,body.atDesk #hwBtn{width:44px;height:44px;font-size:22px;top:78px;right:10px}
body.atDesk #bellBtn{right:59px}body.atDesk #hwBtn{right:108px}
@media(max-width:760px){#hud #name{display:none} #hud #stars{padding:7px;font-size:14px} #hud #clock{padding:8px;font-size:14px} #hud #menu{width:44px;height:44px;font-size:20px}
#deskTools{top:66px;left:10px;transform:none} #deskTools button{padding:6px 9px;font-size:15px;min-height:42px}
body.atDesk #mapBtn,body.atDesk #bellBtn,body.atDesk #hwBtn{top:66px}
body.atDesk #acts{left:130px;bottom:88px}body.atDesk #panel{left:130px;right:8px}
body.atDesk #joy{width:100px;height:100px;left:10px;bottom:14px}
body.atDesk #lesson{top:115px;left:6px;max-height:calc(100vh - 121px);width:37vw;padding:8px}
body.atDesk #lessonQ, body.atDesk #lessonS{font-size:15px}body.atDesk #lessonV{font-size:23px}}
@media(orientation:portrait){body.atDesk #lesson{top:auto;bottom:8px;left:8px;width:calc(100vw - 16px);max-height:40vh}
body.atDesk #panel{left:8px;right:8px} body.atDesk #acts{bottom:105px;left:132px}body.atDesk #joy{bottom:98px;width:100px;height:100px;left:10px}}
@media(max-height:490px){body.atDesk #zoom button{width:42px;height:42px}body.atDesk #zoom{top:55%}body.atDesk #acts{bottom:79px}body.atDesk #acts button{width:44px;height:44px}body.atDesk .lesson{padding:2px 6px}}
`;
document.head.appendChild(schoolStyle);
$('hud').insertBefore($('clock'), $('stars'));
let roomScale = 1, classFrame = null, fitKey = '', deskKey = '', overview = false;
const clipClass = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane(), new THREE.Plane()];
// Fixed scenery never changes its local transform. Keep doors, pickable
// items, pupils and movable desk equipment live.
let staticSchool = [], maskedRoom = null;
const outsideFrame = [];
function indexScenery() {
  staticSchool = [];
  const floors = new Set(school.floors.map(f=>f.group));
  for (const g of [school.group,...floors]) {
    const floor = g === school.group ? null : g;
    for (const o of g.children) {
      if (!o.isMesh || o.isSkinnedMesh || o.userData.pick || o.userData.live || o.userData.locker || o === school.flag) continue;
      o.updateMatrix();
      o.matrixAutoUpdate = false;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrix);
      staticSchool.push({o,floor,b});
    }
  }
}
function maskScenery(room) {
  if (maskedRoom === room) return;
  for (const o of outsideFrame) o.visible = true;
  outsideFrame.length = 0;
  maskedRoom = room;
  cullTick = 9;
  if (!room) return;
  const limits = room.bounds, group = school.floors[room.floor || 0].group;
  for (const {o,floor,b} of staticSchool) {
    if (!o.visible || (floor && floor !== group)) continue;
    if (!floor || b.min.x > limits.maxX || b.max.x < limits.minX || b.min.z > limits.maxZ || b.max.z < limits.minZ || b.min.y > LAYOUT.wallH-0.1) {
      outsideFrame.push(o);
      o.visible = false;
    }
  }
}
function resetClassView() {
  maskScenery(null);
  if (classFrame) {
    renderer.clippingPlanes = [];
    camera.fov = 55;
    camera.clearViewOffset();
    classFrame = null;
  }
  fitKey = '';
  roomScale = 1;
}
function deskControls(room, active) {
  const key = [!!room,!!sitting,!!lesson,active].join('/');
  if (key === deskKey) return;
  deskKey = key;
  document.body.classList.toggle('atDesk',!!room);
  document.body.classList.toggle('inLesson',!!lesson && !lesson.pe);
  deskUI.style.display = room ? 'flex' : 'none';
  $('deskSeat').hidden = !!lesson;
  $('deskSeat').textContent = sitting ? 'Qalx' : '🪑 Otur';
}
$('deskSeat').onclick = () => {
  if (paused || lesson || !isClassroom(currentRoom)) return;
  if (sitting) { cancelDeskWalk(); standUp(); overview = false; }
  else approachClassroomSeat(currentRoom, true);
};
$('roomFit').onclick = () => { overview = true; roomScale = 1; fitKey = ''; };
function fitClassroom(r, fy) {
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
  const question = $('lesson').style.display === 'block';
  const key = [w,h,roomScale,question,!!lesson].join('/');
  if (r === classFrame && fitKey === key) return;
  maskScenery(r);
  classFrame = r;
  fitKey = key;
  const dir = r.side, start = r.door.x;
  // A cutaway removes only the wall behind the camera, ceiling and adjacent classrooms.
  clipClass[0].setComponents(dir,0,0,-dir*start-0.36);
  clipClass[1].setComponents(0,-1,0,fy+LAYOUT.wallH-0.12);
  clipClass[2].setComponents(0,0,1,-r.bounds.minZ);
  clipClass[3].setComponents(0,0,-1,r.bounds.maxZ);
  renderer.clippingPlanes = clipClass;
  const portrait = h > w;
  const left = question && !portrait ? Math.min(340,w*0.37)+20 : 10;
  const right = w-68, top = Math.min(132,h*0.26);
  const bottom = h - (question && portrait ? h*0.41+10 : lesson ? 12 : Math.min(150,h*0.26));
  const width = Math.max(100,right-left), height = Math.max(100,bottom-top);
  const depth = Math.abs(r.board.position.x-start);
  const nearZ = 8, eye = 6.5;
  const angle = (Math.atan2(eye,nearZ+0.5) + Math.atan2(eye-3,nearZ+depth))/2;
  const span = Math.max(0.36, (r.bounds.maxZ-r.bounds.minZ)/2-0.25);
  const nearest = (nearZ+0.5)*Math.cos(angle)+(eye-3)*Math.sin(angle);
  const halfAngle = Math.atan2(eye,nearZ+0.5)-angle;
  const fit = Math.max(span/nearest*h/width, Math.tan(halfAngle)*h/height);
  camera.position.set(start-dir*nearZ,fy+eye,r.zc);
  camera.lookAt(start+dir*depth/2,fy+eye-(nearZ+depth/2)*Math.tan(angle),r.zc);
  camera.fov = THREE.MathUtils.radToDeg(2*Math.atan(fit*1.04/roomScale));
  camera.setViewOffset(w,h,(w-left-right)/2,(h-top-bottom)/2,w,h);
}
function placeCamera(dt, snap = false) {
  const room = isClassroom(currentRoom) ? currentRoom : null;
  const showClass = room && (overview || sitting?.classroom || (lesson && !lesson.pe));
  deskControls(room,!!showClass);
  if (!showClass && classFrame) { resetClassView(); snap = true; }
  const p = avatar.position;
  if (showClass) {
    fitClassroom(room,curFloor*school.FH);
    if (roomLight && !low && room.light) { roomLight.position.copy(room.light); roomLight.intensity = 9; }
    return;
  }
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
  if (lesson && !lesson.pe && !atBoard && currentRoom === homeRoom && !sitting && !path.length) {
    approachClassroomSeat(homeRoom, true);
  }
  const mv = sleeping ? { x: 0, z: 0, mag: 0 } : moveVector();
  if (mv.mag > 0 && !lesson) overview = false;
  if (mv.mag > 0 && lying) getUp();
  if (mv.mag > 0 && sitting) standUp();
  if (arrive && joyActive) {
    if (bellState.active && currentRoom === homeRoom && !curLesson()?.pe) pendingClassroom = homeRoom;
    arrive = null;
  }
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
  else if (nowS() < shakeUntil) shakeAvatar(avatar, t);
  else if (atBoard && !path.length && $('chalk').style.display === 'flex') {
    // Lövhədə təbaşirlə yazır
    avatar.userData.arms[1].rotation.x = -2.3 + Math.sin(t * 8) * 0.08;
    avatar.userData.arms[1].rotation.z = -0.2;
    avatar.userData.elbows[1].rotation.x = -0.3;
  }
  updatePlayerBag(dt);
  eatPose(t);
  stairStep(dt);
  updateBalls(dt, mv);
  updateSport(dt, t, mv);
  updateLockers(dt);
  updateActions();
  cullFar();

  // Otaq
  const room = roomAt(avatar.position.x, avatar.position.z);
  if (room !== currentRoom) {
    currentRoom = room;
    overview = false;
    pendingClassroom = room && !room.kind && !room.def.canteen ? room : null;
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
  if (seatWalk) {
    if (room !== seatWalk.room || joyActive || arrive !== seatWalk.finish) cancelDeskWalk();
    else if ((seatWalk.remaining -= dt) <= 0) seatWalk.finish();
  }
  if (pendingClassroom && !fading && !lesson && !joyActive && !path.length && !arrive) {
    if (held) drop(false);
    const classroom = pendingClassroom;
    pendingClassroom = null;
    approachClassroomSeat(classroom);
  }
  // Müəllimlər
  for (const r of school.floors[curFloor].rooms) {
    const sp = r === homeRoom ? moveTeacher(r, dt) : 0;
    if (!r.teacher.visible || (classFrame && r !== classFrame)) continue;
    animateAvatar(r.teacher, dt, sp, t + r.zc);
    if (sp) {
      // yeriyir
    } else if (r.waveUntil && t < r.waveUntil) waveAvatar(r.teacher, t);
    else if ((r.waveUntil && t < r.waveUntil + 3) || (r.talkUntil && t < r.talkUntil)) {
      resetWave(r.teacher);
      talkAvatar(r.teacher, t);
    } else {
      resetWave(r.teacher);
      stopTalk(r.teacher);
    }
    if (r === homeRoom && r.pointUntil && t < r.pointUntil) {
      // Əli ilə yeri göstərir
      const a = r.teacher.userData;
      a.arms[1].rotation.x = -1.45;
      a.arms[1].rotation.z = 0;
      a.elbows[1].rotation.x = -0.1;
    }
  }

  if (!classFrame) updateOutside(dt,t);
  updateClass(dt, t);
  placeCamera(dt);
}

function updateOutside(dt,t) {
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
  { hair: 'buns', hairColor: '#5D4037', shirt: '#26A69A', pants: '#37474F', shoes: '#FFFFFF', outfit: 'dress', bag: '#1E88E5' },
  { hair: 'short', hairColor: '#212121', shirt: '#5C6BC0', pants: '#455A64', shoes: '#EF5350', skin: '#E0AC69', accessory: 'glasses', outfit: 'uniform', bag: '#FF7043' },
  { hair: 'long', hairColor: '#3E2723', shirt: '#FFA726', pants: '#6D4C41', shoes: '#42A5F5', skin: '#C68642', outfit: 'jacket', bag: '#AB47BC', jacket: '#455A64' },
  { hair: 'spiky', hairColor: '#8D6E63', shirt: '#EF5350', pants: '#263238', shoes: '#FFEB3B', outfit: 'hoodie', bag: '#43A047' },
  { hair: 'curly', hairColor: '#1B1B1B', shirt: '#9CCC65', pants: '#3949AB', shoes: '#FFFFFF', skin: '#8D5524', outfit: 'shirt', bag: '#FDD835' },
  { hair: 'ponytail', hairColor: '#A1887F', shirt: '#F06292', pants: '#5D4037', shoes: '#26C6DA', accessory: 'bow', outfit: 'dress', bag: '#EC407A' },
];
const nowS = () => schoolTime() / 1000;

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
  for (const m of mates) if ((m.userData.floor || 0) === curFloor) l.push(m);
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
  for (const c of mates) if (c !== n && (c.userData.floor || 0) === fl && c.userData.state !== 'seated' && hit(c.position.x, c.position.z)) return true;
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
    // Qarşıdan kimsə gəlir: sağa (lazım olsa sola) dönüb yan keçir
    u.stuck = (u.stuck || 0) + dt;
    const base = Math.atan2(dx, dz);
    for (const off of [-0.5, -0.9, 0.5, 0.9, -1.4, 1.4]) {
      const a = base + off;
      const sx = n.position.x + Math.sin(a) * s;
      const sz = n.position.z + Math.cos(a) * s;
      if (!npcBlocked(n, sx, sz)) {
        n.position.x = sx;
        n.position.z = sz;
        n.rotation.y = a;
        animateAvatar(n, dt, 0.45, t);
        return false;
      }
    }
    n.rotation.y = base;
    animateAvatar(n, dt, 0, t);
    if (u.stuck > 1.2) {
      // Çox ilişib qalıbsa: yol gedən şagird sürüşüb keçir, gəzən isə yeni yer seçir
      u.stuck = 0;
      if (u.path && u.path.length) {
        n.position.x = nx;
        n.position.z = nz;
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
      if (u.shakeUntil && t < u.shakeUntil) shakeAvatar(n, t);
      else if (u.waveUntil && t < u.waveUntil) waveAvatar(n, t);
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
      if (u.shakeUntil && t < u.shakeUntil && mate.userData.chatting) shakeAvatar(n, t);
      else if (u.shakeUntil) {
        u.shakeUntil = 0;
        resetWave(n);
      }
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
      u.shakeUntil = t + 1.4;
      mate.userData.shakeUntil = t + 1.4;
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
    if (t < u.shakeUntil) {
      shakeAvatar(n, t);
      spr.visible = false;
    } else if (u.q && dist < 14 && !talk && !bellState.active && !lesson) {
      if (u.shakeUntil) {
        u.shakeUntil = 0;
        resetWave(n);
      }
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
  // Əl verib salamlaşırlar
  n.userData.shakeUntil = t + 1.5;
  shakeUntil = nowS() + 1.5;
  if (!sitting && !held) avatar.rotation.y = Math.atan2(n.position.x - avatar.position.x, n.position.z - avatar.position.z);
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
    gameDelay(() => closeTalk(12), 1400);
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
      gameDelay(() => closeTalk(10), 2200);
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
const mateSlugs = ['aysel', 'murad', 'nermin', 'elvin', 'leman', 'tural', 'zehra', 'kamran'];
const mateLooks = [
  { hair: 'ponytail', hairColor: '#4E342E', shirt: '#F48FB1', pants: '#3949AB', shoes: '#FFFFFF', accessory: 'bow', outfit: 'dress', bag: '#1E88E5' },
  { hair: 'short', hairColor: '#212121', shirt: '#4FC3F7', pants: '#37474F', shoes: '#EF5350', skin: '#E0AC69', outfit: 'uniform', bag: '#FF7043' },
  { hair: 'long', hairColor: '#6D4C41', shirt: '#FFB74D', pants: '#5D4037', shoes: '#26A69A', outfit: 'jacket', bag: '#AB47BC', jacket: '#455A64' },
  { hair: 'spiky', hairColor: '#3E2723', shirt: '#81C784', pants: '#263238', shoes: '#FFEB3B', skin: '#C68642', outfit: 'tshirt', bag: '#43A047' },
  { hair: 'buns', hairColor: '#1B1B1B', shirt: '#BA68C8', pants: '#455A64', shoes: '#FFFFFF', skin: '#8D5524', outfit: 'dress', bag: '#FDD835' },
  { hair: 'curly', hairColor: '#5D4037', shirt: '#E57373', pants: '#283593', shoes: '#42A5F5', accessory: 'glasses', outfit: 'shirt', bag: '#EC407A' },
  { hair: 'ponytail', hairColor: '#A1887F', shirt: '#4DB6AC', pants: '#6D4C41', shoes: '#F06292', outfit: 'uniform', bag: '#5C6BC0' },
  { hair: 'short', hairColor: '#8D6E63', shirt: '#FFD54F', pants: '#1A237E', shoes: '#FFFFFF', accessory: 'cap', outfit: 'hoodie', bag: '#26A69A' },
];
const maleTeacherLook = { outfit: 'jacket', jacket: '#37474F', tie: '#1565C0', hair: 'short', hairColor: '#424242', shirt: '#ECEFF1', pants: '#263238', shoes: '#3E2723', skin: '#E0AC69', accessory: 'glasses' };
/** Saç düzümünə görə: oğlan, yoxsa qız? (səs seçimi üçün) */
const isBoy = (look) => !['ponytail', 'long', 'buns'].includes((look && look.hair) || 'short');

let mates = [];
let homeRoom = null; // indiki dərsin otağı
let ownRoom = null; // uşağın öz sinfi (7A)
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
const wait = (ms) => new Promise((r) => gameDelay(r, ms));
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
  ownRoom = school.floors[0].rooms.find((r) => r.def.id === 'sinif') || null;
  homeRoom = ownRoom;
  canteen = school.floors[0].rooms.find((r) => r.def.id === 'yemekxana') || null;
  $('bellBtn').style.display = homeRoom ? 'block' : 'none';
  $('clock').style.display = homeRoom && day.lessons.length ? 'block' : 'none';
  if (!homeRoom) return;
  canteenSeats = school.floors[0].seats.filter(inRoom(canteen));
  prepareRoom(homeRoom);
  const n = Math.min(qualityPref === 'low' ? 5 : 7, homeRoom.seatList.length - 1);
  for (let k = 0; k < n; k++) {
    const look = mateLooks[k % mateLooks.length];
    const a = buildAvatar(look);
    a.position.set(-9 + Math.random() * 18, 0, 11 + Math.random() * 12);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(mateNames[k], { w: 360, h: 110, bg: 'rgba(255,255,255,0.85)', fg: '#37474F', font: 56 }), transparent: true }));
    tag.scale.set(0.62, 0.19, 1);
    tag.position.y = 2.05;
    a.add(tag);
    Object.assign(a.userData, { floor: 0, tag, boy: isBoy(look), name: mateNames[k], slug: mateSlugs[k], state: 'yard', seat: null, cseat: canteenSeats[k % Math.max(1, canteenSeats.length)], area: [-11, 11, 11, 24], target: a.position.clone(), wait: Math.random() * 3, path: [] });
    school.floors[0].group.add(a);
    mates.push(a);
  }
  assignSeats();
  updateClock();
}
const inRoom = (r) => (s) => r && s.x > r.bounds.minX && s.x < r.bounds.maxX && s.z > r.bounds.minZ && s.z < r.bounds.maxZ;
/** Otağı dərs üçün hazırla: oturacaqlar, lövhə, kişi müəllim, partadakı kitablar. */
function prepareRoom(r) {
  if (r.seatList) return;
  const f = school.floors[r.floor || 0];
  const bx = r.board.position.x;
  r.seatList = f.seats.filter(inRoom(r)).sort((a, c) => Math.abs(c.x - bx) - Math.abs(a.x - bx));
  r.boardMap = r.board.material.map;
  r.teacherF = r.teacher;
  const tm = buildAvatar(maleTeacherLook);
  tm.position.copy(r.teacher.position);
  tm.rotation.y = r.teacher.rotation.y;
  tm.visible = false;
  f.group.add(tm);
  r.teacherM = tm;
  r.kits = r.seatList.map((s) => deskKit(f.group, s.x + r.side * 0.48, s.z, r.side, 0));
}
/** Dərs hansı otaqda keçir: fənnin öz kabineti (partası varsa), yoxsa öz sinfi. */
function lessonRoomFor(l) {
  if (!l || l.pe || !ownRoom) return ownRoom;
  const need = mates.length + 1;
  for (const r of school.rooms) {
    if (r.def.id !== l.id || floorLocked(r.floor || 0)) continue;
    const n = school.floors[r.floor || 0].seats.filter(inRoom(r)).length;
    if (n >= need) return r;
  }
  return ownRoom;
}
function assignSeats() {
  prepareRoom(homeRoom);
  const sl = homeRoom.seatList;
  // Dəhlizə ən yaxın sıranın keçid tərəfi lövhəyə gedib-gəlmək üçün boş qalır.
  playerSeat = sl.find((s) => s.x === sl[0].x && Math.abs(s.z - homeRoom.zc) < 2) || sl[0] || null;
  mates.forEach((a, k) => (a.userData.seat = sl[sl.length - 1 - k] || sl[sl.length - 1]));
}
/** Sinif yoldaşını başqa mərtəbəyə keçir (bina içində pilləkənlə getmiş sayılır). */
function moveMateTo(a, floor) {
  const u = a.userData;
  if ((u.floor || 0) === floor) return;
  school.floors[floor].group.add(a);
  u.floor = floor;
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
    if ((u.floor || 0) !== 0) {
      // Yuxarı mərtəbədən düşür: dəhlizdən çıxır
      moveMateTo(a, 0);
      a.position.set(0, 0, LAYOUT.front - 3);
      u.state = 'go';
      u.where = '';
    }
    if (where === 'class' && (homeRoom.floor || 0) !== 0) dest = { x: 0, z: LAYOUT.front - 2.5, up: true };
    else if (where === 'class') dest = { room: homeRoom, seat: u.seat };
    else if (where === 'canteen' && canteen && u.cseat) dest = { room: canteen, seat: u.cseat };
    else if (where === 'pe' && f) {
      const b = f.bounds;
      dest = { x: b.minX + 3 + Math.random() * (b.maxX - b.minX - 6), z: b.minZ + 3 + Math.random() * (b.maxZ - b.minZ - 6) };
    } else dest = { x: -9 + Math.random() * 18, z: 12 + Math.random() * 10 };
    u.path = dest.up ? [V(-0.5 + Math.random(), LAYOUT.front + 2), V(-0.4 + Math.random() * 0.8, LAYOUT.front - 2.5)] : pathTo(a, dest);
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
  if (!l.pe) {
    homeRoom = lessonRoomFor(l);
    assignSeats();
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
    const fl = homeRoom.floor ? ` (${homeRoom.floor + 1}-ci mərtəbə)` : '';
    bubble(`🔔 ${dayIdx + 1}-ci dərs: ${l.emoji} ${l.title}. ${homeRoom === ownRoom ? homeRoom.def.title + 'nə' : homeRoom.def.emoji + ' ' + homeRoom.def.title + ' otağına'} gəl${fl}!`);
    $('bellGo').textContent = '🏫 Sinfə get';
    if (currentRoom === homeRoom) pendingClassroom = homeRoom;
    sendMates('class');
  }
  $('bellGo').dataset.to = '';
  $('bellGo').style.display = 'block';
  updateClock();
}

function mateSit(a) {
  const u = a.userData;
  u.sitting = true;
  u.drop = 0.25;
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
  u.drop = 0;
  for (const c of a.children) if (c.userData.baseY !== undefined) c.position.y = c.userData.baseY;
  u.legs.forEach((l) => (l.rotation.x = 0));
  relaxAvatar(a);
}
function seatMate(a, room, seat) {
  const u = a.userData;
  moveMateTo(a, room.floor || 0);
  u.tag.visible = false;
  u.state = 'seated';
  u.path = [];
  a.position.set(seat.x, 0, seat.z);
  a.rotation.y = room === canteen ? (seat.z > room.zc ? Math.PI : 0) : (room.side * Math.PI) / 2;
  mateSit(a);
  putBag(a, a.parent, seat, a.rotation.y, 0, room.floor || 0);
}
/** Oturanda çanta çiyindən çıxır, stulun yanında yerə qoyulur (qonşu tərəfdə yox). */
function putBag(a, parent, seat, rotY, y, floor) {
  const rx = Math.cos(rotY);
  const rz = -Math.sin(rotY);
  const list = [...(school.floors[floor] ? school.floors[floor].seats : []), ...(floor === 0 ? school.seats : [])];
  let near = null;
  let bd = 2;
  for (const o of list) {
    if (o === seat) continue;
    const d = Math.hypot(o.x - seat.x, o.z - seat.z);
    if (d > 0.01 && d < bd) {
      bd = d;
      near = o;
    }
  }
  const side = near && (near.x - seat.x) * rx + (near.z - seat.z) * rz > 0 ? -1 : 1;
  const k = near ? Math.min(0.4, bd / 2) : 0.4;
  bagDown(a, parent, seat.x + rx * side * k, y, seat.z + rz * side * k, rotY);
}

function isClassroom(room) {
  return !!(room?.board && !room.kind && !room.def.canteen && room.def.id !== 'yemekxana'
    && school.floors[room.floor ?? 0].seats.some(inRoom(room)));
}

let seatWalk = null;
function cancelDeskWalk() {
  if (seatWalk && arrive === seatWalk.finish) {
    arrive = null;
    path = [];
  }
  seatWalk = null;
  pendingClassroom = null;
}
function faceBoard(room) {
  const b = room.board.position;
  avatar.rotation.y = Math.atan2(b.x - avatar.position.x, b.z - avatar.position.z);
  cam.yaw = avatar.rotation.y + Math.PI;
}
function approachClassroomSeat(room, manual = false) {
  if (!isClassroom(room) || room !== currentRoom || atBoard) return;
  const p = avatar.position;
  const seat = room === homeRoom && playerSeat && inRoom(room)(playerSeat) ? playerSeat :
    school.floors[curFloor].seats.filter(inRoom(room))
      .filter(s => !mates.some(m => m.userData.state === 'seated' && m.userData.seat === s))
      .sort((a,b) => Math.hypot(a.x-p.x,a.z-p.z) - Math.hypot(b.x-p.x,b.z-p.z))[0];
  if (!seat) { bubble('Boş parta tapılmadı'); return; }
  if (sitting?.seat === seat) { faceBoard(room); return; }
  if (held) drop(false);
  if (sitting) standUp();
  cancelDeskWalk();
  const back = V(seat.x - room.side * 0.52, seat.z).setY(curFloor * school.FH);
  const finish = () => {
    if (seatWalk?.finish !== finish) return;
    seatWalk = null;
    if (room !== currentRoom || roomAt(p.x,p.z) !== room || curFloor !== (room.floor ?? 0) || atBoard) return;
    pendingClassroom = null;
    arrive = null;
    path = [];
    sitting = { seat, back, classroom: room, bagDelay: 0.28 };
    p.set(seat.x, curFloor * school.FH, seat.z);
    faceBoard(room);
    sitPose(avatar);
    send({ type: 'action', action: 'sit' });
  };
  seatWalk = { room, finish, remaining: 3.2 };
  arrive = finish;
  stuckT = 0;
  if (manual) {
    joyEnd({pointerId: joyId});
    finish();
  } else {
    path = [V(p.x,room.zc), V(back.x,room.zc), back.clone()];
  }
}

function updatePlayerBag(dt) {
  const u = avatar.userData;
  if (!sitting) {
    if (!atBoard && u.bagDown) bagUp(avatar);
    return;
  }
  if (!sitting.seat || !u.bagG) return;
  if (!sitting.classroom) {
    if (!u.bagDown) putBag(avatar, scene, sitting.seat, avatar.rotation.y, curFloor * school.FH, curFloor);
    return;
  }

  const parent = school.floors[curFloor].group;
  if (!u.bagDown) {
    sitting.bagDelay -= dt;
    if (sitting.bagDelay > 0) return;
    const from = parent.worldToLocal(u.bagG.getWorldPosition(new THREE.Vector3()));
    putBag(avatar, parent, sitting.seat, avatar.rotation.y, 0, curFloor);
    sitting.bagSlide = { from, to: u.bagG.position.clone(), progress: 0 };
  }
  const slide = sitting.bagSlide;
  if (!slide) return;
  slide.progress = Math.min(1, slide.progress + dt / 0.45);
  const hand = Math.sin(slide.progress * Math.PI);
  u.arms[1].rotation.x += hand * 0.65;
  u.arms[1].rotation.z -= hand * 0.55;
  u.bagG.position.lerpVectors(slide.from, slide.to, slide.progress);
  if (slide.progress === 1) sitting.bagSlide = null;
}

function updateClass(dt, t) {
  if (!homeRoom) return;
  if (!bellState.active && !lesson && dayPhase !== 'done' && t > bellState.next) ringBell();
  for (const a of mates) {
    const u = a.userData;
    if (u.bagDown && u.state !== 'seated' && u.state !== 'board') bagUp(a);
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
    } else if (u.state === 'board') {
      // Lövhəyə gedir / lövhədə yazır
      if (u.path.length) {
        u.target.copy(u.path[0]);
        if (wander(a, dt, t, 1.8)) u.path.shift();
      } else {
        animateAvatar(a, dt, 0, t);
        a.rotation.y = (homeRoom.side * Math.PI) / 2;
        if (u.atBoard) {
          // Təbaşirlə lövhəyə yazır
          u.arms[1].rotation.x = -2.3 + Math.sin(t * 8) * 0.08;
          u.arms[1].rotation.z = -0.2 + Math.sin(t * 5) * 0.1;
          u.elbows[1].rotation.x = -0.3;
        }
      }
    } else if (u.state === 'seated' && u.standing) {
      // Müəllim adını çəkdi: ayağa qalxıb cavab verir
      animateAvatar(a, dt, 0, t);
      a.rotation.y = (homeRoom.side * Math.PI) / 2;
      if (t < (u.talkUntil || 0)) talkAvatar(a, t, a.id);
      else stopTalk(a);
    } else if (u.state === 'seated') {
      animateAvatar(a, dt, 0, t);
      u.legs.forEach((l) => (l.rotation.x = -1.45));
      u.knees.forEach((k) => (k.rotation.x = 1.45));
      if (u.raise) {
        talkAvatar(a, t);
        u.arms[1].rotation.z = 2.9;
      } else if (u.where === 'canteen') {
        // Yemək yeyir: qaşıq dirsəkdən bükülüb ağıza gedir, çeynəyir
        const ph = ((t * 0.5 + a.id * 0.37) % 1 + 1) % 1;
        eatArm(a, biteCycle(ph));
        setMouth(a, ph > 0.35 && ph < 0.9 ? Math.abs(Math.sin(t * 13)) * 0.45 : 0);
        u.arms[0].rotation.x = -0.5;
        u.elbows[0].rotation.x = -0.6;
      } else if (lesson && !lesson.pe && u.where === 'class') {
        // Dərsdə: əllər partada, qələmlə dəftərə yazır
        stopTalk(a);
        resetWave(a);
        writePose(a, t + a.id, Math.sin(t * 0.7 + a.id) > -0.3);
      } else {
        stopTalk(a);
        resetWave(a);
        u.arms.forEach((ar) => (ar.rotation.x = -0.6));
      }
    }
  }
  if (bellState.active && !lesson && curLesson()) {
    const l = curLesson();
    const seated = currentRoom === homeRoom && curFloor === homeRoom.floor
      && sitting && sitting.seat === playerSeat && avatar.userData.bagDown && !sitting.bagSlide;
    if (l.pe ? currentRoom?.def.id === 'futbol' : seated) startLesson();
  }
  if (lesson && !lesson.pe && !atBoard && (curFloor !== (homeRoom.floor || 0) || currentRoom !== homeRoom)) endLesson(true);
}

function setBoard(q) {
  const m = homeRoom.board.material;
  if (m.map !== homeRoom.boardMap) m.map.dispose();
  const l = curLesson();
  m.map = q ? boardTexture(`${l ? l.emoji + ' ' + l.title : ''}`, [q.emoji && q.emoji.length <= 24 ? q.emoji : '', q.prompt].filter(Boolean)) : homeRoom.boardMap;
  m.needsUpdate = true;
}

// ---------- Müəllimin hərəkəti: şagirdə dönür, lövhəyə yaxınlaşır, yeri göstərir ----------
function angTo(a, b, k) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, k);
}
function teacherHome(T) {
  if (!T.userData.home) T.userData.home = { p: T.position.clone(), rot: T.rotation.y };
  return T.userData.home;
}
function moveTeacher(r, dt) {
  const T = r.teacher;
  const h = teacherHome(T);
  if (r.tGo) {
    const dx = r.tGo.x - T.position.x;
    const dz = r.tGo.z - T.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.05) {
      const st = Math.min(d, 1.2 * dt);
      T.position.x += (dx / d) * st;
      T.position.z += (dz / d) * st;
      T.rotation.y = angTo(T.rotation.y, Math.atan2(dx, dz), dt * 8);
      return 1.2;
    }
    r.tGo = null;
  }
  const L = r.tLook;
  const want = L ? Math.atan2(L.x - T.position.x, L.z - T.position.z) : h.rot;
  T.rotation.y = angTo(T.rotation.y, want, dt * 6);
  return 0;
}
/** Müəllim bu nöqtəyə baxır (null: sinfə). */
function teacherLook(p) {
  homeRoom.tLook = p || null;
}
/** Müəllim bu yerə gedir (null: öz yerinə qayıdır). */
function teacherGo(p) {
  const T = homeRoom.teacher;
  homeRoom.tGo = p ? V(p.x, p.z) : teacherHome(T).p.clone();
}
function resetTeachers(r) {
  r.tGo = null;
  r.tLook = null;
  r.pointUntil = 0;
  for (const T of [r.teacherF, r.teacherM]) {
    if (!T || !T.userData.home) continue;
    T.position.copy(T.userData.home.p);
    T.rotation.y = T.userData.home.rot;
  }
}

/** Müəllim danışır: kişi müəllimdə səs faylının sonu _m olur. */
function tId(id) {
  const l = curLesson();
  return l && l.male ? `${id}_m` : id;
}
async function teacherSay(ids, sec) {
  // Müəllim cümləsini sona qədər deyir, sonra dərs davam edir
  homeRoom.talkUntil = nowS() + 30;
  const l = curLesson();
  await Promise.all([wait(sec * 1000), ids.length ? sayWait(ids, !!(l && l.male)) : null]);
  homeRoom.talkUntil = 0;
}

function syncMusic() {
  // Dərsdə, pauzada və personaj yaradanda fon musiqisi səslənmir
  music.block(paused || !!lesson || mode !== 'school');
}
window.addEventListener('pointerdown', () => {
  music.unlock();
  sfx.unlock();
}, { capture: true });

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

// ---------- Parta: kitab, dəftər, yazmaq ----------
let standAnswer = false; // şagird cavab verəndə ayağa qalxır
let writeUntil = 0;
let playerKit = null;
function writePose(a, t, active) {
  const u = a.userData;
  u.arms[0].rotation.x = -0.75;
  u.arms[0].rotation.z = 0.15;
  u.elbows[0].rotation.x = -0.9;
  u.arms[1].rotation.x = -0.8 + (active ? Math.sin(t * 9) * 0.05 : 0);
  u.arms[1].rotation.z = -0.15 + (active ? Math.sin(t * 5) * 0.06 : 0);
  u.elbows[1].rotation.x = -0.95;
  u.head.rotation.x = 0.28;
}
function kitFor(seat) {
  let best = null;
  let bd = 1.2;
  for (const k of (homeRoom && homeRoom.kits) || []) {
    const d = Math.hypot(k.x - seat.x, k.z - seat.z);
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  return best;
}
function setKit(k, open, written = false) {
  if (!k) return;
  k.closed.visible = !open;
  k.open.visible = open;
  k.page.material.map = written ? k.tex.written : k.tex.lines;
  k.page.material.needsUpdate = true;
}
function setKits(open) {
  for (const k of (homeRoom && homeRoom.kits) || []) setKit(k, open, open && k !== playerKit && Math.random() < 0.5);
}
function playerWrite() {
  if (!playerKit) return;
  setKit(playerKit, true, true);
  writeUntil = nowS() + 2.5;
  sfx.pen();
  gameDelay(() => sfx.pen(), 900);
  bubble('✏️ Dəftərə yazırsan...');
}
$('lessonBook').addEventListener('click', (e) => {
  e.stopPropagation();
  if (!playerKit) return;
  const open = !playerKit.open.visible;
  setKit(playerKit, open, playerKit.page.material.map === playerKit.tex.written);
  sfx.paper();
  bubble(open ? '📖 Kitabı və dəftəri açdın' : '📕 Kitabı bağladın');
});
$('lessonWrite').addEventListener('click', (e) => {
  e.stopPropagation();
  playerWrite();
});

/** Sinif yoldaşı: əl qaldırır, müəllim adını çəkir, ayağa durub cavab verir. */
async function mateTurn(q, tok) {
  const alive = () => lesson && lesson.tok === tok;
  await teacherSay(q.audio, 3);
  if (!alive()) return;
  await teacherSay([tId('t_who')], 1.2);
  if (!alive()) return;
  const raisers = [...mates].sort(() => Math.random() - 0.5).slice(0, Math.min(3, mates.length));
  for (const r of raisers) r.userData.raise = true;
  await wait(1500);
  for (const r of raisers) r.userData.raise = false;
  if (!alive()) return;
  const m = raisers[0];
  const u = m.userData;
  teacherLook(m.position);
  await teacherSay([tId('t_call_' + u.slug)], 1.0);
  if (!alive()) return;
  mateStand(m);
  u.standing = true;
  // Bəzən səhv cavab verir
  const wrong = q.options.length > 1 && Math.random() < 0.3;
  let k = q.correct;
  if (wrong) k = (q.correct + 1 + Math.floor(Math.random() * (q.options.length - 1))) % q.options.length;
  const text = q.colors && q.colors[k] ? q.options[k] || '🎨' : q.options[k];
  await wait(400);
  const spr = chatSprite(u);
  setChatText(spr, `💬 ${short(String(text || q.answer))}`, wrong ? '#FFEBEE' : '#E8F5E9', 2.2);
  spr.position.set(m.position.x, 2.6, m.position.z);
  spr.visible = true;
  u.talkUntil = nowS() + 45;
  const answer = q.spoken?.[k] || text || q.answer;
  await Promise.all([wait(2000), mateSay(answer || String(k+1), u.boy, k)]);
  u.talkUntil = 0;
  spr.visible = false;
  if (!alive()) {
    u.standing = false;
    return;
  }
  if (wrong) {
    bubble(`❌ ${u.name} səhv cavab verdi. Düzgün cavab: ${q.answer}`);
    await teacherSay([tId('t_wrong')], 2.5);
  } else {
    bubble(`✅ ${u.name}: düz cavab!`);
    await teacherSay([tId('t_good')], 1.6);
  }
  u.standing = false;
  mateSit(m);
  teacherLook(null);
}


// ---------- Lövhə: şagird lövhəyə çıxıb misal həll edir ----------
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
/** Sinfə görə misal: mətn, cavab (ədəd) və həll addımları. */
function boardProblem(g) {
  if (g <= 1) {
    const a = ri(1, 9), b = ri(1, 10 - a);
    return { text: `${a} + ${b} = ?`, answer: a + b, steps: [`${a} + ${b} = ${a + b}`] };
  }
  if (g === 2) {
    if (Math.random() < 0.5) {
      const a = ri(11, 60), b = ri(5, 35);
      return { text: `${a} + ${b} = ?`, answer: a + b, steps: [`${a} + ${b} = ${a + b}`] };
    }
    const a = ri(30, 90), b = ri(5, a - 10);
    return { text: `${a} − ${b} = ?`, answer: a - b, steps: [`${a} − ${b} = ${a - b}`] };
  }
  if (g <= 4) {
    const r = Math.random();
    if (r < 0.35) {
      const a = ri(2, 9), b = ri(2, 9);
      return { text: `${a} × ${b} = ?`, answer: a * b, steps: [`${a} × ${b} = ${a * b}`] };
    }
    if (r < 0.7) {
      const x = ri(3, 30), a = ri(4, 40);
      return { text: `x + ${a} = ${x + a}.   x = ?`, answer: x, steps: [`x = ${x + a} − ${a}`, `x = ${x}`] };
    }
    const x = ri(2, 9), a = ri(2, 9);
    return { text: `${a} · x = ${a * x}.   x = ?`, answer: x, steps: [`x = ${a * x} : ${a}`, `x = ${x}`] };
  }
  const r = Math.random();
  if (r < 0.4) {
    const x = ri(2, 12), a = ri(2, 9), b = ri(1, 20);
    return { text: `${a}x + ${b} = ${a * x + b}.   x = ?`, answer: x, steps: [`${a}x = ${a * x + b} − ${b}`, `${a}x = ${a * x}`, `x = ${a * x} : ${a} = ${x}`] };
  }
  if (r < 0.7) {
    const x = ri(4, 15), a = ri(2, 5), b = ri(1, 3);
    return { text: `${a}(x − ${b}) = ${a * (x - b)}.   x = ?`, answer: x, steps: [`x − ${b} = ${a * (x - b)} : ${a} = ${x - b}`, `x = ${x - b} + ${b}`, `x = ${x}`] };
  }
  const x = ri(3, 12), a = ri(2, 6), b = ri(1, x - 1);
  return { text: `x : ${a} − ${b} = ${x - b}.   x = ?`, answer: a * (x), steps: [`x : ${a} = ${x - b} + ${b} = ${x}`, `x = ${x} · ${a}`, `x = ${a * x}`] };
}
function boardWrite(title, lines) {
  const m = homeRoom.board.material;
  if (m.map !== homeRoom.boardMap) m.map.dispose();
  m.map = boardTexture(title, lines);
  m.needsUpdate = true;
}
function boardSpot() {
  const b = homeRoom.board.position;
  return V(b.x - homeRoom.side * 0.95, homeRoom.zc + 0.9);
}
/** Müəllim lövhədəki şagirdin yanında, bir az sinfə tərəf durur. */
function teacherBoardSpot() {
  const s = boardSpot();
  const T = homeRoom.teacher;
  const h = teacherHome(T);
  // Şagirdin yanında, müəllimin öz tərəfində (z üzrə)
  const dz = Math.sign(h.p.z - s.z) || 1;
  return V(s.x - homeRoom.side * 0.35, s.z + dz * 1.0);
}
/** Müəllim şagirdin yerini əli ilə göstərir və "Yerinə keç" deyir. */
async function sendToSeat(seat) {
  teacherLook(V(seat.x, seat.z));
  await wait(450);
  homeRoom.pointUntil = nowS() + 2.4;
  await teacherSay([tId('t_seat')], 2.0);
  homeRoom.pointUntil = 0;
}
/** Lövhəyə gedən yol: partalar arasından keçid (zc) ilə. */
function boardPath(from) {
  const s = boardSpot();
  return [V(from.x, homeRoom.zc + 0.9), V(s.x, s.z)];
}
const until = async (cond, ms = 12000) => {
  const t0 = schoolTime();
  while (!cond() && schoolTime() - t0 < ms) await wait(100);
};

/** Sinif yoldaşı lövhədə misal həll edir: addımlar təbaşirlə yazılır. */
async function mateBoardTurn(tok) {
  const alive = () => lesson && lesson.tok === tok;
  const m = mates[Math.floor(Math.random() * mates.length)];
  const u = m.userData;
  const pr = boardProblem(day.grade ?? 3);
  boardWrite(pr.text, []);
  await teacherSay([tId('t_bcall_' + u.slug)], 1.2);
  if (!alive()) return;
  teacherLook(m.position);
  mateStand(m);
  u.state = 'board';
  u.path = boardPath(m.position);
  teacherGo(teacherBoardSpot());
  await until(() => !u.path.length || !alive());
  if (!alive()) return;
  teacherLook(m.position);
  u.atBoard = true;
  const lines = [];
  for (const st of pr.steps) {
    await wait(1300);
    if (!alive()) return;
    lines.push(st);
    boardWrite(pr.text, lines);
    sfx.pen();
  }
  u.atBoard = false;
  await mateSay(pr.answer, u.boy);
  bubble(`✅ ${u.name} lövhədə misalı həll etdi: ${pr.steps[pr.steps.length - 1]}`);
  await teacherSay([tId('t_good')], 1.6);
  if (!alive()) return;
  await sendToSeat(u.seat);
  if (!alive()) return;
  u.path = [V(m.position.x, homeRoom.zc + 0.9), V(u.seat.x, homeRoom.zc + 0.9), V(u.seat.x, u.seat.z)];
  await until(() => !u.path.length || !alive());
  seatMate(m, homeRoom, u.seat);
  teacherLook(null);
  teacherGo(null);
  boardWrite(curLesson() ? curLesson().emoji + ' ' + curLesson().title : '', []);
}

/** Sən lövhəyə çıxırsan: misal lövhədə və planşetdə açılır, cavabı yazırsan. */
async function playerBoardTurn(tok) {
  const alive = () => lesson && lesson.tok === tok;
  const pr = boardProblem(day.grade ?? 3);
  boardWrite(pr.text, []);
  await teacherSay([tId('t_board')], 2.2);
  if (!alive()) return;
  // Lövhəyə partanın yanındakı sərbəst keçiddən get, çantanı stulun yanında saxla.
  const previousSeat = sitting;
  standAnswer = false;
  if (sitting) {
    sitting = null;
    const uu = avatar.userData;
    uu.drop = 0;
    for (const c of avatar.children) if (c.userData.baseY !== undefined) c.position.y = c.userData.baseY;
    relaxAvatar(avatar);
  }
  atBoard = true;
  teacherLook(avatar.position);
  if (previousSeat) avatar.position.copy(previousSeat.back);
  path = boardPath(avatar.position);
  teacherGo(teacherBoardSpot());
  await until(() => !path.length || !alive());
  if (!alive()) return;
  teacherLook(avatar.position);
  avatar.rotation.y = (homeRoom.side * Math.PI) / 2;
  const ok = await chalkInput(pr, tok);
  if (!alive()) return;
  boardWrite(pr.text, [...pr.steps]);
  sfx.pen();
  if (ok) bubble('⭐ Afərin! Lövhədə düz həll etdin!');
  else bubble(`Düzgün həll: ${pr.steps.join('  →  ')}`);
  send({ type: 'classAnswer', correct: ok });
  await teacherSay([tId(ok ? 't_good' : 't_wrong')], 2.4);
  if (!alive()) return;
  await sendToSeat(playerSeat);
  if (!alive()) return;
  teacherGo(null);
  const back = previousSeat?.back || V(playerSeat.x - homeRoom.side * 0.46, playerSeat.z).setY(curFloor * school.FH);
  path = [V(avatar.position.x, homeRoom.zc), V(back.x, homeRoom.zc), back.clone()];
  await until(() => !path.length || !alive());
  atBoard = false;
  teacherLook(null);
  if (!alive()) return;
  path = [];
  sitting = { seat: playerSeat, back, classroom: homeRoom, bagDelay: 0 };
  avatar.position.set(playerSeat.x, curFloor * school.FH, playerSeat.z);
  faceBoard(homeRoom);
  boardWrite(curLesson() ? curLesson().emoji + ' ' + curLesson().title : '', []);
}
let atBoard = false;

/** Yazılmış ifadəni hesablayır: "83 − 6", "77 ÷ 7", "x = 11" və s. Alınmasa null. */
function evalExpr(str) {
  let e = String(str).replace(/\s/g, '');
  if (e.includes('=')) e = e.split('=').filter(Boolean).pop() || '';
  e = e.replace(/−/g, '-').replace(/×|·/g, '*').replace(/÷|:/g, '/');
  if (!e || !/^[0-9+\-*/().]+$/.test(e)) return null;
  // Kiçik hesablayıcı: + − × ÷ və mötərizələr
  let i = 0;
  const num = () => {
    if (e[i] === '(') {
      i++;
      const v = sum();
      if (e[i++] !== ')') throw 0;
      return v;
    }
    if (e[i] === '-') {
      i++;
      return -num();
    }
    const m = /^\d+(\.\d+)?/.exec(e.slice(i));
    if (!m) throw 0;
    i += m[0].length;
    return Number(m[0]);
  };
  const prod = () => {
    let v = num();
    while (e[i] === '*' || e[i] === '/') v = e[i++] === '*' ? v * num() : v / num();
    return v;
  };
  const sum = () => {
    let v = prod();
    while (e[i] === '+' || e[i] === '-') v = e[i++] === '+' ? v + prod() : v - prod();
    return v;
  };
  try {
    const v = sum();
    return i === e.length && Number.isFinite(v) ? v : null;
  } catch (_) {
    return null;
  }
}

/** Planşetdə təbaşir lövhəsi: rəqəm və işarə düymələri və ya qələmlə yazılır. */
function chalkInput(pr, tok) {
  return new Promise((resolve) => {
    let val = '';
    let tries = 0;
    let done = false;
    const xq = pr.text.includes('x');
    $('chalkQ').textContent = pr.text;
    $('chalkA').textContent = '';
    $('chalkSteps').innerHTML = '';
    const show = () => ($('chalkA').textContent = (val.includes('=') ? '' : xq ? 'x = ' : '= ') + (val || '…'));
    const pad = $('chalkPad');
    const pen = $('chalkPen');
    const cv = $('chalkCv');
    const ctx = cv.getContext('2d');
    const finish = (ok) => {
      if (done) return;
      done = true;
      $('chalkSteps').innerHTML = pr.steps.map((x) => `<div>${x}</div>`).join('');
      gameDelay(() => {
        $('chalk').style.display = 'none';
        resolve(ok);
      }, ok ? 1500 : 2600);
    };
    const alive = () => lesson && lesson.tok === tok && !done;
    // ---- Rejim: rəqəmlə və ya qələmlə ----
    const setMode = (m) => {
      $('chalkTabNum').classList.toggle('on', m === 'num');
      $('chalkTabPen').classList.toggle('on', m === 'pen');
      pad.style.display = m === 'num' ? 'grid' : 'none';
      pen.style.display = m === 'pen' ? 'block' : 'none';
      $('chalkA').style.display = m === 'num' ? 'block' : 'none';
      $('chalkS').textContent = m === 'num' ? '🔢 Düymələrlə yaz: rəqəmlər və + − × ÷ işarələri' : '✍️ Barmağınla lövhəyə yaz';
      if (m === 'pen') fitCanvas();
    };
    $('chalkTabNum').onclick = (e) => {
      e.stopPropagation();
      setMode('num');
    };
    $('chalkTabPen').onclick = (e) => {
      e.stopPropagation();
      setMode('pen');
    };
    // ---- Düymələr ----
    pad.innerHTML = '';
    const keys = ['7', '8', '9', '+', '−', '4', '5', '6', '×', '÷', '1', '2', '3', '(', ')', '0', 'x', '=', '⌫', '✔'];
    for (const k of keys) {
      const b = document.createElement('button');
      b.textContent = k;
      if (k === '✔') b.className = 'go';
      else if ('+−×÷()=x'.includes(k)) b.className = 'op';
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!alive()) return;
        if (k === '⌫') val = val.slice(0, -1);
        else if (k === '✔') {
          if (!val) return;
          const v = evalExpr(val);
          if (v === null) {
            $('chalkS').textContent = '🤔 Yazı tam deyil. Yoxla!';
            return;
          }
          const ok = Math.abs(v - pr.answer) < 1e-9;
          sfx.pen();
          boardWrite(pr.text, [(val.includes('=') ? '' : xq ? 'x = ' : '= ') + val]);
          if (ok) {
            $('chalkS').textContent = '✅ Düzdür!';
            finish(true);
          } else if (++tries < 2) {
            $('chalkS').textContent = '❌ Səhvdir. Bir də fikirləş!';
            send({ type: 'say', ids: [tId('t_try')], male: !!(curLesson() && curLesson().male) });
            val = '';
          } else {
            $('chalkS').textContent = `❌ Düzgün cavab: ${pr.answer}`;
            finish(false);
          }
        } else if (val.length < 18) val += k;
        show();
      });
      pad.appendChild(b);
    }
    // ---- Qələm: barmaqla təbaşir kimi yazmaq ----
    let drawing = false;
    let wrote = false;
    function fitCanvas() {
      const w = cv.clientWidth || 480;
      if (cv.width !== w * 2) {
        cv.width = w * 2;
        cv.height = 360;
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#FFFFFF';
    }
    const pt = (e) => {
      const r = cv.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * cv.width, ((e.clientY - r.top) / r.height) * cv.height];
    };
    cv.onpointerdown = (e) => {
      e.stopPropagation();
      if (!alive()) return;
      cv.setPointerCapture(e.pointerId);
      drawing = true;
      const [x, y] = pt(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.1, y);
      ctx.stroke();
    };
    cv.onpointermove = (e) => {
      if (!drawing) return;
      const [x, y] = pt(e);
      ctx.lineTo(x, y);
      ctx.stroke();
      wrote = true;
    };
    cv.onpointerup = cv.onpointercancel = () => {
      if (!drawing) return;
      drawing = false;
      sfx.pen();
      // Yazı 3D lövhədə də görünür
      const m = homeRoom.board.material;
      boardWrite(pr.text, []);
      const img = m.map.image;
      const g = img.getContext && img.getContext('2d');
      if (g) {
        g.drawImage(cv, img.width * 0.08, img.height * 0.42, img.width * 0.84, img.height * 0.5);
        m.map.needsUpdate = true;
      }
    };
    $('chalkClear').onclick = (e) => {
      e.stopPropagation();
      ctx.clearRect(0, 0, cv.width, cv.height);
      wrote = false;
      boardWrite(pr.text, []);
    };
    $('chalkDone').onclick = (e) => {
      e.stopPropagation();
      if (!alive()) return;
      if (!wrote) {
        $('chalkS').textContent = '✍️ Əvvəlcə həlli yaz';
        return;
      }
      // Əl yazısını müəllim düzgün həllə baxaraq yoxlamağı təklif edir
      $('chalkSteps').innerHTML = pr.steps.map((x) => `<div>${x}</div>`).join('');
      $('chalkS').innerHTML = `Düzgün cavab: <b>${pr.answer}</b>. Sənin cavabın da belədir?`;
      $('chalkSelf').style.display = 'flex';
    };
    $('chalkYes').onclick = (e) => {
      e.stopPropagation();
      $('chalkSelf').style.display = 'none';
      if (alive()) finish(true);
    };
    $('chalkNo').onclick = (e) => {
      e.stopPropagation();
      $('chalkSelf').style.display = 'none';
      if (alive()) finish(false);
    };
    $('chalkSelf').style.display = 'none';
    $('chalk').style.display = 'flex';
    ctx.clearRect(0, 0, cv.width, cv.height);
    setMode('num');
    show();
    lesson.chalkClose = () => {
      done = true;
      $('chalk').style.display = 'none';
      resolve(false);
    };
  });
}

async function runLesson(tok) {
  const alive = () => lesson && lesson.tok === tok;
  const l = curLesson();
  playerKit = playerSeat ? kitFor(playerSeat) : null;
  setKits(false);
  await teacherSay([tId('t_hello')], 3.5);
  if (!alive()) return;
  setKits(true);
  sfx.paper();
  await teacherSay([tId('t_book')], 2);
  const qs = l.questions || [];
  // Son 5 sual kağızda test kimi yazılır
  const oral = qs.length >= 10 ? qs.length - 5 : qs.length;
  for (let i = 0; i < oral && alive(); i++) {
    const q = qs[i];
    lesson.i = i;
    setBoard(q);
    $('lessonN').textContent = `${i + 1} / ${qs.length}`;
    const math = l.id === 'riyaziyyat';
    if (math && i === 4) {
      await playerBoardTurn(tok);
    } else if (math && i === 9 && mates.length) {
      await mateBoardTurn(tok);
    } else if (i % 3 === 2 && mates.length) {
      await mateTurn(q, tok);
    } else {
      standAnswer = true;
      teacherLook(avatar.position);
      const ok = await playerTurn(q, tok);
      standAnswer = false;
      if (!alive()) return;
      await teacherSay([tId(ok ? 't_good' : 't_wrong')], 1.8);
      teacherLook(null);
    }
  }
  if (!alive()) return;
  if (qs.length > oral) {
    setBoard(null);
    await teacherSay([tId('t_test')], 2.5);
    if (!alive()) return;
    lesson.i = oral;
    $('lessonN').textContent = `📝 Test`;
    await paperTest(qs.slice(oral), tok);
  }
  if (!alive()) return;
  setBoard(null);
  setKits(false);
  const last = dayIdx === day.lessons.length - 1;
  await teacherSay([tId('t_end'), ...(last ? [tId('t_homework')] : [])], last ? 6 : 3);
  if (alive()) endLesson(false);
}

/** Kağız test: cavabın yanına işarə qoyulur, müəllim qırmızı qələmlə yoxlayır. */
let voiceOn = true;
const taskText = q => !voiceOn && q.listenOnly ? q.cue : q.prompt;
function attachReplay(el, q, play) {
  if (!q.listenOnly || !q.audio?.length) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = '🔊';
  b.setAttribute('aria-label','Yenidən dinlə');
  b.title = 'Yenidən dinlə';
  b.style.cssText = 'font-size:20px;min-height:42px;min-width:44px;border:0;border-radius:15px;background:#dcf9f3;margin:0 5px;cursor:pointer';
  b.addEventListener('click', e => {
    e.stopPropagation();
    if (paused || b.disabled) return;
    if (!voiceOn) { bubble(q.cue); return; }
    b.disabled = true;
    play();
    gameDelay(() => { b.disabled = false; }, 950);
  });
  el.appendChild(b);
}

function paperTest(qs, tok) {
  return new Promise((resolve) => {
    const box = $('paperQs');
    box.innerHTML = '';
    $('paperRes').textContent = '';
    const marks = qs.map(() => -1);
    const rows = [];
    qs.forEach((q, i) => {
      const d = document.createElement('div');
      d.className = 'pq';
      const h = document.createElement('div');
      h.className = 'pqt';
      h.innerHTML = `<b>${i + 1}.</b> ${taskText(q)}${q.emoji && q.emoji.length <= 24 ? ' <span class="pe">' + q.emoji + '</span>' : ''}<span class="grade"></span>`;
      attachReplay(h, q, () => {
        if (lesson?.tok === tok) send({ type:'say', ids:q.audio, male:!!curLesson()?.male, lesson:true });
      });
      d.appendChild(h);
      const opts = [];
      q.options.forEach((o, k) => {
        const b = document.createElement('button');
        b.className = 'popt';
        const c = q.colors && q.colors[k];
        b.innerHTML = `<span class="circ"></span>${'ABCDE'[k]}) ${c ? `<span class="sw" style="background:${c}"></span>` : ''}${o}`;
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if ($('paper').dataset.done) return;
          marks[i] = k;
          opts.forEach((x, j) => x.classList.toggle('on', j === k));
          sfx.pen();
          writeUntil = nowS() + 0.8;
        });
        opts.push(b);
        d.appendChild(b);
      });
      rows.push({ h, opts });
      box.appendChild(d);
    });
    $('paper').dataset.done = '';
    $('paper').style.display = 'flex';
    $('paperGo').style.display = 'block';
    $('paperGo').onclick = async (e) => {
      e.stopPropagation();
      if (marks.includes(-1)) {
        $('paperRes').textContent = '✍️ Bütün suallara işarə qoy!';
        return;
      }
      $('paper').dataset.done = '1';
      $('paperGo').style.display = 'none';
      sfx.paper();
      let good = 0;
      qs.forEach((q, i) => {
        const ok = marks[i] === q.correct;
        if (ok) good++;
        rows[i].h.querySelector('.grade').textContent = ok ? ' ✔' : ' ✘';
        rows[i].h.querySelector('.grade').className = 'grade ' + (ok ? 'g-ok' : 'g-bad');
        rows[i].opts[q.correct].classList.add('right');
        send({ type: 'classAnswer', correct: ok });
      });
      const n = qs.length;
      const grade = good === n ? 5 : good >= n - 1 ? 4 : good >= Math.ceil(n / 2) ? 3 : 2;
      $('paperRes').innerHTML = `Düz: ${good} / ${n} · Qiymət: <span class="big">${grade}</span>`;
      await teacherSay([tId('t_checked')], 3.5);
      await wait(2500);
      $('paper').style.display = 'none';
      resolve(good);
    };
    // Dərsdən çıxanda vərəq bağlansın
    lesson.paperClose = () => {
      $('paper').style.display = 'none';
      resolve(0);
    };
    if (!lesson || lesson.tok !== tok) lesson.paperClose();
  });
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
    $('lessonQ').textContent = '👩‍🏫 ' + taskText(q);
    $('lessonV').textContent = q.emoji && q.emoji.length <= 40 ? q.emoji : '';
    const canSay = q.targets && q.targets.length;
    $('lessonS').textContent = '👂 Müəllimi dinlə...';
    box.innerHTML = '';
    const done = (ok) => {
      if (!lesson || lesson.tok !== tok || !lesson.waiting) return;
      lesson.waiting = null;
      send({ type: 'classAnswer', correct: ok });
      if (ok) bubble('⭐ Afərin! Düz cavab!');
      gameDelay(() => ($('lesson').style.display = 'none'), ok ? 700 : 1400);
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
          if (q.listenOnly && canSay) ask(q.audio);
          else send({ type: 'say', ids: q.listenOnly ? q.audio : [tId('t_wrong')], male: !!l?.male, lesson: true });
        }
      });
      box.appendChild(b);
    });
    $('lesson').style.display = 'block';
    const l = curLesson();
    let take = 0;
    const ask = (ids) => {
      const id = `${tok}-${lesson.i}-${tries}-${++take}`;
      lesson.askId = id;
      homeRoom.talkUntil = nowS() + 3;
      send({ type: 'ask', id, ids, targets: q.targets, male: !!(l && l.male), listenOnly: !!q.listenOnly });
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
          if (tries < 2) ask(q.listenOnly ? q.audio : [tId('t_try')]);
          else $('lessonS').textContent = (r.heard ? `Eşitdim: "${r.heard}". ` : '') + 'Düzgün cavabı seç 👇';
        }
      },
    };
    attachReplay($('lessonQ'), q, () => {
      if (lesson?.tok !== tok || !lesson.waiting) return;
      if (canSay) {
        $('lessonS').textContent = '👂 Müəllimi dinlə...';
        ask(q.audio);
      } else send({ type:'say', ids:q.audio, male:!!l?.male, lesson:true });
    });
    if (canSay) ask(q.audio);
    else {
      send({ type: 'say', ids: q.audio, male: !!l?.male, lesson: true });
      homeRoom.talkUntil = nowS() + 3;
      $('lessonS').textContent = 'Düzgün cavabı seç 👇';
    }
  });
}

function endLesson(aborted) {
  if (!lesson) return;
  if (lesson.paperClose) lesson.paperClose();
  if (lesson.chalkClose) lesson.chalkClose();
  atBoard = false;
  for (const a of mates) if (a.userData.state === 'board') {
    a.userData.atBoard = false;
    seatMate(a, homeRoom, a.userData.seat);
  }
  standAnswer = false;
  for (const a of mates) if (a.userData.standing) {
    a.userData.standing = false;
    mateSit(a);
  }
  setKits(false);
  resetTeachers(homeRoom);
  const wasPe = lesson.pe;
  const wasMale = !!(curLesson() && curLesson().male);
  lesson = null;
  lessonTok++;
  syncMusic();
  $('lesson').style.display = 'none';
  $('bellGo').style.display = 'none';
  $('acts').style.display = 'flex';
  setBoard(null);
  homeRoom.talkUntil = 0;
  if (sitting && !aborted) standUp();
  if (currentRoom) showPanel(currentRoom);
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
    send({ type: 'say', ids: ['t_dayend'], male: wasMale });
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
    send({ type: 'say', ids: ['t_lunch'], male: wasMale });
    bubble('🍽️ Böyük tənəffüs! Yeməkxanaya gedək.');
    $('bellGo').textContent = '🍽️ Yeməkxanaya get';
    $('bellGo').style.display = 'block';
    $('bellGo').dataset.to = 'yemekxana';
  } else {
    dayPhase = 'break';
    bellState.next = nowS() + 90;
    sendMates('yard');
    send({ type: 'say', ids: ['t_break'], male: wasMale });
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
  if (held) drop(false);
  let item;
  if (kind === 'tea') {
    // Fincan: qulplu, içində çay
    item = new THREE.Group();
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.1, 14), new THREE.MeshStandardMaterial({ color: '#FFFFFF' }));
    const tea = new THREE.Mesh(new THREE.CircleGeometry(0.05, 14), new THREE.MeshStandardMaterial({ color: '#8D4E2A' }));
    tea.rotation.x = -Math.PI / 2;
    tea.position.y = 0.04;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.008, 6, 12), cup.material);
    handle.position.x = 0.06;
    item.add(cup, tea, handle);
  } else if (kind === 'apple') {
    item = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), new THREE.MeshStandardMaterial({ color: '#E53935' }));
  } else {
    // Qaşıq və üstündə yemək
    item = new THREE.Group();
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.18), new THREE.MeshStandardMaterial({ color: '#B0BEC5', metalness: 0.6, roughness: 0.3 }));
    const food = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: '#FFB74D' }));
    food.position.set(0, 0.02, 0.07);
    item.add(sp, food);
    item.userData.food = food;
  }
  item.position.set(0, -0.12, 0.05);
  avatar.userData.hands[1].add(item);
  eating = { item, kind, start: nowS(), until: nowS() + 7, bites: 0, lastCycle: -1 };
  send({ type: 'eat', kind });
  bubble(kind === 'tea' ? '🍵 Çay içirsən... Nuş olsun!' : kind === 'apple' ? '🍎 Alma yeyirsən... Nuş olsun!' : '🍲 Nahar edirsən... Nuş olsun!');
}
const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));
/** Bir dövr (2 san.): əl ağıza qalxır, dişləyir/içir, çeynəyir, aşağı enir. */
function biteCycle(ph) {
  return ph < 0.3 ? ease(ph / 0.3) : ph < 0.6 ? 1 : 1 - ease((ph - 0.6) / 0.3);
}
function eatPose(t) {
  if (!eating) return;
  const now = nowS();
  const hand = avatar.userData.hands[1];
  if (now > eating.until) {
    hand.remove(eating.item);
    eating.item.traverse((o) => o.geometry && o.geometry.dispose());
    eating = null;
    relaxAvatar(avatar);
    avatar.userData.arms[1].rotation.x = 0;
    resetWave(avatar);
    setMouth(avatar, 0);
    return;
  }
  const el = now - eating.start;
  const cyc = Math.floor(el / 2);
  const ph = (el % 2) / 2;
  const k = biteCycle(ph);
  eatArm(avatar, k);
  const tea = eating.kind === 'tea';
  avatar.userData.head.rotation.x = tea ? -k * 0.25 : k * 0.08;
  if (eating.item.isGroup && tea) eating.item.rotation.x = k * 1.1; // fincanı əyib içir
  // Ağız: əl yaxınlaşanda açılır, sonra çeynəyir
  if (ph > 0.25 && ph < 0.35) setMouth(avatar, 0.9);
  else if (ph >= 0.35 && ph < 0.95 && !tea) setMouth(avatar, Math.abs(Math.sin(now * 13)) * 0.45);
  else setMouth(avatar, 0);
  if (ph > 0.3 && eating.lastCycle !== cyc) {
    eating.lastCycle = cyc;
    eating.bites++;
    if (tea) sfx.sip();
    else if (eating.kind === 'apple') {
      sfx.crunch();
      eating.item.scale.multiplyScalar(0.85);
    } else {
      sfx.chew();
      if (eating.item.userData.food) eating.item.userData.food.visible = false;
    }
  }
  if (ph < 0.1 && eating.item.userData.food) eating.item.userData.food.visible = true; // qaşığı yenə doldur
}

$('bellBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  if (lesson) return;
  if (bellState.active) goToRoom(curLesson() && curLesson().pe ? 'futbol' : homeRoom.def.id);
  else ringBell();
});
$('bellGo').addEventListener('click', (e) => {
  e.stopPropagation();
  const to = $('bellGo').dataset.to;
  $('bellGo').dataset.to = '';
  if (to) {
    goToRoom(to);
    $('bellGo').style.display = 'none';
  } else goToRoom(curLesson() && curLesson().pe ? 'futbol' : homeRoom.def.id);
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
  if (isClassroom(currentRoom)) return approachClassroomSeat(currentRoom, true);
  path = [];
  const seat = nearbySeat();
  const classroom = currentRoom && !currentRoom.kind && !currentRoom.def.canteen && seat && inRoom(currentRoom)(seat) ? currentRoom : null;
  sitting = { seat, back: avatar.position.clone(), classroom, bagDelay: 0.28 };
  if (seat) {
    avatar.position.set(seat.x, curFloor * school.FH, seat.z);
    if (classroom) avatar.rotation.y = classroom.side * Math.PI / 2;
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
  relaxAvatar(avatar);
  for (const c of avatar.children) if (c.userData.baseY !== undefined) c.position.y = c.userData.baseY;
}
function sitPose(a) {
  const u = a.userData;
  if (standAnswer && lesson && !sitting?.classroom) {
    // Cavab verərkən ayağa qalxır
    for (const c of a.children) if (c.userData.baseY !== undefined) c.position.y = c.userData.baseY;
    u.drop = 0;
    u.legs.forEach((l) => (l.rotation.x = 0));
    u.knees.forEach((k) => (k.rotation.x = 0));
    u.arms.forEach((ar) => (ar.rotation.x = -0.15));
    u.elbows.forEach((e) => (e.rotation.x = -0.3));
    return;
  }
  if (nowS() < writeUntil) {
    for (const c of a.children) {
      if (c.userData.baseY === undefined) c.userData.baseY = c.position.y;
      c.position.y = c.userData.baseY - 0.25;
    }
    u.legs.forEach((l) => (l.rotation.x = -1.45));
    u.knees.forEach((k) => (k.rotation.x = 1.45));
    writePose(a, nowS(), true);
    return;
  }
  u.head.rotation.x = 0;
  // Bütün bədəni aşağı sal, ayaqları irəli uzat
  const drop = sitting.seat ? 0.25 : 0.6;
  for (const c of a.children) {
    if (c.userData.baseY === undefined) c.userData.baseY = c.position.y;
    c.position.y = c.userData.baseY - drop;
  }
  u.legs.forEach((l) => (l.rotation.x = -1.45));
  u.knees.forEach((k) => (k.rotation.x = sitting.seat ? 1.45 : 0.1));
  u.arms.forEach((ar) => (ar.rotation.x = -0.4));
  u.elbows.forEach((e) => (e.rotation.x = -0.6));
}
function holdPose(a) {
  // Əşya ovucda, qol dirsəkdən bükülüb irəli
  a.userData.arms[1].rotation.x = -0.55;
  a.userData.elbows[1].rotation.x = -0.9;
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
  const hand = avatar.userData.hands[1];
  hand.attach(o);
  o.position.set(0, -0.1 - (o.userData.pick.r || 0.1), 0.06);
  held = o;
  const sp = o.userData.pick.sport;
  bubble(sp === 'basketbol' ? '🏀 Top səndədir! Səbətə tərəf get və "Səbətə at" bas.' : sport && sp === sport.kind ? `${SPORT[sp].icon} Top səndədir! "Servis" bas${sp === 'voleybol' ? ' və ya "Çilə"' : ''}.` : `✋ ${o.userData.pick.name} səndədir! "At" düyməsi ilə at.`);
  send({ type: 'action', action: 'grab' });
}
function drop(throwIt) {
  const o = held;
  if (!o) return;
  const sp = o.userData.pick.sport;
  if (throwIt && sp === 'basketbol') {
    held = null;
    relaxAvatar(avatar);
    if (throwToHoop(o)) return;
    held = o;
  }
  if (throwIt && sport && sp === sport.kind && sportServe()) return;
  held = null;
  avatar.userData.arms[1].rotation.x = 0;
  avatar.userData.elbows[1].rotation.x = 0;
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
// ---------- İdman: basketbolda səbətə atmaq, voleybol və tennis oyunu ----------
const GRAV = 9.8;
/** Top A nöqtəsindən B-yə T saniyəyə çatsın deyə sürət. */
function launchVel(a, b, T) {
  return new THREE.Vector3((b.x - a.x) / T, (b.y - a.y) / T + 0.5 * GRAV * T, (b.z - a.z) / T);
}
/** Basketbol: topu ən yaxın səbətə tullayır (yaxından daha dəqiq). */
function throwToHoop(o) {
  const p = avatar.position;
  let best = null;
  let bd = 11;
  for (const h of school.hoops) {
    const d = Math.hypot(h.x - p.x, h.z - p.z);
    if (d < bd) {
      bd = d;
      best = h;
    }
  }
  if (!best) return false;
  avatar.rotation.y = Math.atan2(best.x - p.x, best.z - p.z);
  const from = worldPos(o);
  const err = bd < 3 ? 0.08 : Math.min(0.5, bd * 0.045);
  const ang = Math.random() * Math.PI * 2;
  const r = Math.random() * err;
  const to = new THREE.Vector3(best.x + Math.cos(ang) * r, best.y + 0.05, best.z + Math.sin(ang) * r);
  school.group.attach(o);
  // Hündür qövs: top səbətdən ~1 m yuxarı qalxıb yuxarıdan düşür
  const apex = Math.max(to.y, from.y) + 1.0;
  const tUp = Math.sqrt((2 * (apex - from.y)) / GRAV);
  const tDown = Math.sqrt((2 * (apex - to.y)) / GRAV);
  o.userData.vel = launchVel(from, to, tUp + tDown);
  flying.add(o);
  throwUntil = nowS() + 0.5;
  bubble(bd < 3 ? '🏀 Yaxından atdın!' : '🏀 Uzaqdan atdın!');
  send({ type: 'action', action: 'throw' });
  return true;
}
let throwUntil = 0;

/** Raketka: tutacaq, çənbər, tor. */
function makeRacket() {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 8), new THREE.MeshStandardMaterial({ color: '#263238' }));
  handle.position.y = -0.1;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 6, 20), new THREE.MeshStandardMaterial({ color: '#E53935' }));
  ring.scale.set(1, 1.3, 1);
  ring.position.y = -0.37;
  ring.rotation.y = Math.PI / 2;
  const net = new THREE.Mesh(new THREE.CircleGeometry(0.115, 16), new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  net.scale.set(1, 1.3, 1);
  net.position.y = -0.37;
  net.rotation.y = Math.PI / 2;
  g.add(handle, ring, net);
  return g;
}

let sport = null; // { court, kind, ball, opp, state, ... }
const SPORT = {
  voleybol: { hitY: 2.0, netH: 2.4, T: 1.6, reach: 1.7, icon: '🏐', win: 5 },
  tennis: { hitY: 0.9, netH: 0.95, T: 1.05, reach: 1.8, icon: '🎾', win: 5 },
};
function sportCourt(kind) {
  return school.courts.find((c) => c.def.id === kind);
}
function startSport(kind) {
  const court = sportCourt(kind);
  if (!court || !court.geo) return;
  const ball = school.pickables.find((o) => o.userData.pick.sport === kind);
  if (!ball) return;
  const look = { ...mateLooks[kind === 'tennis' ? 3 : 0] };
  delete look.bag;
  const opp = buildAvatar(look);
  school.group.add(opp);
  const { cx, cz, d } = court.geo;
  const pSide = Math.sign(avatar.position.z - cz) || 1;
  opp.position.set(cx, 0, cz - pSide * d * 0.3);
  opp.rotation.y = pSide > 0 ? 0 : Math.PI;
  let racket = null;
  let oppRacket = null;
  if (kind === 'tennis') {
    racket = makeRacket();
    avatar.userData.hands[1].add(racket);
    oppRacket = makeRacket();
    opp.userData.hands[1].add(oppRacket);
  }
  const score = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
  score.position.set(cx, SPORT[kind].netH + 1.4, cz);
  scene.add(score);
  sport = { kind, court, ball, opp, racket, oppRacket, score, me: 0, them: 0, state: 'idle', pSide, v: new THREE.Vector3(), t: 0, bounced: 0, juggle: 0, swingT: 0, oppSwingT: 0, oppGo: null };
  setSportScore();
  bubble(kind === 'tennis' ? '🎾 Raketka əlindədir! Topu götür və "Servis" bas.' : '🏐 Topu götür: "Servis" ilə oyna, "Çilə" ilə topu havada saxla.');
}
function stopSport() {
  if (!sport) return;
  const s = sport;
  if (s.racket) s.racket.removeFromParent();
  s.opp.removeFromParent();
  s.score.removeFromParent();
  if (s.state !== 'idle' && s.ball.parent) {
    // Top yerə düşür, yenə götürmək olar
    s.ball.userData.vel = s.v.clone();
    flying.add(s.ball);
  }
  sport = null;
  $('actHit').style.display = 'none';
}
function setSportScore() {
  const s = sport;
  setChatText(s.score, `${SPORT[s.kind].icon} Sən ${s.me} : ${s.them} ${s.kind === 'tennis' ? 'Tural' : 'Ləman'}`, '#FFFDE7', 4.6);
}
/** Topu uçur: from → to, T saniyə; torun üstündən keçənə qədər T artır. */
function sportFly(from, to, T, netH) {
  const s = sport;
  const cz = s.court.geo.cz;
  let v = launchVel(from, to, T);
  for (let k = 0; k < 8; k++) {
    if ((from.z - cz) * (to.z - cz) >= 0 || Math.abs(v.z) < 0.01) break;
    const tc = (cz - from.z) / v.z;
    const yc = from.y + v.y * tc - 0.5 * GRAV * tc * tc;
    if (yc > netH + 0.3) break;
    T += 0.15;
    v = launchVel(from, to, T);
  }
  s.ball.position.copy(from);
  s.v.copy(v);
  s.bounced = 0;
  return T;
}
/** Rəqibin yarısında təsadüfi nöqtə (və ya oyunçunun yanında). */
function sportTarget(toPlayer) {
  const s = sport;
  const { cx, cz, w, d } = s.court.geo;
  const conf = SPORT[s.kind];
  const side = toPlayer ? s.pSide : -s.pSide;
  if (toPlayer) {
    const p = avatar.position;
    const x = THREE.MathUtils.clamp(p.x + (Math.random() - 0.5) * 3, cx - w / 2 + 1, cx + w / 2 - 1);
    const z = THREE.MathUtils.clamp(p.z + (Math.random() - 0.5) * 3, Math.min(cz + side * 1.5, cz + side * (d / 2 - 1)), Math.max(cz + side * 1.5, cz + side * (d / 2 - 1)));
    return new THREE.Vector3(x, s.kind === 'tennis' ? 0.08 : conf.hitY - 0.3, z);
  }
  const x = cx + (Math.random() - 0.5) * (w - 3);
  const z = cz + side * (2 + Math.random() * (d / 2 - 4));
  return new THREE.Vector3(x, s.kind === 'tennis' ? 0.08 : conf.hitY, z);
}
/** Oyunçu topu vurur: servis, qaytarma və ya çiləmə. */
function sportHit() {
  const s = sport;
  if (!s) return;
  const conf = SPORT[s.kind];
  const b = s.ball.position;
  const p = avatar.position;
  const near = Math.hypot(b.x - p.x, b.z - p.z) < conf.reach && b.y < conf.hitY + 1.2;
  s.swingT = nowS() + 0.35;
  if (s.state === 'juggle') {
    if (!near || b.y > 2.2) return;
    s.juggle++;
    sfx.door();
    s.ball.position.set(p.x, Math.max(b.y, 1.2), p.z);
    s.v.set((Math.random() - 0.5) * 0.4, 5.2, (Math.random() - 0.5) * 0.4);
    bubble(`🏐 Çilədin: ${s.juggle}`);
    return;
  }
  if (s.state !== 'incoming') return;
  const ready = s.kind === 'tennis' ? s.bounced === 1 : s.v.y < 0;
  if (!near || !ready) {
    if (nowS() > (s.waitMsg || 0)) bubble('⏳ Gözlə, top yaxınlaşsın!');
    s.waitMsg = nowS() + 3;
    return;
  }
  sfx.door();
  const to = sportTarget(false);
  const from = new THREE.Vector3(b.x, Math.max(b.y, 0.5), b.z);
  s.T = sportFly(from, to, conf.T * (s.kind === 'tennis' ? 1 : 1), conf.netH);
  s.t = 0;
  s.state = 'outgoing';
  s.oppGo = oppSpot(to);
  avatar.rotation.y = s.pSide > 0 ? Math.PI : 0;
}
/** Rəqibin topu qarşılayacağı yer. */
function oppSpot(to) {
  const s = sport;
  if (s.kind !== 'tennis') return new THREE.Vector3(to.x, 0, to.z);
  // Tennisdə top yerə dəyib qalxanda vurulur: bir az arxada dayanır
  return new THREE.Vector3(to.x + s.v.x * 0.35, 0, to.z + s.v.z * 0.35);
}
function sportServe() {
  const s = sport;
  if (!s || held !== s.ball) return false;
  const conf = SPORT[s.kind];
  held = null;
  relaxAvatar(avatar);
  school.group.attach(s.ball);
  const p = avatar.position;
  const from = new THREE.Vector3(p.x, conf.hitY + 0.4, p.z);
  const to = sportTarget(false);
  s.T = sportFly(from, to, conf.T + 0.2, conf.netH);
  s.t = 0;
  s.state = 'outgoing';
  s.oppGo = oppSpot(to);
  s.swingT = nowS() + 0.35;
  sfx.door();
  bubble(`${conf.icon} Servis!`);
  return true;
}
function sportJuggle() {
  const s = sport;
  if (!s || held !== s.ball || s.kind !== 'voleybol') return;
  held = null;
  relaxAvatar(avatar);
  school.group.attach(s.ball);
  s.ball.position.set(avatar.position.x, 1.3, avatar.position.z);
  s.v.set(0, 5.2, 0);
  s.state = 'juggle';
  s.juggle = 0;
  s.swingT = nowS() + 0.35;
  sfx.door();
}
function sportPoint(mine) {
  const s = sport;
  if (mine) s.me++;
  else s.them++;
  setSportScore();
  s.state = 'idle';
  s.ball.userData.vel = s.v.clone().multiplyScalar(0.3);
  flying.add(s.ball);
  if (mine) {
    bubble(`⭐ Xal qazandın! ${s.me} : ${s.them}`);
    send({ type: 'point' });
  } else bubble(`😮 Top düşdü. ${s.me} : ${s.them}. Topu götür, yenə servis et!`);
  // Top bir azdan yenə uşağın əlinə qayıdır: servis etmək asandır
  gameDelay(() => {
    if (sport !== s || held || s.state !== 'idle') return;
    flying.delete(s.ball);
    avatar.userData.hands[1].attach(s.ball);
    s.ball.position.set(0, -0.1 - s.ball.userData.pick.r, 0.06);
    held = s.ball;
    bubble(`${SPORT[s.kind].icon} Top səndədir. "Servis" bas!`);
  }, 1600);
  const win = SPORT[s.kind].win;
  if (s.me >= win || s.them >= win) {
    bubble(s.me > s.them ? `🏆 Qalib gəldin! ${s.me} : ${s.them}` : `👏 Yaxşı oyun idi! ${s.me} : ${s.them}. Yenə oynayaq!`);
    s.me = 0;
    s.them = 0;
    gameDelay(() => sport && setSportScore(), 2500);
  }
}
function updateSport(dt, t, mv) {
  // Meydançaya girəndə/çıxanda oyun başlayır/bitir
  const inCourt = currentRoom && currentRoom.kind === 'court' && SPORT[currentRoom.def.id] ? currentRoom.def.id : null;
  if (sport && sport.kind !== inCourt) {
    // Meydançanın kənarına çıxanda dərhal bitmir, 4 metrdən uzaqda bitir
    const bb = sport.court.bounds;
    const p = avatar.position;
    if (p.x < bb.minX - 4 || p.x > bb.maxX + 4 || p.z < bb.minZ - 4 || p.z > bb.maxZ + 4 || curFloor !== 0) stopSport();
  }
  if (!sport && inCourt) startSport(inCourt);
  // Basketbol atışı: qollar yuxarı
  if (nowS() < throwUntil) {
    avatar.userData.arms.forEach((a) => (a.rotation.x = -2.6));
  }
  if (!sport) return;
  const s = sport;
  const conf = SPORT[s.kind];
  const ball = s.ball;
  const opp = s.opp;
  const ou = opp.userData;
  // Rəqib: topa tərəf qaçır
  let oSpeed = 0;
  if (s.oppGo) {
    const dx = s.oppGo.x - opp.position.x;
    const dz = s.oppGo.z - opp.position.z;
    const dd = Math.hypot(dx, dz);
    if (dd > 0.1) {
      const st = Math.min(dd, 4.5 * dt);
      opp.position.x += (dx / dd) * st;
      opp.position.z += (dz / dd) * st;
      oSpeed = 1.5;
    }
  }
  opp.rotation.y = s.pSide > 0 ? 0 : Math.PI;
  animateAvatar(opp, dt, oSpeed, t);
  if (t < s.oppSwingT) swingPose(opp, s.kind, s.oppSwingT - t);
  if (t < s.swingT) swingPose(avatar, s.kind, s.swingT - t);
  // "Vur" düyməsi
  const flyingBall = s.state === 'incoming' || s.state === 'juggle';
  $('actHit').style.display = flyingBall ? 'flex' : 'none';
  if (s.state === 'idle') return;
  // Top uçur
  s.t += dt;
  s.v.y -= GRAV * dt;
  ball.position.addScaledVector(s.v, dt);
  ball.rotation.x += dt * 8;
  const r = ball.userData.pick.r;
  if (ball.position.y < r) {
    ball.position.y = r;
    if (s.kind === 'tennis' && s.bounced === 0 && s.state !== 'juggle') {
      s.bounced = 1;
      s.v.y = Math.abs(s.v.y) * 0.72;
      s.v.x *= 0.85;
      s.v.z *= 0.85;
      sfx.pen();
    } else {
      // Top yerə düşdü
      if (s.state === 'juggle') {
        bubble(`🏐 Topu ${s.juggle} dəfə çilədin!`);
        s.state = 'idle';
        ball.userData.vel = new THREE.Vector3();
        flying.add(ball);
      } else sportPoint(s.state === 'outgoing' || s.state === 'missed');
      return;
    }
  }
  if (s.state === 'outgoing') {
    // Rəqib qarşılayır
    const ready = s.kind === 'tennis' ? s.bounced === 1 && s.v.y < 0.5 : s.v.y < 0 && ball.position.y < conf.hitY + 0.3;
    const d = Math.hypot(ball.position.x - opp.position.x, ball.position.z - opp.position.z);
    if (ready && d < 1.3) {
      if (Math.random() < 0.18) {
        // Rəqib səhv etdi: top keçir
        s.state = 'missed';
        return;
      }
      s.oppSwingT = t + 0.35;
      sfx.door();
      const to = sportTarget(true);
      s.T = sportFly(ball.position.clone(), to, conf.T + 0.25, conf.netH);
      s.t = 0;
      s.state = 'incoming';
      s.oppGo = null;
      s.aim = s.kind === 'tennis' ? new THREE.Vector3(to.x + s.v.x * 0.35, 0, to.z + s.v.z * 0.35) : to.clone();
      const g = s.court.geo;
      s.aim.x = THREE.MathUtils.clamp(s.aim.x, g.cx - g.w / 2 + 0.5, g.cx + g.w / 2 - 0.5);
      s.aim.z = THREE.MathUtils.clamp(s.aim.z, g.cz - g.d / 2 + 0.5, g.cz + g.d / 2 - 0.5);
    }
  } else if (s.state === 'incoming') {
    // Joystik toxunulmayıbsa, uşaq özü topa tərəf yeriyir
    if (mv.mag < 0.1 && s.aim) {
      const dx = s.aim.x - avatar.position.x;
      const dz = s.aim.z - avatar.position.z;
      const dd = Math.hypot(dx, dz);
      if (dd > 0.5) {
        const st = Math.min(dd - 0.5, 3.2 * dt);
        avatar.position.x += (dx / dd) * st;
        avatar.position.z += (dz / dd) * st;
      }
    }
  }
  // Meydançadan çox uzağa getdi
  const { cx, cz, w, d } = s.court.geo;
  if (Math.abs(ball.position.x - cx) > w / 2 + 6 || Math.abs(ball.position.z - cz) > d / 2 + 6) sportPoint(s.state === 'outgoing' || s.state === 'missed');
}
/** Vuruş hərəkəti: voleybolda iki əl yuxarı, tennisdə raketka ilə yelləmə. */
function swingPose(a, kind, left) {
  const u = a.userData;
  const k = 1 - left / 0.35;
  if (kind === 'tennis') {
    u.arms[1].rotation.x = -1.2;
    u.arms[1].rotation.y = 1.3 - k * 2.6;
    u.elbows[1].rotation.x = -0.3;
  } else {
    u.arms.forEach((ar) => (ar.rotation.x = -2.9 + k * 0.4));
    u.elbows.forEach((e) => (e.rotation.x = 0));
  }
}

// Şkaflar: yaxınlaşanda aç/bağla, əldəki əşyanı içinə qoy
function nearbyLocker() {
  const f = school.floors[curFloor];
  if (!f || !f.lockers || !avatar) return null;
  const p = avatar.position;
  let best = null;
  let bd = 1.1;
  for (const l of f.lockers) {
    const d = Math.hypot(l.userData.locker.x - p.x, l.userData.locker.z - p.z);
    if (d < bd) {
      bd = d;
      best = l;
    }
  }
  return best;
}
function useLocker() {
  const l = nearbyLocker();
  if (!l) return;
  const u = l.userData.locker;
  if (u.open && held) {
    const o = held;
    held = null;
    avatar.userData.arms[1].rotation.x = 0;
    avatar.userData.elbows[1].rotation.x = 0;
    school.floors[curFloor].group.attach(o);
    o.position.copy(u.item);
    o.position.y = 0.55 + (o.userData.pick.r || 0.1);
    flying.delete(o);
    sfx.paper();
    bubble(`🗄️ ${o.userData.pick.name} şkafa qoyuldu`);
    send({ type: 'action', action: 'drop' });
    return;
  }
  u.open = !u.open;
  sfx.door();
  avatar.rotation.y = Math.atan2(u.x + u.side * 0.5 - avatar.position.x, u.z - avatar.position.z);
  bubble(u.open ? (held ? '🗄️ Şkaf açıqdır. Əşyanı qoymaq üçün yenə bas' : '🗄️ Şkaf açıldı') : '🗄️ Şkaf bağlandı');
}
function updateLockers(dt) {
  const f = school.floors[curFloor];
  if (!f || !f.lockers) return;
  for (const l of f.lockers) {
    const u = l.userData.locker;
    const target = u.open ? -u.side * 1.9 : 0;
    l.rotation.y += (target - l.rotation.y) * Math.min(1, dt * 8);
  }
}
// Düymələr: vəziyyətə görə yazısı dəyişir
let actState = '';
function updateActions() {
  const near = !held && nearbyPickable();
  const lk = nearbyLocker();
  const lo = lk ? (lk.userData.locker.open ? (held ? 'put' : 'close') : 'open') : '';
  const st = `${running}|${!!sitting}|${!!held}|${!!near}|${lo}|${!!sport}|${held && held.userData.pick ? held.userData.pick.sport : ''}`;
  if (st === actState) return;
  actState = st;
  $('actRun').classList.toggle('on', running);
  $('actSit').classList.toggle('on', !!sitting);
  $('actSit').innerHTML = sitting ? '🧍<small>Qalx</small>' : '🪑<small>Otur</small>';
  $('actGrab').innerHTML = held ? '⬇️<small>Qoy</small>' : '✋<small>Götür</small>';
  $('actGrab').classList.toggle('hint', !!near);
  $('actThrow').style.display = held ? 'flex' : 'none';
  const hs = held && held.userData.pick.sport;
  $('actThrow').innerHTML = hs === 'basketbol' ? '🏀<small>Səbətə at</small>' : sport && hs === sport.kind ? `${SPORT[hs].icon}<small>Servis</small>` : '🤾<small>At</small>';
  $('actJuggle').style.display = sport && sport.kind === 'voleybol' && held === sport.ball ? 'flex' : 'none';
  $('actLocker').style.display = lo ? 'flex' : 'none';
  $('actLocker').innerHTML = lo === 'put' ? '📥<small>Şkafa qoy</small>' : lo === 'close' ? '🗄️<small>Bağla</small>' : '🗄️<small>Aç</small>';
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
onAct('actLocker', useLocker);
onAct('actHit', sportHit);
onAct('actJuggle', sportJuggle);
onAct('actWave', () => {
  waveUntil = schoolTime() / 1000 + 1.6;
  send({ type: 'action', action: 'wave' });
});

// Uzaqdakı müəllim və şagirdləri çəkmə (zəif cihazlar üçün)
let cullTick = 0;
function cullFar() {
  if (++cullTick % 10) return;
  const p = avatar.position;
  const lim = low ? 14 : 22;
  for (const r of school.floors[curFloor].rooms) {
    r.teacher.visible = (!classFrame || r === classFrame) && Math.hypot(r.teacher.position.x - p.x, r.teacher.position.z - p.z) < lim;
  }
  for (const n of school.npcs) n.visible = !classFrame && curFloor === 0 && Math.hypot(n.position.x - p.x, n.position.z - p.z) < (low ? 30 : 60);
  for (const n of school.walkers || []) n.visible = !classFrame && n.userData.floor === curFloor && Math.hypot(n.position.x - p.x, n.position.z - p.z) < lim;
}

// ---------- Avtomatik yol: hər hansı otağa və ya həyətə ----------
function routeTo(target, targetRoom) {
  cancelDeskWalk();
  const pts = [];
  const p = avatar.position;
  const here0 = roomAt(p.x, p.z);
  const here = here0 && here0.kind !== 'house' ? here0 : null;
  const outside = p.z > LAYOUT.front - 0.2;
  // Evdən və ya küçədən: qapıdan çıx, zebradan keç, darvazadan gir
  if (curFloor === 0 && inHouse(p.x, p.z)) pts.push(V(0, 72), V(0, 68.6));
  if (curFloor === 0 && (p.z > 60.3 || pts.length)) pts.push(V(0, 61.5), V(0, 58.5));
  if (here?.door && here.corridor && here !== targetRoom) {
    if (sitting?.classroom) pts.push(V(sitting.back.x, here.zc));
    pts.push(here.door.clone().setX(here.door.x * 0.6), here.corridor.clone());
  }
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
    if (currentRoom === r && !r.def.canteen) pendingClassroom = r;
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
  delayedSteps.delete(bubbleTimer);
  bubbleTimer = gameDelay(() => (b.style.display = 'none'), 3200);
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
  if (paused || (lesson && !lesson.pe)) return;
  if (seatWalk) cancelDeskWalk();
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
joy.addEventListener('lostpointercapture', joyEnd);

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
    a.pinched = b.pinched = true;
    pinchDist = classFrame ? roomScale : cam.wantDist;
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
    if (classFrame) roomScale = THREE.MathUtils.clamp(pinchDist*d/Math.max(20,pinchStart),0.77,3.3);
    else cam.wantDist = THREE.MathUtils.clamp(pinchDist * (pinchStart / Math.max(20, d)), 1.4, 16);
  } else {
    cam.yaw -= dx * 0.008;
    cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * 0.005, 0.12, 1.25);
  }
  cam.lastManual = schoolTime() / 1000;
});
const ptrUp = (e) => {
  const p = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  if (!p || mode !== 'school') return;
  const moved = Math.hypot(e.clientX - p.sx, e.clientY - p.sy);
  if (!p.pinched && moved < 12 && performance.now() - p.t < 350 && pointers.size === 0) tap(e.clientX, e.clientY);
};
canvas.addEventListener('pointerup', ptrUp);
canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
canvas.addEventListener('wheel', (e) => {
  if (classFrame) zoomBy(Math.exp(e.deltaY*0.001));
  else cam.wantDist = THREE.MathUtils.clamp(cam.wantDist + e.deltaY * 0.01, 1.4, 16);
});

/** Toxunulan yerə get; qapıya/otağa/lövhəyə toxunanda həmin otağa gir. */
function tap(cx, cy) {
  if (paused || (lesson && !lesson.pe)) return;
  if (seatWalk) cancelDeskWalk();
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
  if (classFrame) { roomScale = THREE.MathUtils.clamp(roomScale/k,0.77,3.3); return; }
  cam.wantDist = THREE.MathUtils.clamp(cam.wantDist * k, 1.4, 16);
  cam.lastManual = schoolTime() / 1000;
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
  if (!avatar) return null;
  const p = sitting?.classroom ? sitting.back : avatar.position;
  return { x: p.x, z: p.z, ry: avatar.rotation.y, f: curFloor };
}

// ================= Əsas dövr =================
let last = performance.now();
// Friends are opt-in. Flutter owns the device credentials, not this page.
const friends = (() => {
  const button = document.createElement('button');
  button.className = 'pill';
  button.id = 'schoolFriends';
  button.textContent = 'Dostlar';
  $('hud').insertBefore(button, $('stars'));
  const panel = document.createElement('div');
  panel.id = 'schoolCircle';
  panel.hidden = true;
  panel.innerHTML = `<style>
  #schoolFriends{border:0;pointer-events:auto;background:#00695c;color:white;font-size:16px;min-height:46px;padding:8px 14px}
  #schoolCircle{position:fixed;inset:0;z-index:65;background:#10283e99;color:#17364b;touch-action:pan-y;overflow:auto;padding:10px;box-sizing:border-box}
  #schoolCircle *{box-sizing:border-box;touch-action:pan-y}
  #schoolCircle section{margin:0 auto;max-width:525px;padding:16px;border-radius:23px;background:#f5fbfa;box-shadow:0 12px 36px #0e304544;font-size:15px}
  #schoolCircle header,#schoolCircle form,#schoolCircle .peer{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  #schoolCircle header{justify-content:space-between;font-size:22px;font-weight:800}
  #schoolCircle p{margin:7px 0;line-height:1.4}
  #schoolCircle button{background:#007365;color:white;border:0;border-radius:13px;min-height:42px;padding:9px 14px;font:inherit;font-weight:700;touch-action:manipulation}
  #schoolCircle button.secondary{color:#24516a;background:#e0edf1}
  #schoolCircle button.block{color:#9c3431;background:#ffede7}
  #schoolCircle input{user-select:text;-webkit-user-select:text;border:2px solid #91c7be;padding:10px;border-radius:12px;font:inherit;font-size:16px;min-width:0;flex:1}
  #schoolCircle .peer{background:#fff;margin:7px 0;border-radius:15px;padding:9px;border:1px solid #cee5df}
  #schoolCircle .peer span{flex:1;min-width:100px;overflow-wrap:anywhere;font-weight:700}
  #circleMe{font-weight:800;color:#035f54;user-select:text;-webkit-user-select:text}
  #circleStatus{color:#853e22;font-weight:600}
  @media(max-width:580px){#hud #name{max-width:23vw;font-size:15px;padding:9px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#schoolFriends,#hud #stars{font-size:14px;padding:7px 10px}}
  </style><section role="dialog" aria-label="Dostlar"><header>Dostlar<button class="secondary" id="circleClose" aria-label="Bağla">✕</button></header>
  <p id="circleMe"></p><p id="circleHint"></p>
  <form id="circleForm"><input id="circleText" aria-label="İstifadəçi adı və ya kod" autocomplete="off" maxlength="18" autocapitalize="off" spellcheck="false" required><button id="circleAction">Tap</button></form>
  <p id="circleStatus" role="status"></p><div id="circleMatch"></div><div id="circlePeople"></div>
  <button class="secondary" id="circleMode">Oflayn görün</button></section>`;
  document.body.appendChild(panel);
  const field = $('circleText');
  const notice = $('circleStatus');
  const list = $('circlePeople');
  const match = $('circleMatch');
  const errors = { network: 'Bağlantı alınmadı. İnterneti yoxla.', nickname: 'Hərflə başla. 3–18 hərf, rəqəm və ya _ yaz.', taken: 'Bu ad tutulub. Başqa ad seç.', missing: 'Tapılmadı. Adı və ya kodu yoxla.', self: 'Bu sənin öz profilindir.', exists: 'Artıq siyahındadır.', full: 'Dost siyahısı doludur.', limit: 'Bir az gözlə və yenidən yoxla.', invalid: 'Əməliyyat alınmadı.' };
  let state = 'loading', people = [], seq = 0, active = null, queued = null, timer, watch, stamp = 0;
  let drawn = '', known = new Set(), lastSound = 0, nearby = [];
  const models = new Map();
  function showState() {
    const ready = state === 'ready';
    $('circleForm').style.display = ready || state === 'register' ? 'flex' : 'none';
    $('circleMode').hidden = !(ready || state === 'hidden' || state === 'retry');
    $('circleMode').textContent = ready ? 'Oflayn görün' : state === 'retry' ? 'Yenidən yoxla' : 'Onlayn ol';
    $('circleAction').textContent = ready ? 'Tap' : 'Qoşul';
    field.placeholder = ready ? 'İstifadəçi adı və ya kod' : 'Ləqəb seç, məsələn Ulduz_7';
    $('circleHint').textContent = ready ? 'Dostunun adını və ya 8 rəqəmli kodunu yaz. Tap → Dəvət et. Dostun qəbul edəndə eyni otaqda bir-birinizi görə bilərsiniz.' : state === 'register' ? 'Əsl adını yazma. Dostların səni ləqəb və ya kodla tapa bilər. Onlayn olanda dostların məktəbdəki avatarını görəcək.' : state === 'hidden' ? 'Oflayn görünürsən.' : state === 'loading' ? 'Yoxlanılır…' : '';
    if (!ready) {
      $('circleMe').textContent = '';
      list.textContent = match.textContent = drawn = '';
      button.textContent = 'Dostlar';
      people = nearby = [];
      hideModels();
    }
  }
  function row(parent, nick, label, actions) {
    const item = document.createElement('div');
    item.className = 'peer';
    const title = document.createElement('span');
    title.textContent = nick + (label ? ' · ' + label : '');
    item.appendChild(title);
    for (const [action, caption, style] of actions) {
      const el = document.createElement('button');
      el.className = style || '';
      el.textContent = caption;
      el.onclick = () => request(action, nick);
      item.appendChild(el);
    }
    parent.appendChild(item);
  }
  function locationOf(p) {
    if (!p?.pose) return '';
    const {x,z,f} = p.pose;
    const room = school.floors[f]?.rooms.find(r => inRoom(r)({x,z}));
    const area = room?.def.title || (f === 0 && z > LAYOUT.front ? 'Həyət' : 'Dəhliz');
    return 'Mərtəbə ' + (f+1) + ' · ' + area;
  }
  function display(data) {
    state = 'ready';
    showState();
    $('circleMe').textContent = '@' + data.nick + '  ·  Kodun ' + data.code;
    people = data.people;
    const d2 = p => (avatar.position.x-p.pose.x)**2 + (avatar.position.z-p.pose.z)**2;
    nearby = people.filter(p => p.online && p.pose).sort((a,b) => d2(a)-d2(b));
    stamp = Date.now();
    const incoming = people.filter(p => p.state === 'in');
    const newRequest = incoming.some(p => !known.has(p.nick));
    known = new Set(incoming.map(p => p.nick));
    const online = people.filter(p => p.state === 'friends' && p.online).length;
    button.textContent = 'Dostlar' + (incoming.length ? ' (' + incoming.length + ')' : online ? ' 🟢 ' + online : '');
    if (newRequest && !lesson && !paused && stamp - lastSound > 30000) {
      lastSound = stamp;
      send({ type: 'say', ids: ['friend_request'] });
    }
    const signature = JSON.stringify(people.map(p => [p.nick, p.state, p.online, locationOf(p)]));
    if (drawn === signature) return;
    drawn = signature;
    list.textContent = people.length ? '' : 'İlk dostunu istifadəçi adı və ya kodla tap.';
    const block = ['block', 'Blokla', 'block'];
    for (const kind of ['in','friends','out','blocked']) for (const p of people) {
      if (p.state !== kind) continue;
      if (kind === 'in') row(list,p.nick,'Dəvət', [['accept','Qəbul et'],['decline','Rədd et','secondary'],block]);
      if (kind === 'friends') row(list,p.nick, p.online ? '🟢 Onlayn' + (p.pose ? ' · ' + locationOf(p) : '') : 'Oflayn', [['remove','Sil','secondary'],block]);
      if (kind === 'out') row(list,p.nick,'Gözləyir', [['cancel','Ləğv et','secondary']]);
      if (kind === 'blocked') row(list,p.nick,'Bloklanıb', [['unblock','Blokdan çıxar','secondary']]);
    }
  }
  function schedule(delay) {
    clearTimeout(timer);
    if (state === 'ready' || state === 'retry') timer = setTimeout(() => request('sync'), delay);
  }
  function request(action, target = '') {
    if (mode !== 'school') return;
    if (active) {
      if (action !== 'sync') queued = [action, target];
      return;
    }
    if (action === 'sync' && (paused || document.hidden)) { schedule(2000); return; }
    clearTimeout(timer);
    if (action !== 'sync') notice.textContent = 'Gözlə…';
    const id = ++seq;
    active = { id, action };
    watch = setTimeout(() => result(id, {error:'network'}), 9500);
    const pose = { x: avatar.position.x, z: avatar.position.z, ry: avatar.rotation.y, f: curFloor, sit: !!sitting && !standAnswer };
    // Keep periodic packets out of the game's debug history.
    if (window.FlutterBridge) window.FlutterBridge.postMessage(JSON.stringify({type:'friends',request:id,action,target,pose}));
    else result(id, {error:'network'});
  }
  function result(id, data) {
    if (active?.id !== id || mode !== 'school') return;
    clearTimeout(watch);
    const { action } = active;
    active = null;
    if (action !== 'sync') match.textContent = '';
    if (action === 'offline' || data.error === 'hidden' || data.error === 'register') {
      state = data.error === 'register' ? 'register' : 'hidden';
      notice.textContent = field.value = '';
      showState();
    } else if (data.error || !data.people) {
      if (action === 'sync' || action === 'resume') { state = 'retry'; showState(); }
      notice.textContent = errors[data.error] || errors.network;
    } else {
      if (state !== 'ready' || action !== 'sync') notice.textContent = '';
      display(data);
      if (action === 'register' || action === 'invite') field.value = '';
      if (data.found) row(match, data.found, '', [['invite','Dəvət et']]);
      if (action === 'invite') notice.textContent = 'Dəvət göndərildi.';
    }
    if (queued) { const args = queued; queued = null; request(...args); return; }
    schedule(state === 'retry' ? 10000 : people.some(p => p.online) ? 1300 : panel.hidden ? 5400 : 2600);
  }
  button.onclick = () => {
    panel.hidden = false;
    if (state === 'ready' || state === 'retry') request('sync');
  };
  $('circleClose').onclick = () => { panel.hidden = true; field.blur(); };
  $('circleMode').onclick = () => request(state === 'ready' ? 'offline' : state === 'retry' ? 'sync' : 'resume');
  $('circleForm').onsubmit = e => {
    e.preventDefault();
    field.blur();
    if (field.value.trim()) request(state === 'register' ? 'register' : 'find', field.value.trim());
  };
  field.oninput = () => { match.textContent = notice.textContent = ''; };
  function hideModels() {
    for (const m of models.values()) m.body.visible = false;
  }
  function addPeer() {
    const body = buildAvatar(walkerLooks[models.size % walkerLooks.length]);
    const badge = new THREE.Sprite(new THREE.SpriteMaterial({ transparent:true }));
    badge.position.y = 2.12;
    badge.scale.set(1.52, 0.32, 1);
    body.add(badge);
    scene.add(body);
    body.visible = false;
    return { body, badge };
  }
  function stepFriends(dt, t) {
    if (state !== 'ready' || Date.now() - stamp > 9000) { hideModels(); return; }
    let slot = 0;
    for (const peer of nearby) {
      const p = peer.pose;
      if (peer.state !== 'friends' || !peer.online || !p || p.f !== curFloor) continue;
      const distance = Math.hypot(p.x-avatar.position.x,p.z-avatar.position.z);
      if (distance > 26) continue;
      if (!models.has(slot)) models.set(slot, addPeer());
      const m = models.get(slot++);
      const a = m.body;
      if (m.nick !== peer.nick) {
        m.nick = peer.nick;
        m.badge.material.map?.dispose();
        m.badge.material.map = labelTexture(peer.nick, { w:600, h:126, bg:'#00695C', fg:'#FFFFFF', font:45 });
        m.badge.material.needsUpdate = true;
        a.visible = false;
      }
      // Separate pupils who spawned at the same gate or chose the same desk.
      const x = p.x + (distance < 0.48 ? 0.86 : 0);
      const delta = Math.hypot(x-a.position.x, p.z-a.position.z);
      const blend = !a.visible || delta > 7 || p.sit ? 1 : 1 - Math.exp(-dt*4);
      a.position.set(a.position.x+(x-a.position.x)*blend,curFloor*school.FH,a.position.z+(p.z-a.position.z)*blend);
      a.rotation.y = p.ry;
      a.visible = true;
      const u = a.userData;
      if (p.sit && !u.sitting) mateSit(a);
      if (!p.sit && u.sitting) { mateStand(a); u.knees.forEach(k => k.rotation.x = 0); }
      if (u.bagG) u.bagG.visible = !p.sit;
      animateAvatar(a,dt,p.sit ? 0 : Math.min(1,delta*1.8),t);
      if (p.sit) {
        u.legs.forEach(l => l.rotation.x = -1.45);
        u.knees.forEach(k => k.rotation.x = 1.45);
      }
      if (slot >= (low ? 4 : 10)) break;
    }
    for (let i = slot; i < models.size; i++) models.get(i).body.visible = false;
  }
  function start() {
    clearTimeout(timer);
    clearTimeout(watch);
    active = queued = null;
    models.clear();
    known.clear();
    state = 'loading';
    panel.hidden = true;
    notice.textContent = field.value = '';
    showState();
    request('sync');
  }
  return { start, result, step:stepFriends };
})();

function loop(now) {
  requestAnimationFrame(loop);
  if (paused || document.hidden) { last = now; return; }
  const elapsed = Math.max(0,(now-last)/1000);
  if (low && elapsed < 0.030) return;
  last = now;
  const dt = Math.min(0.065,elapsed);
  watchFps(elapsed);
  tickDelays();
  step(dt, schoolTime() / 1000);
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
    friends.step(dt, t);
  }
}
requestAnimationFrame(loop);

// ================= Flutter-dən çağırılan API =================
window.game = {
  friendsResult: friends.result,
  showCreator,
  updateAvatar,
  enterSchool,
  setStars,
  setMusic: (v) => music.setEnabled(v),
  setVoice: (v) => { voiceOn = v; },
  sayDone,
  setDay: (d) => {
    nextDay = d;
  },
  pause: pauseSchool,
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
      if (paused) return;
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
    avatar: () => avatar,
    endLesson,
    goToRoom,
    houseAction,
    useLocker,
    sport: () => sport && { state: sport.state, me: sport.me, them: sport.them, bounced: sport.bounced, ball: sport.ball.position.toArray().map((v) => +v.toFixed(2)), opp: [sport.opp.position.x, sport.opp.position.z] },
    sportHit,
    sportJuggle,
    drop,
    grab,
    pointing: () => !!(homeRoom && homeRoom.pointUntil && nowS() < homeRoom.pointUntil),
    teacher: () => homeRoom && { x: homeRoom.teacher.position.x, z: homeRoom.teacher.position.z, r: homeRoom.teacher.rotation.y },
    lockers: () => school.floors[0].lockers.map((l) => ({ x: l.userData.locker.x, z: l.userData.locker.z, open: l.userData.locker.open })),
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
