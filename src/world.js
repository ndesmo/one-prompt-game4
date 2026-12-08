// The station: buildings, dishes, props, lamps and everything the player can use.
import * as THREE from 'three';
import { DEG, clamp, damp, angDiff, mulberry32 } from './util.js';
import { TARGET_AZ, TARGET_EL, TARGET_FREQ, TARGET_POL, DOOR_CODE } from './story.js';

export const FY = 0.28;            // building floor height
export const AZ0 = 275;            // compass bearing of world -z
export const DISH_R = 85;
export const dishPos = (i) => { const th = (-54 + i * 18) * DEG; return [DISH_R * Math.sin(th), -DISH_R * Math.cos(th)]; };

const M = {};
function mats() {
  const std = (color, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  M.wall = std(0xcfc9bb); M.wallIn = std(0xb9b4a6); M.floor = std(0x77705f); M.roof = std(0x8f8a80, 0.6, 0.3);
  M.metal = std(0x9aa0a4, 0.5, 0.6); M.dark = std(0x2b2e31, 0.6, 0.4); M.wood = std(0x8a6a48); M.white = std(0xe8e6df, 0.6, 0.1);
  M.red = std(0xb5382a, 0.5, 0.2); M.green = std(0x3f8f52, 0.5, 0.2); M.yellow = std(0xd0a52c, 0.6, 0.2); M.concrete = std(0xa9a69c, 0.95);
  M.cloth = std(0x6b7480, 0.95); M.glass = new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.18 });
  M.brass = std(0xb08d3c, 0.35, 0.9);
}

export function textCanvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c;
}
function canvasTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function label(text, { w = 256, h = 64, bg = '#1c1f22', fg = '#e8e4d6', font = '600 30px Arial', align = 'center' } = {}) {
  return canvasTex(textCanvas(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = font; g.textAlign = align; g.textBaseline = 'middle';
    const lines = text.split('\n'); lines.forEach((l, i) => g.fillText(l, align === 'center' ? w / 2 : 12, h / 2 + (i - (lines.length - 1) / 2) * parseInt(font.match(/(\d+)px/)[1]) * 1.15));
  }));
}

export function gaugeCanvas(kind, value) {
  // Setting circle as painted on dish 4's pedestal.
  return textCanvas(512, 512, (g) => {
    g.fillStyle = '#d9d4c3'; g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#23262a'; g.beginPath(); g.arc(256, 256, 236, 0, 7); g.fill();
    g.fillStyle = '#ece8da'; g.beginPath(); g.arc(256, 256, 224, 0, 7); g.fill();
    g.strokeStyle = '#1b1b1b'; g.fillStyle = '#1b1b1b'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const max = kind === 'az' ? 360 : 90, sweep = kind === 'az' ? 360 : 180, a0 = kind === 'az' ? -90 : 180;
    const ang = (v) => (a0 + (v / max) * sweep) * DEG;
    for (let v = 0; v < max + (kind === 'az' ? 0 : 1); v += 5) {
      const a = ang(v), major = v % (kind === 'az' ? 30 : 10) === 0, r0 = major ? 176 : 196;
      g.lineWidth = major ? 5 : 2.5; g.beginPath(); g.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0); g.lineTo(256 + Math.cos(a) * 218, 256 + Math.sin(a) * 218); g.stroke();
      if (major) { g.font = '600 26px Arial'; g.fillText(String(v), 256 + Math.cos(a) * 150, 256 + Math.sin(a) * 150); }
    }
    g.font = '600 24px Arial'; g.fillText(kind === 'az' ? 'AZIMUTH' : 'ELEVATION', 256, kind === 'az' ? 330 : 330);
    g.font = '18px Arial'; g.fillText('DISH 4 · degrees', 256, 362);
    const a = ang(value);
    g.strokeStyle = '#b3261a'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(256 - Math.cos(a) * 30, 256 - Math.sin(a) * 30); g.lineTo(256 + Math.cos(a) * 206, 256 + Math.sin(a) * 206); g.stroke();
    g.fillStyle = '#b3261a'; g.beginPath(); g.arc(256, 256, 16, 0, 7); g.fill();
  });
}

