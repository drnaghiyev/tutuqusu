import * as THREE from 'three';

// Personaj seçimləri. Flutter tərəfi də eyni açarları işlədir.
export const DEFAULT_AVATAR = {
  skin: '#F1C27D',
  hair: 'short',
  hairColor: '#3B2219',
  shirt: '#42A5F5',
  pants: '#37474F',
  shoes: '#EF5350',
  accessory: 'none',
};

const mat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.0, ...opts });

function hairMesh(style, color) {
  const g = new THREE.Group();
  const m = mat(color, { roughness: 0.9 });
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.315, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    m,
  );
  cap.rotation.x = -0.25;
  cap.position.set(0, 0.02, -0.02);
  if (style !== 'curly') g.add(cap);

  if (style === 'long') {
    const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.35, 8, 16), m);
    back.scale.set(1.1, 1, 0.55);
    back.position.set(0, -0.25, -0.15);
    g.add(back);
  } else if (style === 'ponytail') {
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), m);
    tail.position.set(0, 0.05, -0.36);
    const tail2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.2, 6, 12), m);
    tail2.position.set(0, -0.12, -0.42);
    tail2.rotation.x = 0.3;
    g.add(tail, tail2);
  } else if (style === 'buns') {
    for (const x of [-0.22, 0.22]) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), m);
      bun.position.set(x, 0.24, -0.05);
      g.add(bun);
    }
  } else if (style === 'curly') {
    const geo = new THREE.SphereGeometry(0.11, 12, 10);
    for (let i = 0; i < 26; i++) {
      const phi = Math.acos(1 - (i / 26) * 1.05);
      const theta = i * 2.4;
      const r = 0.3;
      const p = new THREE.Mesh(geo, m);
      p.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta) - 0.03,
      );
      if (p.position.z > 0.18 && p.position.y < 0.2) continue; // üzü açıq qalsın
      g.add(p);
    }
  } else if (style === 'spiky') {
    const geo = new THREE.ConeGeometry(0.07, 0.2, 8);
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Mesh(geo, m);
      const a = (i / 9) * Math.PI - Math.PI / 2;
      s.position.set(Math.sin(a) * 0.18, 0.3, Math.cos(a) * 0.05 - 0.05);
      s.rotation.z = -Math.sin(a) * 0.6;
      g.add(s);
    }
  }
  return g;
}

function accessoryMesh(kind, cfg) {
  const g = new THREE.Group();
  if (kind === 'glasses') {
    const m = mat('#263238');
    for (const x of [-0.11, 0.11]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 24), m);
      ring.position.set(x, 0.05, 0.285);
      g.add(ring);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.015, 0.015), m);
    bridge.position.set(0, 0.06, 0.29);
    g.add(bridge);
  } else if (kind === 'cap') {
    const m = mat(cfg.shoes);
    const top = new THREE.Mesh(
      new THREE.SphereGeometry(0.325, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
      m,
    );
    top.position.y = 0.04;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 24, 1, false, -Math.PI / 2, Math.PI), m);
    brim.position.set(0, 0.12, 0.22);
    brim.scale.z = 1.3;
    g.add(top, brim);
  } else if (kind === 'bow') {
    const m = mat('#EC407A');
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 12), m);
      c.rotation.z = (s * Math.PI) / 2;
      c.position.set(0.16 + s * 0.07, 0.27, 0.05);
      g.add(c);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), m);
    knot.position.set(0.16, 0.27, 0.05);
    g.add(knot);
  } else if (kind === 'crown') {
    const m = mat('#FFD54F', { metalness: 0.4, roughness: 0.4 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 20, 1, true), m);
    band.position.y = 0.3;
    g.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 6), m);
      t.position.set(Math.cos(a) * 0.19, 0.38, Math.sin(a) * 0.19);
      g.add(t);
    }
  }
  return g;
}