export function buildWorld(game) {
  mats();
  const { scene, player, S } = game;
  const rnd = mulberry32(77);
  const W = { dishes: [], lamps: [], doors: [], updates: [], screens: {} };

  const add = (m, cast = true) => { m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return add(m, cast); };
  const cyl = (r0, r1, h, mat, x, y, z, seg = 16) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat); m.position.set(x, y, z); return add(m); };
  const collide = (x0, x1, z0, z1, wall = false) => { const c = { wall, x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), on: true }; player.colliders.push(c); return c; };
  const floor = (x0, x1, z0, z1, y, type) => player.floors.push({ x0, x1, z0, z1, y, type });
  const plane = (w, h, tex, x, y, z, ry = 0, emissive = false) => {
    const mat = emissive ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = !emissive; scene.add(m); return m;
  };
  const hit = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); scene.add(m); return m; };
  const interact = (mesh, def) => { const it = { mesh, range: 2.7, ...def }; mesh.userData.it = it; game.interactables.push(it); return it; };

  // ---------- buildings ----------
  function building({ cx, cz, w, d, h = 2.6, openings = [], name }) {
    const t = 0.14, x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    box(w + 0.3, 0.12, d + 0.3, M.floor, cx, FY - 0.06, cz, false);
    box(w + 0.1, FY - 0.12, d + 0.1, M.dark, cx, (FY - 0.12) / 2, cz, false);
    floor(x0, x1, z0, z1, FY, 'floor');
    const roof = box(w + 0.7, 0.14, d + 0.7, M.roof, cx, FY + h + 0.07, cz);
    roof.userData.roof = true;
    const walls = { N: { len: w, fixed: z0, axis: 'x', c: cx }, S: { len: w, fixed: z1, axis: 'x', c: cx }, W: { len: d, fixed: x0, axis: 'z', c: cz }, E: { len: d, fixed: x1, axis: 'z', c: cz } };
    for (const k of Object.keys(walls)) {
      const wl = walls[k];
      const ops = openings.filter((o) => o.wall === k).sort((a, b) => a.at - b.at);
      let cur = -wl.len / 2;
      const seg = (a, b, y0, y1, solid) => {
        if (b - a < 0.01 || y1 - y0 < 0.01) return;
        const mid = wl.c + (a + b) / 2, len = b - a;
        const m = wl.axis === 'x' ? box(len, y1 - y0, t, M.wall, mid, FY + (y0 + y1) / 2, wl.fixed) : box(t, y1 - y0, len, M.wall, wl.fixed, FY + (y0 + y1) / 2, mid);
        m.userData.interior = true;
        if (solid) { if (wl.axis === 'x') collide(mid - len / 2, mid + len / 2, wl.fixed - t / 2, wl.fixed + t / 2, true); else collide(wl.fixed - t / 2, wl.fixed + t / 2, mid - len / 2, mid + len / 2, true); }
      };
      for (const o of ops) {
        const a = o.at - o.w / 2, b = o.at + o.w / 2;
        seg(cur, a, 0, h, true);
        if (o.door) seg(a, b, o.h || 2.05, h, false);
        else {
          seg(a, b, 0, o.y0, false); seg(a, b, o.y1, h, false);
          const mid = wl.c + o.at;
          if (wl.axis === 'x') { collide(mid - o.w / 2, mid + o.w / 2, wl.fixed - t / 2, wl.fixed + t / 2); const g = box(o.w, o.y1 - o.y0, 0.02, M.glass, mid, FY + (o.y0 + o.y1) / 2, wl.fixed, false); g.receiveShadow = false; }
          else { collide(wl.fixed - t / 2, wl.fixed + t / 2, mid - o.w / 2, mid + o.w / 2); const g = box(0.02, o.y1 - o.y0, o.w, M.glass, wl.fixed, FY + (o.y0 + o.y1) / 2, mid, false); g.receiveShadow = false; }
        }
        cur = b;
      }
      seg(cur, wl.len / 2, 0, h, true);
    }
    return { x0, x1, z0, z1, cx, cz, h };
  }

  function door({ x, z, axis, w = 1.0, h = 2.05, hinge = -1, swing = 1, canOpen, lockedMsg, mat = M.metal }) {
    // axis: wall direction ('x' or 'z'); hinge: -1 or +1 end; swing: sign of rotation
    const pivot = new THREE.Group();
    const hx = axis === 'x' ? x + hinge * w / 2 : x, hz = axis === 'z' ? z + hinge * w / 2 : z;
    pivot.position.set(hx, FY, hz);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? w : 0.06, h, axis === 'x' ? 0.06 : w), mat);
    panel.position.set(axis === 'x' ? -hinge * w / 2 : 0, h / 2, axis === 'z' ? -hinge * w / 2 : 0);
    panel.castShadow = true; panel.receiveShadow = true;
    pivot.add(panel); scene.add(pivot);
    const col = axis === 'x' ? collide(x - w / 2, x + w / 2, z - 0.07, z + 0.07, true) : collide(x - 0.07, x + 0.07, z - w / 2, z + w / 2, true);
    const D = { pivot, panel, col, open: false, a: 0, target: 0 };
    D.setOpen = (o, silent) => { D.open = o; D.target = o ? swing * 100 * DEG : 0; col.on = !o; if (!silent) game.sound.door(); };
    D.it = interact(panel, {
      label: () => (D.open ? null : 'Open'),
      use: () => { if (D.open) return; if (canOpen && !canOpen()) { if (lockedMsg) lockedMsg(); return; } D.setOpen(true); },
    });
    W.updates.push((dt) => { D.a = damp(D.a, D.target, 5, dt); pivot.rotation.y = D.a; });
    W.doors.push(D);
    return D;
  }

  function lamp(x, y, z, { color = 0xffb060, intensity = 30, dist = 22, size = 0.12, mesh = true } = {}) {
    const l = new THREE.PointLight(color, 0, dist, 1.8); l.position.set(x, y, z); scene.add(l);
    let bulb = null;
    if (mesh) { bulb = new THREE.Mesh(new THREE.SphereGeometry(size, 10, 8), new THREE.MeshBasicMaterial({ color: 0x111111 })); bulb.position.set(x, y, z); scene.add(bulb); }
    const L = { l, bulb, color: new THREE.Color(color), intensity, on: 0, delay: rnd() * 1.4, flick: rnd() * 10 };
    W.lamps.push(L); return L;
  }

  // Crew quarters
  const Q = building({ cx: -14, cz: 7, w: 5.5, d: 11, openings: [
    { wall: 'E', at: 2, w: 1.0, door: true }, { wall: 'E', at: -2.5, w: 1.8, y0: 1.0, y1: 2.0 }, { wall: 'W', at: 0.5, w: 2.2, y0: 1.1, y1: 2.0 }, { wall: 'S', at: 0, w: 1.6, y0: 1.1, y1: 2.0 }] });
  const qDoor = door({ x: Q.x1, z: 9, axis: 'z', hinge: 1, swing: 1 });
  box(1.4, 0.16, 0.9, M.wood, Q.x1 + 0.5, 0.2, 9); floor(Q.x1, Q.x1 + 0.95, 8.3, 9.7, 0.28, 'wood');
  // bunks, table, shelves
  for (const bz of [10.9, 8.3]) {
    box(0.95, 0.35, 2.0, M.cloth, Q.x0 + 0.62, FY + 0.45, bz); box(0.95, 0.3, 2.0, M.cloth, Q.x0 + 0.62, FY + 1.45, bz);
    box(1.0, 0.06, 2.05, M.wood, Q.x0 + 0.62, FY + 0.27, bz); box(1.0, 0.06, 2.05, M.wood, Q.x0 + 0.62, FY + 1.28, bz);
    for (const e of [-1, 1]) box(0.06, 1.8, 0.06, M.metal, Q.x0 + 1.1, FY + 0.9, bz + e * 1.0);
    collide(Q.x0, Q.x0 + 1.12, bz - 1.03, bz + 1.03);
  }
  box(1.7, 0.06, 0.85, M.wood, -13.7, FY + 0.76, 3.3); for (const [dx, dz] of [[-0.75, -0.35], [0.75, -0.35], [-0.75, 0.35], [0.75, 0.35]]) box(0.06, 0.76, 0.06, M.metal, -13.7 + dx, FY + 0.38, 3.3 + dz);
  collide(-14.55, -12.85, 2.9, 3.7);
  box(0.42, 0.45, 0.42, M.wood, -13.3, FY + 0.22, 4.25); box(0.42, 0.45, 0.42, M.wood, -14.3, FY + 0.22, 2.45);
  box(0.6, 1.9, 1.6, M.metal, Q.x1 - 0.4, FY + 0.95, 2.5); collide(Q.x1 - 0.72, Q.x1, 1.7, 3.3);
  box(0.6, 0.9, 2.2, M.wallIn, Q.x0 + 0.4, FY + 0.45, 3.0); collide(Q.x0, Q.x0 + 0.72, 1.9, 4.1);
  for (let i = 0; i < 4; i++) cyl(0.045, 0.04, 0.1, [M.red, M.white, M.green, M.yellow][i], Q.x0 + 0.35 + (i % 2) * 0.16, FY + 0.95, 2.4 + i * 0.3);
  // whiteboard on the north wall
  const wb = plane(2.0, 1.15, canvasTex(textCanvas(1024, 588, (g) => {
    g.fillStyle = '#f6f6f2'; g.fillRect(0, 0, 1024, 588); g.strokeStyle = '#9a9a94'; g.lineWidth = 14; g.strokeRect(0, 0, 1024, 588);
    g.fillStyle = '#1c2a66'; g.font = '34px "Segoe Print", cursive'; g.fillText('PASSES  — 7 min later each night', 40, 62);
    const T = ['19:52', '19:59', '20:06', '20:13', '20:20', '20:27', '20:34', '20:41', '20:48'];
    g.font = '30px "Segoe Print", cursive';
    T.forEach((t, i) => { const x = 50 + Math.floor(i / 5) * 470, y = 122 + (i % 5) * 54; g.fillStyle = '#1c2a66'; g.fillText(`${i + 1}    ${t}`, x, y);
      if (i < 7) { g.strokeStyle = '#1c2a66'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 6, y - 10); g.lineTo(x + 180, y - 12); g.stroke(); }
      if (i === 7) { g.fillStyle = '#b3261a'; g.fillText('POWER LOST', x + 200, y); }
      if (i === 8) { g.strokeStyle = '#b3261a'; g.lineWidth = 4; g.beginPath(); g.ellipse(x + 80, y - 10, 120, 28, 0, 0, 7); g.stroke(); g.fillStyle = '#b3261a'; g.fillText('LAST', x + 220, y); } });
    g.fillStyle = '#2b6b3c'; g.font = '26px "Segoe Print", cursive'; g.fillText('9 is the 14th. No relay by the 13th → Kettle Ridge.', 40, 460);
    g.fillStyle = '#1c2a66'; g.fillText('geometry closes after 9.  — Wen', 40, 520);
  })), -14.3, FY + 1.55, Q.z0 + 0.09, 0);
  interact(wb, { label: () => 'Read the whiteboard', use: () => game.read('whiteboard'), range: 4.2 });
  const logbook = box(0.34, 0.05, 0.46, M.red, -13.5, FY + 0.82, 3.25); logbook.rotation.y = 0.3;
  interact(logbook, { label: () => 'Read the station log', use: () => game.read('logbook') });
  const tnote = plane(0.3, 0.4, label('DRIVER —', { w: 256, h: 340, bg: '#f1ead2', fg: '#2a2620', font: '40px "Segoe Print", cursive' }), Q.x1 + 0.08, FY + 1.35, 8.05, Math.PI / 2);
  interact(tnote, { label: () => 'Read the note', use: () => game.read('tomas'), range: 3.2 });

  // Generator shed
  const Gs = building({ cx: 14, cz: 9, w: 5, d: 6.5, h: 2.8, openings: [{ wall: 'W', at: 0, w: 1.5, door: true, h: 2.2 }, { wall: 'S', at: 0.3, w: 1.4, y0: 1.3, y1: 2.0 }] });
  box(0.9, 0.16, 1.9, M.wood, Gs.x0 - 0.5, 0.2, 9); floor(Gs.x0 - 0.95, Gs.x0, 8.05, 9.95, 0.28, 'wood');
  const gx = 14.0; // west face of genset
  box(1.4, 1.3, 3.2, M.green, gx + 0.7, FY + 0.75, 9); box(1.5, 0.1, 3.3, M.dark, gx + 0.7, FY + 0.05, 9); collide(gx, gx + 1.4, 7.4, 10.6);
  const genBody = box(0.9, 0.5, 1.2, M.dark, gx + 0.7, FY + 1.65, 9.6);
  cyl(0.09, 0.09, 1.6, M.dark, gx + 0.7, FY + 2.5, 10.2);
  box(0.05, 0.75, 2.3, M.dark, gx - 0.03, FY + 1.3, 8.75);
  const pl = (text, z, y = 1.66) => plane(0.34, 0.085, label(text, { w: 256, h: 64, font: '600 28px Arial' }), gx - 0.062, FY + y, z, -Math.PI / 2);
  pl('RELAY', 8.0); pl('ISOLATOR', 8.5); pl('GLOW', 9.0); pl('START', 9.5);
  // relay socket
  const socket = box(0.06, 0.2, 0.2, M.metal, gx - 0.06, FY + 1.36, 8.0);
  const relayPart = box(0.1, 0.14, 0.14, M.yellow, gx - 0.1, FY + 1.36, 8.0); relayPart.visible = false;
  interact(socket, { label: () => (S.relay ? null : 'Fit the relay'), use: () => { if (S.relay) return; S.relay = true; relayPart.visible = true; game.sound.relayIn(); game.say('It seats with a click.'); } });
  // isolator: a rotary handle
  const iso = new THREE.Group(); iso.position.set(gx - 0.07, FY + 1.36, 8.5); scene.add(iso);
  const isoKnob = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.07), M.red); iso.add(isoKnob); isoKnob.castShadow = true;
  const isoHit = hit(0.14, 0.3, 0.3, gx - 0.07, FY + 1.36, 8.5);
  interact(isoHit, { label: () => (S.gen.running ? null : S.gen.isolator ? 'Isolator: ON' : 'Turn the isolator'), use: () => { if (S.gen.running) return; S.gen.isolator = !S.gen.isolator; game.sound.clunk(); if (!S.gen.isolator) { S.gen.glow = 0; S.gen.glowReady = 0; } } });
  // glow lamp and button
  const glowLampMat = new THREE.MeshBasicMaterial({ color: 0x221a10 });
  const glowLamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), glowLampMat); glowLamp.position.set(gx - 0.07, FY + 1.48, 9.0); scene.add(glowLamp);
  const glowBtn = cyl(0.045, 0.045, 0.05, M.yellow, gx - 0.08, FY + 1.3, 9.0); glowBtn.rotation.z = Math.PI / 2;
  const glowHit = hit(0.14, 0.42, 0.26, gx - 0.07, FY + 1.38, 9.0);
  interact(glowHit, {
    label: () => (S.gen.running ? null : 'Hold: glow plugs'), holdable: true,
    use: () => { if (!S.gen.isolator && !S.gen.running) { game.sound.tick(); game.say('Nothing. No lamp. The panel is dead.'); } },
    hold: (dt) => { if (S.gen.running || !S.gen.isolator) return; S.gen.glow = Math.min(3.2, S.gen.glow + dt); if (S.gen.glow >= 3.2 && !S.gen.glowReady) { S.gen.glowReady = 25; game.sound.tick(); } },
  });
  // start button
  const startBtn = cyl(0.05, 0.05, 0.05, M.green, gx - 0.08, FY + 1.36, 9.5); startBtn.rotation.z = Math.PI / 2;
  const startHit = hit(0.14, 0.3, 0.26, gx - 0.07, FY + 1.36, 9.5);
  interact(startHit, { label: () => (S.gen.running ? null : 'Press START'), use: () => game.tryStart() });
  // fuel valve
  box(0.05, 0.05, 1.4, M.metal, gx - 0.06, FY + 0.95, 10.0);
  plane(0.3, 0.085, label('FUEL', { font: '600 28px Arial' }), gx - 0.062, FY + 1.2, 10.3, -Math.PI / 2);
  const valve = new THREE.Group(); valve.position.set(gx - 0.09, FY + 0.95, 10.3); scene.add(valve);
  const vl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.3), M.red); vl.position.z = 0.12; valve.add(vl); vl.castShadow = true;
  valve.rotation.x = -Math.PI / 2;
  const valveHit = hit(0.16, 0.45, 0.45, gx - 0.09, FY + 1.0, 10.3);
  interact(valveHit, { label: () => (S.gen.running ? null : S.gen.fuel ? 'Fuel: OPEN' : 'Open the fuel valve'), use: () => { if (S.gen.running) return; S.gen.fuel = !S.gen.fuel; game.sound.clunk(); } });
  W.updates.push((dt) => {
    iso.rotation.x = damp(iso.rotation.x, S.gen.isolator ? Math.PI / 2 : 0, 14, dt);
    valve.rotation.x = damp(valve.rotation.x, S.gen.fuel ? 0 : -Math.PI / 2, 12, dt);
    const lit = S.gen.isolator && !S.gen.running && S.gen.glow > 0 && S.gen.glow < 3.2;
    glowLampMat.color.setHex(lit ? 0xffa030 : 0x221a10);
    genBody.position.x = gx + 0.7 + (S.gen.running ? Math.sin(game.time * 71) * 0.004 : 0);
    genBody.position.y = FY + 1.65 + (S.gen.running ? Math.sin(game.time * 93) * 0.003 : 0);
  });
  // fuel tank outside
  const tank = cyl(0.8, 0.8, 2.6, M.white, 18.2, 1.3, 9, 20); tank.rotation.x = Math.PI / 2; collide(17.4, 19.0, 7.7, 10.3);
  box(0.1, 0.9, 0.1, M.metal, 17.7, 0.45, 8.2); box(0.1, 0.9, 0.1, M.metal, 18.7, 0.45, 9.8);

  // Control hut
  const C = building({ cx: 0, cz: -14, w: 10, d: 6.5, openings: [{ wall: 'S', at: 3, w: 1.0, door: true }, { wall: 'N', at: -1, w: 6.8, y0: 1.3, y1: 2.3 }, { wall: 'W', at: 0.6, w: 1.6, y0: 1.2, y1: 2.1 }] });
  const cDoor = W.cDoor = door({ x: 3, z: C.z1, axis: 'x', hinge: -1, swing: 1, canOpen: () => S.doorOpen, lockedMsg: () => game.openKeypad() });
  cDoor.it.label = () => (cDoor.open ? null : S.doorOpen ? 'Open' : 'Locked — use the keypad');
  box(1.5, 0.16, 0.9, M.wood, 3, 0.2, C.z1 + 0.5); floor(2.25, 3.75, C.z1, C.z1 + 0.95, 0.28, 'wood');
  const keypad = box(0.16, 0.24, 0.05, M.dark, 3.85, FY + 1.3, C.z1 + 0.09);
  const kpLed = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ color: 0x220000 })); kpLed.position.set(3.85, FY + 1.46, C.z1 + 0.12); scene.add(kpLed);
  interact(keypad, { label: () => (S.doorOpen ? null : 'Use the keypad'), use: () => game.openKeypad(), range: 3 });
  const dn = plane(0.22, 0.22, label('— I.', { w: 128, h: 128, bg: '#f3e27a', fg: '#2a2620', font: '34px "Segoe Print", cursive' }), 3.0, FY + 1.5, C.z1 + 0.045, 0);
  cDoor.pivot.attach(dn);
  interact(dn, { label: () => 'Read the note', use: () => game.read('doornote'), range: 3 });
  W.updates.push(() => kpLed.material.color.setHex(S.doorOpen ? 0x30ff60 : S.power ? 0xff3020 : 0x220000));

  // console desk along the north wall
  const dz = C.z0 + 0.07; // inner face of north wall
  box(7.0, 0.06, 0.85, M.wallIn, -1, FY + 0.72, dz + 0.42); box(6.9, 0.7, 0.05, M.dark, -1, FY + 0.36, dz + 0.8);
  collide(-4.5, 2.5, dz, dz + 0.85);
  const panel = box(6.6, 0.58, 0.1, M.dark, -1, FY + 1.02, dz + 0.1);
  const pz = dz + 0.16; // front face of the panel
  const mkScreen = (key, x, w, h, cw, ch) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const t = canvasTex(c); const m = plane(w, h, t, x, FY + 1.13, pz, 0, true); W.screens[key] = { c, t, m, g: c.getContext('2d') }; return m; };
  mkScreen('point', -2.0, 1.5, 0.3, 768, 154);
  mkScreen('scope', 0.3, 1.0, 0.3, 512, 154);
  const wheel = (x, name, hint, apply, enabled) => {
    const g = new THREE.Group(); g.position.set(x, FY + 0.87, pz + 0.03); scene.add(g);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 8, 24), M.metal); g.add(rim);
    for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.014), M.metal); sp.rotation.z = i * Math.PI / 3; g.add(sp); }
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.06, 8), M.red); knob.rotation.x = Math.PI / 2; knob.position.set(0.085, 0, 0.03); g.add(knob);
    plane(0.22, 0.05, label(name, { w: 256, h: 58, font: '600 30px Arial' }), x, FY + 0.76, pz + 0.001, 0);
    const h = hit(0.26, 0.3, 0.16, x, FY + 0.87, pz + 0.05);
    const it = interact(h, { label: () => (S.power ? `Turn: ${name}` : null), dial: true, hint, apply: (d) => { if (enabled && !enabled()) return; const before = Math.floor(g.rotation.z / 0.35); apply(d); g.rotation.z -= d * 0.012; if (Math.floor(g.rotation.z / 0.35) !== before) game.sound.tick(); },
      use: () => { if (!S.power) game.say('The console is dead.'); } });
    return it;
  };
  wheel(-2.55, 'AZIMUTH', 'azimuth', (d) => { S.az = (S.az + d * 0.06 + 360) % 360; });
  wheel(-2.05, 'ELEVATION', 'elevation', (d) => { S.el = clamp(S.el + d * 0.05, 5, 90); });
  wheel(0.0, 'FREQUENCY', 'frequency', (d) => { S.freq = clamp(S.freq + d * 0.012, 1400, 1440); });
  wheel(0.5, 'POLARISER', 'polariser', (d) => { S.pol = (S.pol + d * 0.12 + 180) % 180; });
  const btn = (x, name, color, onUse, lbl) => {
    const b = cyl(0.05, 0.05, 0.04, color, x, FY + 0.87, pz + 0.02); b.rotation.x = Math.PI / 2;
    plane(0.2, 0.05, label(name, { w: 256, h: 64, font: '600 32px Arial' }), x, FY + 0.76, pz + 0.001, 0);
    const h = hit(0.22, 0.26, 0.14, x, FY + 0.87, pz + 0.04);
    interact(h, { label: lbl, use: () => { W.updates.push(pressAnim(b)); onUse(); } });
    return b;
  };
  const pressAnim = (b) => { let t = 0; const z0 = b.position.z; const f = (dt) => { t += dt; b.position.z = z0 - Math.sin(Math.min(1, t / 0.25) * Math.PI) * 0.015; if (t > 0.25) { b.position.z = z0; W.updates.splice(W.updates.indexOf(f), 1); } }; return f; };
  btn(-1.5, 'SLEW', M.yellow, () => game.slew(), () => (S.power ? 'Press SLEW' : null));
  const listenBtn = btn(1.2, 'LISTEN', M.red, () => game.listen(), () => (S.power && !S.listening ? 'Press LISTEN' : null));
  const passLampMat = new THREE.MeshBasicMaterial({ color: 0x1a0d08 });
  const passLamp = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), passLampMat); passLamp.position.set(1.2, FY + 1.05, pz + 0.01); scene.add(passLamp);
  plane(0.16, 0.045, label('PASS', { w: 200, h: 56, font: '600 30px Arial' }), 1.2, FY + 1.12, pz + 0.001, 0);
  W.updates.push(() => passLampMat.color.setHex(game.ready() && Math.sin(game.time * 5) > -0.3 ? 0xff5a30 : S.listening ? 0xff5a30 : 0x1a0d08));
  // Ilse's note, radio, chart
  const inote = box(0.24, 0.01, 0.32, M.white, -3.6, FY + 0.76, dz + 0.45); inote.rotation.y = -0.25;
  interact(inote, { label: () => "Read Ilse's instructions", use: () => { game.read('ilse'); S.sawIlse = true; } });
  const radio = box(0.07, 0.2, 0.05, M.dark, -4.15, FY + 0.85, dz + 0.4); W.radio = radio;
  const chart = plane(0.5, 1.5, label('1420.4 !!!', { w: 170, h: 512, bg: '#e9e6dc', fg: '#b3261a', font: '26px "Segoe Print", cursive' }), C.x1 - 0.08, FY + 1.4, -13.2, -Math.PI / 2);
  interact(chart, { label: () => 'Look at the strip chart', use: () => game.read('chart') });
  // chairs and racks
  box(0.5, 0.5, 0.5, M.cloth, -3.4, FY + 0.25, dz + 2.9); box(0.5, 0.5, 0.5, M.cloth, -0.9, FY + 0.25, dz + 3.2);
  collide(-3.65, -3.15, dz + 2.65, dz + 3.15); collide(-1.15, -0.65, dz + 2.95, dz + 3.45);
  for (let i = 0; i < 3; i++) { box(0.6, 2.0, 0.7, M.dark, C.x0 + 0.5, FY + 1.0, -12.0 - i * 0.75); }
  collide(C.x0, C.x0 + 0.82, -13.9, -11.6);

  // ---------- yard ----------
  cyl(0.07, 0.09, 9, M.metal, 5, 4.5, 3, 10); player.circles.push({ x: 5, z: 3, r: 0.12 });
  box(0.6, 0.06, 0.06, M.metal, 5, 8.6, 3); cyl(0.12, 0.12, 0.06, M.white, 5.3, 8.7, 3);
  const plq = plane(0.5, 0.36, label('FIRST LIGHT', { w: 256, h: 184, bg: '#8a6f2e', fg: '#2a2010', font: '600 30px Georgia' }), 5, 1.4, 3.11, 0);
  box(0.56, 0.42, 0.04, M.brass, 5, 1.4, 3.08);
  interact(plq, { label: () => 'Read the plaque', use: () => game.read('plaque') });
  // water tower
  cyl(1.2, 1.2, 1.8, M.metal, -7, 4.4, -7, 18); for (const [dx, dz2] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) box(0.1, 3.5, 0.1, M.metal, -7 + dx, 1.75, -7 + dz2);
  player.circles.push({ x: -7, z: -7, r: 1.4 });
  // drums and crates
  for (const [x, z] of [[9.5, 12.6], [10.3, 12.9], [9.9, 13.6]]) { cyl(0.3, 0.3, 0.88, M.red, x, 0.56, z, 14); player.circles.push({ x, z, r: 0.32 }); }
  box(1.0, 0.7, 0.8, M.wood, -9.6, 0.47, 12.6); collide(-10.1, -9.1, 12.2, 13.0);
  // entry sign
  box(0.08, 2.2, 0.08, M.wood, 1.6, 1.0, 41); box(0.08, 2.2, 0.08, M.wood, 3.4, 1.0, 41);
  const sign = plane(2.0, 1.0, label('MERIDIAN FLAT\nRADIO OBSERVATORY\nradio quiet zone', { w: 512, h: 256, bg: '#25303a', fg: '#e8e4d6', font: '600 38px Arial' }), 2.5, 1.6, 41.05, 0);
  box(2.0, 1.0, 0.04, M.dark, 2.5, 1.6, 41.0);
  interact(sign, { label: () => 'Read the sign', use: () => game.read('sign'), range: 5 });
  // the truck, bogged at the flood line
  const truck = new THREE.Group(); truck.position.set(3.2, 0, 126); truck.rotation.y = 0.12; truck.rotation.z = 0.035; scene.add(truck);
  const tb = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; truck.add(m); return m; };
  tb(2.0, 0.9, 1.9, M.white, 0, 1.1, -1.6); tb(1.9, 0.75, 1.5, M.white, 0, 1.9, -1.5); tb(2.1, 1.5, 3.2, M.cloth, 0, 1.5, 1.2); tb(1.9, 0.25, 5.2, M.dark, 0, 0.55, 0);
  for (const [x, z] of [[-0.95, -1.7], [0.95, -1.7], [-0.95, 1.6], [0.95, 1.6]]) { const wl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 14), M.dark); wl.rotation.z = Math.PI / 2; wl.position.set(x, 0.38, z); wl.castShadow = true; truck.add(wl); }
  collide(1.9, 4.5, 123.2, 128.9);

  // boardwalk to dish 4
  const walk = (x0, x1, z0, z1) => { box(x1 - x0, 0.06, z1 - z0, M.wood, (x0 + x1) / 2, 0.21, (z0 + z1) / 2); floor(x0, x1, z0, z1, 0.24, 'wood');
    const along = (z1 - z0) > (x1 - x0); const n = Math.floor((along ? z1 - z0 : x1 - x0) / 2.4);
    for (let i = 0; i <= n; i++) for (const s of [0, 1]) { const u = i / Math.max(1, n); const px = along ? (s ? x1 - 0.1 : x0 + 0.1) : x0 + u * (x1 - x0), pz2 = along ? z0 + u * (z1 - z0) : (s ? z1 - 0.1 : z0 + 0.1); box(0.1, 0.5, 0.1, M.wood, px, 0, pz2, false); } };
  walk(5.5, 7.1, -31, -8); walk(-0.8, 7.1, -32.6, -31); walk(-0.8, 0.8, -80.5, -32.6);

  // ---------- dishes ----------
  const dishGeo = (() => { const pts = []; const f = 5.2; for (let i = 0; i <= 14; i++) { const r = (i / 14) * 7.5; pts.push(new THREE.Vector2(r, (r * r) / (4 * f))); } const g = new THREE.LatheGeometry(pts, 40); g.rotateX(-Math.PI / 2); return g; })();
  const dishMat = new THREE.MeshStandardMaterial({ color: 0xe9e7e0, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const [x, z] = dishPos(i);
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const padM = new THREE.Mesh(new THREE.BoxGeometry(9, 0.5, 9), M.concrete); padM.position.y = -0.05; padM.receiveShadow = true; g.add(padM);
    floor(x - 4.5, x + 4.5, z - 4.5, z + 4.5, 0.2, 'salt');
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.2, 8.8, 20), M.white); ped.position.y = 4.6; ped.castShadow = true; ped.receiveShadow = true; g.add(ped);
    player.circles.push({ x, z, r: 1.25 });
    const azG = new THREE.Group(); azG.position.y = 9.0; g.add(azG);
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 1.6), M.metal); yoke.position.y = 0.3; yoke.castShadow = true; azG.add(yoke);
    const elG = new THREE.Group(); elG.position.y = 0.9; azG.add(elG);
    const bowl = new THREE.Mesh(dishGeo, dishMat); bowl.position.z = -1.1; bowl.castShadow = true; bowl.receiveShadow = true; elG.add(bowl);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 0.9, 1.2, 12), M.metal); back.rotation.x = Math.PI / 2; back.position.z = -0.5; back.castShadow = true; elG.add(back);
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 6.2, 6), M.metal); st.position.set(Math.cos(a) * 2.6, Math.sin(a) * 2.6, -4.2); st.rotation.set(Math.PI / 2 - 0.0, 0, 0); st.rotateZ(0); st.lookAt(0, 0, -7.6); st.rotateX(Math.PI / 2); st.castShadow = true; elG.add(st); }
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.9, 12), M.dark); feed.rotation.x = Math.PI / 2; feed.position.z = -7.2; elG.add(feed);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x150404 });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), beaconMat); beacon.position.set(0, 0, -7.85); elG.add(beacon);
    const num = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshStandardMaterial({ map: label(String(i + 1), { w: 128, h: 128, bg: '#e8e6df', fg: '#22262a', font: '700 96px Arial' }), roughness: 0.7 }));
    const toC = Math.atan2(-x, -z); num.position.set(Math.sin(toC) * 1.12, 2.6, Math.cos(toC) * 1.12); num.rotation.y = toC; num.position.y = 2.6; g.add(num);
    const stowAz = AZ0 + 180 + (rnd() - 0.5) * 30;
    const D = { i, x, z, g, azG, elG, az: stowAz, el: 90, tAz: stowAz, tEl: 90, vAz: 0, vEl: 0, moving: false, beaconMat, seized: false, locked: false };
    if (i === 3) { D.az = D.tAz = TARGET_AZ; D.el = D.tEl = TARGET_EL; D.seized = true; }
    if (i === 5) D.locked = true;
    W.dishes.push(D);
  }
  W.pointDish = (D) => { const phi = (D.az - AZ0) * DEG; D.azG.rotation.y = -phi; D.elG.rotation.x = D.el * DEG; };
  W.dishes.forEach(W.pointDish);

  // dish 4: setting circles
  {
    const [x, z] = dishPos(3);
    const mk = (kind, val, dx) => {
      const c = gaugeCanvas(kind, val);
      const m = plane(0.62, 0.62, canvasTex(c), x + dx, 1.5, z + 1.24, 0);
      m.rotation.y = dx * 0.35;
      interact(m, { label: () => `Read the ${kind === 'az' ? 'azimuth' : 'elevation'} circle`, use: () => { game.ui.picture('g' + kind, kind === 'az' ? 'Dish 4 — azimuth circle' : 'Dish 4 — elevation circle', c); S['saw' + kind] = true; }, range: 3.2 });
    };
    mk('az', TARGET_AZ, -0.42); mk('el', TARGET_EL, 0.42);
  }
  // dish 6: lockout box and Ilse's chair
  {
    const [x, z] = dishPos(5);
    const dl = Math.hypot(x, z), ux = -x / dl, uz = -z / dl;
    const bx = x + ux * 1.3, bz = z + uz * 1.3, ry = Math.atan2(ux, uz);
    const jb = box(0.5, 0.7, 0.2, M.metal, bx, 1.35, bz); jb.rotation.y = ry;
    const lever = new THREE.Group(); lever.position.set(bx + ux * 0.14, 1.35, bz + uz * 0.14); lever.rotation.y = ry; scene.add(lever);
    const lv = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), M.red); lv.position.y = 0.15; lever.add(lv); lv.castShadow = true;
    lever.rotation.x = 0; const arm = new THREE.Group(); lever.add(arm); arm.add(lv); arm.rotation.x = 2.1;
    const lh = hit(0.5, 0.8, 0.5, bx + ux * 0.2, 1.35, bz + uz * 0.2);
    interact(lh, { label: () => (S.dish6 ? null : 'Throw the lockout lever'), use: () => { if (S.dish6) return; if (!S.power) { game.sound.clunk(); game.say('The lever moves, but nothing is powered.'); return; } game.unlockDish6(); }, range: 3 });
    W.updates.push((dt) => { arm.rotation.x = damp(arm.rotation.x, S.dish6 ? 0.5 : 2.1, 10, dt); });
    const cn = plane(0.26, 0.2, label('— Wen', { w: 200, h: 150, bg: '#f1ead2', fg: '#2a2620', font: '34px "Segoe Print", cursive' }), bx + ux * 0.105 - uz * 0.0, 1.85, bz + uz * 0.105, ry);
    box(0.5, 0.3, 0.02, M.metal, bx + ux * 0.09, 1.85, bz + uz * 0.09).rotation.y = ry;
    interact(cn, { label: () => 'Read the note', use: () => game.read('camp'), range: 3 });
    // chair, thermos
    const cx = x + ux * 3.0 - uz * 1.2, cz2 = z + uz * 3.0 + ux * 1.2;
    const ch = box(0.5, 0.05, 0.5, M.cloth, cx, 0.62, cz2); ch.rotation.y = ry + 2.6;
    const chb = box(0.5, 0.55, 0.05, M.cloth, cx - Math.sin(ry + 2.6) * 0.25, 0.9, cz2 - Math.cos(ry + 2.6) * 0.25); chb.rotation.y = ry + 2.6;
    for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) box(0.03, 0.42, 0.03, M.metal, cx + a, 0.4, cz2 + b);
    cyl(0.045, 0.045, 0.28, M.green, cx + 0.5, 0.34, cz2 + 0.2, 10);
  }

  // distant ridge line
  {
    const pts = [], idx = []; const N = 220, R = 2300; const r2 = mulberry32(5);
    let h = 60;
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2; h = clamp(h + (r2() - 0.5) * 34, 18, 150); const hh = h * (0.55 + 0.45 * Math.sin(a * 3 + 1) ** 2);
      pts.push(Math.cos(a) * R, -2, Math.sin(a) * R, Math.cos(a) * R, i === N ? pts[4] : hh, Math.sin(a) * R); }
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x1b1a22, side: THREE.DoubleSide })); m.frustumCulled = false; scene.add(m);
  }

  // ---------- lamps ----------
  lamp(5.3, 8.55, 3, { intensity: 260, dist: 60 });
  lamp(Q.x1 + 0.3, FY + 2.35, 9, { intensity: 14, dist: 12 });
  lamp(Gs.x0 - 0.3, FY + 2.5, 9, { intensity: 14, dist: 12 });
  lamp(3, FY + 2.4, C.z1 + 0.3, { intensity: 14, dist: 12 });
  lamp(-14, FY + 2.4, 7, { intensity: 16, dist: 14, color: 0xffd9a0 });
  lamp(13, FY + 2.6, 9, { intensity: 12, dist: 12, color: 0xfff0d0 });
  lamp(0, FY + 2.45, -13.6, { intensity: 10, dist: 14, color: 0xffcf90 });
  W.consoleGlow = lamp(-1, FY + 1.2, dz + 0.9, { intensity: 2.2, dist: 5, color: 0x7dffb0, mesh: false });

  // mark interior meshes so ambient light does not flood rooms
  const dark = new THREE.DataTexture(new Uint8Array([70, 70, 70, 255]), 1, 1); dark.needsUpdate = true;
  W.interiorAO = dark;

  W.update = (dt) => {
    for (const f of W.updates.slice()) f(dt);
    let moving = 0, nearest = 1e9;
    for (const D of W.dishes) {
      const dA = angDiff(D.tAz, D.az), dE = D.tEl - D.el;
      const was = D.moving;
      if (Math.abs(dA) > 0.02 || Math.abs(dE) > 0.02) {
        const wantA = clamp(dA * 1.4, -7, 7), wantE = clamp(dE * 1.4, -4.5, 4.5);
        D.vAz = damp(D.vAz, wantA, 2.2, dt); D.vEl = damp(D.vEl, wantE, 2.2, dt);
        D.az = (D.az + D.vAz * dt + 360) % 360; D.el += D.vEl * dt;
        if (Math.abs(dA) < 0.05 && Math.abs(dE) < 0.05) { D.az = D.tAz; D.el = D.tEl; D.vAz = D.vEl = 0; }
        D.moving = Math.abs(D.vAz) + Math.abs(D.vEl) > 0.05;
        W.pointDish(D);
      } else D.moving = false;
      if (D.moving) { moving++; nearest = Math.min(nearest, Math.hypot(D.x - player.pos.x, D.z - player.pos.z)); }
      const blink = S.listening ? 0.5 + 0.5 * Math.sin(game.time * 2.2 - D.i * 0.5) : (Math.sin(game.time * 1.6 + D.i * 1.7) > 0.55 ? 1 : 0.12);
      const on = S.power && !(D.locked && !S.dish6);
      D.beaconMat.color.setRGB(on ? 0.08 + blink * 3.2 : 0.06, on ? 0.02 + blink * 0.25 : 0.02, on ? 0.02 + blink * 0.1 : 0.02);
    }
    W.moving = moving; W.movingDist = nearest;
    for (const L of W.lamps) {
      const target = S.power ? 1 : 0;
      if (target && L.on < 1) { L.delay -= dt; if (L.delay < 0) L.on = Math.min(1, L.on + dt * 1.6); }
      if (!target) L.on = 0;
      const fl = L.on < 1 && L.on > 0 ? (Math.sin(game.time * 47 + L.flick) > 0 ? 1 : 0.25) : 1;
      L.l.intensity = L.intensity * L.on * fl;
      if (L.bulb) L.bulb.material.color.copy(L.color).multiplyScalar(0.05 + L.on * fl * 5);
    }
  };
  return W;
}

// Console screens, drawn at a low rate.
export function drawScreens(W, game) {
  const S = game.S;
  const p = W.screens.point, s = W.screens.scope;
  let g = p.g;
  g.fillStyle = '#050a08'; g.fillRect(0, 0, 768, 154);
  if (S.power) {
    g.fillStyle = '#7dffb0'; g.font = '600 50px "Courier New", monospace'; g.textBaseline = 'middle';
    g.fillText(`AZ ${S.az.toFixed(1).padStart(5, '0')}`, 20, 44); g.fillText(`EL ${S.el.toFixed(1).padStart(4, '0')}`, 310, 44);
    g.font = '600 28px "Courier New", monospace';
    const st = game.pointStatus();
    g.fillStyle = st.bad ? '#ff7a55' : '#7dffb0'; g.fillText(st.text, 20, 112);
    for (let i = 0; i < 7; i++) {
      const D = W.dishes[i]; const fault = D.locked && !S.dish6;
      const onT = !fault && !D.moving && Math.abs(angDiff(D.az, S.cmdAz ?? -999)) < 0.5 && Math.abs(D.el - (S.cmdEl ?? -999)) < 0.5;
      g.fillStyle = fault ? (Math.sin(game.time * 6) > 0 ? '#ff4030' : '#501810') : D.moving ? '#ffc040' : onT ? '#40ff80' : '#1d3a2a';
      g.beginPath(); g.arc(560 + i * 30, 40, 10, 0, 7); g.fill();
      g.fillStyle = '#7dffb0'; g.font = '16px "Courier New", monospace'; g.fillText(String(i + 1), 555 + i * 30, 66); g.font = '600 28px "Courier New", monospace';
    }
  }
  p.t.needsUpdate = true;
  g = s.g;
  g.fillStyle = '#050a08'; g.fillRect(0, 0, 512, 154);
  if (S.power) {
    const lvl = game.signalLevel();
    g.strokeStyle = 'rgba(125,255,176,0.18)'; g.lineWidth = 1;
    for (let x = 0; x <= 360; x += 45) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 154); g.stroke(); }
    g.strokeStyle = '#7dffb0'; g.lineWidth = 2; g.beginPath();
    const ph = S.listening ? game.listenPhase() : (game.time * 0.35) % 1;
    for (let x = 0; x <= 360; x += 2) {
      const u = x / 360; let y = 0;
      for (let k = 0; k < 4; k++) { const c = 0.2 + k * 0.2; const d = (u - c) / 0.018; y += Math.exp(-d * d) * (S.listening ? (ph * 4.6 > k ? 1 : 0) : 1); }
      const n = (Math.sin(x * 12.9898 + game.time * 78.233) * 43758.5453) % 1;
      const yy = 120 - y * lvl * 96 - n * (10 - lvl * 6);
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
    g.fillStyle = '#7dffb0'; g.font = '600 24px "Courier New", monospace'; g.textBaseline = 'middle';
    g.fillText(`${S.freq.toFixed(1)}`, 376, 28); g.font = '16px "Courier New", monospace'; g.fillText('MHz', 470, 30);
    g.font = '600 24px "Courier New", monospace'; g.fillText(`POL ${String(Math.round(S.pol)).padStart(3, '0')}`, 376, 64);
    g.strokeStyle = '#7dffb0'; g.strokeRect(376, 88, 120, 16); g.fillRect(376, 88, 120 * lvl, 16);
    g.fillStyle = game.tunedNow() ? '#40ff80' : '#1d3a2a'; g.fillText(game.tunedNow() ? 'LOCK' : '----', 376, 130);
  }
  s.t.needsUpdate = true;
}