/** Sadə, mehriban, aşağı poliqonlu 3D personaj. */
export function buildAvatar(input) {
  const cfg = { ...DEFAULT_AVATAR, ...(input || {}) };
  const root = new THREE.Group();
  const skin = mat(cfg.skin);
  const shirt = mat(cfg.shirt);
  const pants = mat(cfg.pants);
  const shoes = mat(cfg.shoes);

  const legs = [];
  for (const x of [-0.12, 0.12]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.68, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.42, 6, 12), pants);
    leg.position.y = -0.3;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.26), shoes);
    shoe.position.set(0, -0.62, 0.04);
    pivot.add(leg, shoe);
    root.add(pivot);
    legs.push(pivot);
  }

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.32, 8, 16), shirt);
  body.position.y = 0.98;
  body.scale.z = 0.75;
  root.add(body);

  const arms = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.34, 1.2, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.36, 6, 12), shirt);
    arm.position.y = -0.22;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), skin);
    hand.position.y = -0.48;
    pivot.add(arm, hand);
    pivot.rotation.z = s * 0.08;
    root.add(pivot);
    arms.push(pivot);
  }

  const head = new THREE.Group();
  head.position.y = 1.6;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 24), skin);
  head.add(skull);
  const eyeM = mat('#1B1B1B', { roughness: 0.3 });
  const shineM = mat('#FFFFFF', { emissive: '#FFFFFF', emissiveIntensity: 0.6 });
  for (const x of [-0.1, 0.1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), eyeM);
    eye.position.set(x, 0.05, 0.265);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), shineM);
    shine.position.set(x + 0.015, 0.068, 0.305);
    head.add(eye, shine);
  }
  const cheekM = mat('#F48FB1', { transparent: true, opacity: 0.7 });
  for (const x of [-0.17, 0.17]) {
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), cheekM);
    cheek.position.set(x, -0.04, 0.262);
    cheek.rotation.y = x * 1.6;
    head.add(cheek);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 8, 20, Math.PI), mat('#8D3B3B'));
  smile.position.set(0, -0.07, 0.275);
  smile.rotation.z = Math.PI;
  head.add(smile);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), skin);
  nose.position.set(0, -0.01, 0.3);
  head.add(nose);
  head.add(hairMesh(cfg.hair, cfg.hairColor));
  head.add(accessoryMesh(cfg.accessory, cfg));
  root.add(head);

  // Kölgə ləkəsi
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.4, 24),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.18, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  root.add(shadow);

  root.userData = { legs, arms, head, body, phase: 0, cfg };
  return root;
}

/** Yeriş və dayanma animasiyası. speed: 0..1 */
export function animateAvatar(avatar, dt, speed, t) {
  const u = avatar.userData;
  if (speed > 0.05) {
    u.phase += dt * 9 * Math.max(0.5, speed);
    const s = Math.sin(u.phase) * 0.7 * Math.min(1, speed + 0.3);
    u.legs[0].rotation.x = s;
    u.legs[1].rotation.x = -s;
    u.arms[0].rotation.x = -s * 0.8;
    u.arms[1].rotation.x = s * 0.8;
    u.body.position.y = 0.98 + Math.abs(Math.cos(u.phase)) * 0.04;
    u.head.position.y = 1.6 + Math.abs(Math.cos(u.phase)) * 0.04;
  } else {
    for (const p of [...u.legs, ...u.arms]) p.rotation.x *= 0.8;
    u.body.position.y = 0.98 + Math.sin(t * 2) * 0.01;
    u.head.position.y = 1.6 + Math.sin(t * 2) * 0.012;
    u.head.rotation.z = Math.sin(t * 0.9) * 0.04;
  }
}

/** Əl yelləmə (salamlaşma). */
export function waveAvatar(avatar, t) {
  const arm = avatar.userData.arms[1];
  arm.rotation.z = 2.6 + Math.sin(t * 10) * 0.35;
}

export function resetWave(avatar) {
  avatar.userData.arms[1].rotation.z = 0.08;
}

/** Danışarkən əl hərəkətləri (izah edən kimi). Hər kadrda animateAvatar-dan sonra çağırılır. */
export function talkAvatar(avatar, t, k = 0) {
  const u = avatar.userData;
  u.talking = true;
  const a = t * 3.1 + k;
  u.arms[0].rotation.x = -0.55 - Math.sin(a) * 0.35;
  u.arms[1].rotation.x = -0.45 - Math.sin(a * 1.3 + 1.2) * 0.4;
  u.arms[0].rotation.z = -0.25 - Math.max(0, Math.sin(a * 0.7)) * 0.3;
  u.arms[1].rotation.z = 0.25 + Math.max(0, Math.sin(a * 0.8 + 2)) * 0.3;
  u.head.rotation.x = Math.sin(a * 1.7) * 0.06;
}

/** Danışıq hərəkətindən sonra qolları normala qaytar. */
export function stopTalk(avatar) {
  const u = avatar.userData;
  if (!u.talking) return;
  u.talking = false;
  u.arms[0].rotation.z = -0.08;
  u.arms[1].rotation.z = 0.08;
  u.head.rotation.x = 0;
}
