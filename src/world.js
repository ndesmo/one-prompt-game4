// The station: buildings, dishes, props, lamps and everything the player can use.
import * as THREE from 'three';
import { DEG, clamp, damp, angDiff, mulberry32 } from './util.js';
import { A } from './models.js';
import { TARGET_AZ, TARGET_EL, TARGET_FREQ, TARGET_POL, DOOR_CODE } from './story.js';

import LAYOUT from './layout.json';

export const FY = LAYOUT.FY;       // building floor height
export const AZ0 = 275;            // compass bearing of world -z
export const DISH_R = 85;
export const dishPos = (i) => { const th = (-54 + i * 18) * DEG; return [DISH_R * Math.sin(th), -DISH_R * Math.cos(th)]; };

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
  const { scene, player, S } = game;
  const rnd = mulberry32(77);
  const W = { dishes: [], lamps: [], doors: [], updates: [], screens: {} };
  const M = A.dyn, MI = A.dynIn;

  const add = (m, cast = true) => { m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return add(m, cast); };
  const cyl = (r0, r1, h, mat, x, y, z, seg = 16) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat); m.position.set(x, y, z); return add(m); };
  const collide = (x0, x1, z0, z1, wall = false) => { const c = { wall, x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), on: true }; player.colliders.push(c); return c; };
  const circle = (x, z, r) => player.circles.push({ x, z, r });
  const floor = (x0, x1, z0, z1, y, type) => player.floors.push({ x0, x1, z0, z1, y, type });
  // text and pictures on flat planes; inside = lit by lamps and daylight only
  const plane = (w, h, tex, x, y, z, ry = 0, { emissive = false, inside = false } = {}) => {
    const mat = emissive ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, envMapIntensity: inside ? 0.1 : 1 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = !emissive; scene.add(m); return m;
  };
  const hit = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); scene.add(m); return m; };
  const interact = (mesh, def) => { const it = { mesh, range: 2.7, ...def }; mesh.userData.it = it; game.interactables.push(it); return it; };
  const plate = (text, w, h, x, y, z, ry, inside = true) => plane(w, h, label(text, { w: 256, h: Math.round(256 * h / w), bg: '#17191b', fg: '#d9d4c4', font: `600 ${Math.round(256 * h / w * 0.52)}px Arial` }), x, y, z, ry, { inside });

  for (const n of ['quarters', 'shed', 'control', 'yard']) scene.add(A.models[n]);

  // ---------- buildings: collision from the shared layout ----------
  function building(name) {
    const { cx, cz, w, d, h, openings } = LAYOUT.buildings[name];
    const t = 0.14, x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    floor(x0, x1, z0, z1, FY, 'floor');
    const walls = { N: [w, z0, 'x', cx], S: [w, z1, 'x', cx], W: [d, x0, 'z', cz], E: [d, x1, 'z', cz] };
    for (const k of Object.keys(walls)) {
      const [len, fixed, axis, c] = walls[k];
      const seg = (a, b) => { if (b - a < 0.01) return; if (axis === 'x') collide(c + a, c + b, fixed - t / 2, fixed + t / 2, true); else collide(fixed - t / 2, fixed + t / 2, c + a, c + b, true); };
      let cur = -len / 2;
      for (const o of openings.filter((q) => q.wall === k).sort((p, q) => p.at - q.at)) {
        if (o.door) { seg(cur, o.at - o.w / 2); cur = o.at + o.w / 2; }
      }
      seg(cur, len / 2);
    }
    return { x0, x1, z0, z1, cx, cz, h };
  }

  // rot: yaw that turns the leaf (hinge at origin, extends +x, outside face +z) into the doorway
  function door({ x, z, rot, w = 1.0, swing = 1, canOpen, lockedMsg, col }) {
    const pivot = new THREE.Group(); pivot.position.set(x, FY, z); pivot.rotation.y = rot;
    const leaf = A.models.door.clone(true); leaf.scale.x = w; pivot.add(leaf); scene.add(pivot);
    const h = new THREE.Mesh(new THREE.BoxGeometry(w, 2.05, 0.1), new THREE.MeshBasicMaterial({ visible: false })); h.position.set(w / 2, 1.02, 0); pivot.add(h);
    const D = { pivot, col, open: false, a: 0, target: 0 };
    D.setOpen = (o, silent) => { D.open = o; D.target = o ? swing * 104 * DEG : 0; col.on = !o; if (!silent) game.sound.door(); };
    D.it = interact(h, { label: () => (D.open ? null : 'Open'), use: () => { if (D.open) return; if (canOpen && !canOpen()) { if (lockedMsg) lockedMsg(); return; } D.setOpen(true); } });
    W.updates.push((dt) => { D.a = damp(D.a, D.target, 4.5, dt); pivot.rotation.y = rot + D.a; });
    W.doors.push(D);
    return D;
  }

  function lamp(x, y, z, { color = 0xffb060, intensity = 30, dist = 22, bulb = 0 } = {}) {
    const l = new THREE.PointLight(color, 0, dist, 1.8); l.position.set(x, y, z); scene.add(l);
    let b = null;
    if (bulb) { b = new THREE.Mesh(new THREE.SphereGeometry(bulb, 10, 8), new THREE.MeshBasicMaterial({ color: 0x111111 })); b.position.set(x, y, z); scene.add(b); }
    const L = { l, bulb: b, color: new THREE.Color(color), intensity, on: 0, delay: 0.2 + rnd() * 1.6, flick: rnd() * 10 };
    W.lamps.push(L); return L;
  }
  // bulkhead light over a door
  const bulkhead = (x, y, z, nx, nz) => { const b = box(0.2, 0.14, 0.2, M.dark, x - nx * 0.08, y + 0.04, z - nz * 0.08, false); b.rotation.y = Math.atan2(nx, nz); return lamp(x, y - 0.05, z, { intensity: 14, dist: 12, bulb: 0.06 }); };

  // ---------- crew quarters ----------
  const Q = building('quarters');
  W.qDoor = door({ x: Q.x1, z: 9.5, rot: Math.PI / 2, swing: -1, col: collide(Q.x1 - 0.07, Q.x1 + 0.07, 8.5, 9.5, true) });
  floor(Q.x1, Q.x1 + 0.95, 8.3, 9.7, 0.28, 'wood'); floor(Q.x1 + 0.95, Q.x1 + 1.45, 8.3, 9.7, 0.16, 'wood');
  collide(Q.x0, Q.x0 + 1.1, 10.37, 12.43); collide(Q.x0, Q.x0 + 1.1, 4.27, 6.33);
  collide(-14.55, -12.85, 2.88, 3.72); circle(-13.3, 4.25, 0.18); circle(-14.25, 4.2, 0.18);
  collide(Q.x0, Q.x0 + 0.66, 1.72, 3.98); collide(Q.x1 - 0.6, Q.x1, 1.68, 3.26);
  collide(-14.75, -13.25, Q.z1 - 0.82, Q.z1); circle(-13.9, Q.z1 - 1.25, 0.18); collide(Q.x1 - 0.82, Q.x1 - 0.18, 7.25, 7.75);
  const wb = plane(2.0, 1.15, canvasTex(textCanvas(1024, 588, (g) => {
    g.fillStyle = '#f1f1ec'; g.fillRect(0, 0, 1024, 588);
    g.fillStyle = '#1c2a66'; g.font = '34px "Segoe Print", "Bradley Hand", cursive'; g.fillText('PASSES  — 7 min later each night', 40, 62);
    const T = ['19:52', '19:59', '20:06', '20:13', '20:20', '20:27', '20:34', '20:41', '20:48'];
    g.font = '30px "Segoe Print", "Bradley Hand", cursive';
    T.forEach((t, i) => { const x = 50 + Math.floor(i / 5) * 470, y = 122 + (i % 5) * 54; g.fillStyle = '#1c2a66'; g.fillText(`${i + 1}    ${t}`, x, y);
      if (i < 7) { g.strokeStyle = '#1c2a66'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 6, y - 10); g.lineTo(x + 180, y - 12); g.stroke(); }
      if (i === 7) { g.fillStyle = '#b3261a'; g.fillText('POWER LOST', x + 200, y); }
      if (i === 8) { g.strokeStyle = '#b3261a'; g.lineWidth = 4; g.beginPath(); g.ellipse(x + 80, y - 10, 120, 28, 0, 0, 7); g.stroke(); g.fillStyle = '#b3261a'; g.fillText('LAST', x + 220, y); } });
    g.fillStyle = '#2b6b3c'; g.font = '26px "Segoe Print", "Bradley Hand", cursive'; g.fillText('9 is the 14th. No relay by the 13th → Kettle Ridge.', 40, 460);
    g.fillStyle = '#1c2a66'; g.fillText('geometry closes after 9.  — Wen', 40, 520);
  })), -14.3, FY + 1.55, Q.z0 + 0.104, 0, { inside: true });
  interact(wb, { label: () => 'Read the whiteboard', use: () => game.read('whiteboard'), range: 4.2 });
  interact(hit(0.4, 0.12, 0.5, -13.5, FY + 0.8, 3.25), { label: () => 'Read the station log', use: () => game.read('logbook') });
  const noteTex = (lines, fontPx = 30) => canvasTex(textCanvas(256, 340, (g) => { g.fillStyle = '#f1ead2'; g.fillRect(0, 0, 256, 340); g.fillStyle = '#2a2620'; g.font = `${fontPx}px "Segoe Print", "Bradley Hand", cursive`; lines.forEach((l, i) => g.fillText(l, 18, 50 + i * fontPx * 1.3)); }));
  box(0.02, 0.5, 0.42, M.wood, Q.x1 + 0.1, FY + 1.42, 8.0);
  const tnote = plane(0.3, 0.4, noteTex(['DRIVER —', '', 'if you got', 'through…'], 34), Q.x1 + 0.113, FY + 1.42, 8.0, Math.PI / 2);
  interact(tnote, { label: () => 'Read the note', use: () => game.read('tomas'), range: 3.2 });
  W.tnote = tnote.position;

  // ---------- generator shed ----------
  const Gs = building('shed');
  floor(Gs.x0 - 0.95, Gs.x0, 8.05, 9.95, 0.28, 'wood'); floor(Gs.x0 - 1.45, Gs.x0 - 0.95, 8.05, 9.95, 0.16, 'wood');
  const gx = 14.0;
  collide(gx - 0.5, gx + 1.42, 7.38, 10.62); collide(11.6, 14.05, Gs.z0, Gs.z0 + 0.72); collide(15.85, 16.43, 10.9, 12.2);
  circle(12.15, 11.6, 0.31); collide(11.8, 12.45, 10.4, 10.75); collide(17.1, 18.7, 7.9, 10.7);
  const fx = gx - 0.065; // face of the control panel
  const pl = (text, z, y) => plate(text, 0.3, 0.07, fx - 0.002, FY + y, z, -Math.PI / 2);
  pl('RELAY', 8.0, 1.56); pl('ISOLATOR', 8.5, 1.56); pl('GLOW', 9.0, 1.6); pl('START', 9.5, 1.56);
  const relayPart = box(0.09, 0.13, 0.13, MI.yellow, fx - 0.05, FY + 1.36, 8.0); relayPart.visible = false;
  interact(hit(0.14, 0.3, 0.3, fx - 0.03, FY + 1.36, 8.0), { label: () => (S.relay ? null : 'Fit the relay'), use: () => { if (S.relay) return; S.relay = true; relayPart.visible = true; game.sound.relayIn(); game.say('It seats with a click.'); } });
  const iso = new THREE.Group(); iso.position.set(fx - 0.03, FY + 1.36, 8.5); scene.add(iso);
  const isoKnob = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.06), MI.red); isoKnob.castShadow = true; iso.add(isoKnob);
  const isoGrip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.07), MI.dark); isoGrip.position.y = 0.09; iso.add(isoGrip);
  interact(hit(0.14, 0.3, 0.3, fx - 0.03, FY + 1.36, 8.5), { label: () => (S.gen.running ? null : S.gen.isolator ? 'Isolator: ON' : 'Turn the isolator'), use: () => { if (S.gen.running) return; S.gen.isolator = !S.gen.isolator; game.sound.clunk(); if (!S.gen.isolator) { S.gen.glow = 0; S.gen.glowReady = 0; } } });
  const glowLampMat = new THREE.MeshBasicMaterial({ color: 0x221a10 });
  const glowLamp = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), glowLampMat); glowLamp.position.set(fx - 0.01, FY + 1.48, 9.0); scene.add(glowLamp);
  const glowBtn = cyl(0.04, 0.04, 0.04, MI.yellow, fx - 0.02, FY + 1.3, 9.0); glowBtn.rotation.z = Math.PI / 2;
  interact(hit(0.14, 0.42, 0.26, fx - 0.03, FY + 1.38, 9.0), {
    label: () => (S.gen.running ? null : 'Hold: glow plugs'), holdable: true,
    use: () => { if (!S.gen.isolator && !S.gen.running) { game.sound.tick(); game.say('Nothing. No lamp. The panel is dead.'); } },
    hold: (dt) => { if (S.gen.running || !S.gen.isolator) return; S.gen.glow = Math.min(3.2, S.gen.glow + dt); if (S.gen.glow >= 3.2 && !S.gen.glowReady) { S.gen.glowReady = 25; game.sound.tick(); game.say('The lamp goes out.', 2.5); } },
  });
  const startBtn = cyl(0.045, 0.045, 0.04, MI.green, fx - 0.02, FY + 1.36, 9.5); startBtn.rotation.z = Math.PI / 2;
  interact(hit(0.14, 0.3, 0.26, fx - 0.03, FY + 1.36, 9.5), { label: () => (S.gen.running ? null : 'Press START'), use: () => game.tryStart() });
  plate('FUEL', 0.24, 0.07, gx - 0.062, FY + 1.16, 10.3, -Math.PI / 2);
  box(0.012, 0.11, 0.28, MI.dark, gx - 0.056, FY + 1.16, 10.3, false);
  const valve = new THREE.Group(); valve.position.set(gx - 0.1, FY + 0.95, 10.3); scene.add(valve);
  const vl = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, 0.3), MI.red); vl.position.z = 0.12; vl.castShadow = true; valve.add(vl);
  valve.rotation.x = -Math.PI / 2;
  interact(hit(0.16, 0.5, 0.45, gx - 0.1, FY + 1.02, 10.3), { label: () => (S.gen.running ? null : S.gen.fuel ? 'Fuel: OPEN' : 'Open the fuel valve'), use: () => { if (S.gen.running) return; S.gen.fuel = !S.gen.fuel; game.sound.clunk(); } });
  const genModel = A.models.shed;
  W.updates.push((dt) => {
    iso.rotation.x = damp(iso.rotation.x, S.gen.isolator ? Math.PI / 2 : 0, 14, dt);
    valve.rotation.x = damp(valve.rotation.x, S.gen.fuel ? 0 : -Math.PI / 2, 12, dt);
    const lit = S.gen.isolator && !S.gen.running && S.gen.glow > 0 && S.gen.glow < 3.2;
    glowLampMat.color.setHex(lit ? 0xffa030 : 0x221a10);
    startBtn.position.x = fx - 0.02 + (S.gen.cranking > 0 ? 0.012 : 0);
    glowBtn.position.x = fx - 0.02 + (game.holding && lit ? 0.012 : 0);
    // the whole shed hums with the engine
    genModel.position.y = S.gen.spin > 0.05 ? Math.sin(game.time * 93) * 0.0012 * S.gen.spin : 0;
  });

  // ---------- control hut ----------
  const C = building('control');
  const cDoor = W.cDoor = door({ x: 2.5, z: C.z1, rot: 0, swing: 1, canOpen: () => S.doorOpen, lockedMsg: () => game.openKeypad(), col: collide(2.5, 3.5, C.z1 - 0.07, C.z1 + 0.07, true) });
  cDoor.it.label = () => (cDoor.open ? null : S.doorOpen ? 'Open' : 'Locked — use the keypad');
  floor(2.25, 3.75, C.z1, C.z1 + 0.95, 0.28, 'wood'); floor(2.25, 3.75, C.z1 + 0.95, C.z1 + 1.45, 0.16, 'wood');
  const kpLed = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: 0x220000 })); kpLed.position.set(3.85, FY + 1.405, C.z1 + 0.122); scene.add(kpLed);
  interact(hit(0.2, 0.3, 0.1, 3.85, FY + 1.3, C.z1 + 0.1), { label: () => (S.doorOpen ? null : 'Use the keypad'), use: () => game.openKeypad(), range: 3 });
  W.keypad = { x: 3.85, y: FY + 1.3, z: C.z1 + 0.1 };
  const dn = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshStandardMaterial({ map: canvasTex(textCanvas(128, 128, (g) => { g.fillStyle = '#f3e27a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#2a2620'; g.font = '19px "Segoe Print", "Bradley Hand", cursive'; ['Changed the', 'code again.', 'Sorry.   — I.'].forEach((l, i) => g.fillText(l, 8, 34 + i * 30)); })), roughness: 0.9 }));
  dn.position.set(0.5, 1.5, 0.034); dn.rotation.z = -0.05; cDoor.pivot.add(dn);
  interact(dn, { label: () => 'Read the note', use: () => game.read('doornote'), range: 3 });
  W.updates.push(() => kpLed.material.color.setHex(S.doorOpen ? 0x30ff60 : S.power ? 0xff3020 : 0x220000));
  const dz = C.z0 + 0.07, pz = dz + 0.16;
  collide(-4.5, 2.5, dz, dz + 0.86); collide(-4.62, -2.6, C.z1 - 0.82, C.z1); collide(C.x1 - 0.78, C.x1, -13.72, -12.68); collide(C.x1 - 0.6, C.x1, -11.82, -11.18);
  circle(-4.0, -15.6, 0.3); circle(1.9, -15.3, 0.3);
  const mkScreen = (key, x, w, h, cw, ch) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const t = canvasTex(c); const m = plane(w, h, t, x, FY + 1.13, pz + 0.004, 0, { emissive: true }); W.screens[key] = { c, t, m, g: c.getContext('2d') }; return m; };
  mkScreen('point', -2.0, 1.5, 0.3, 768, 154);
  mkScreen('scope', 0.3, 1.0, 0.3, 512, 154);
  const wheel = (x, name, hint, apply) => {
    const g = new THREE.Group(); g.position.set(x, FY + 0.87, pz + 0.045); scene.add(g);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.013, 8, 28), MI.dark));
    for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.016, 0.012), MI.metal); sp.rotation.z = i * Math.PI / 3; g.add(sp); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.03, 12), MI.metal); hub.rotation.x = Math.PI / 2; g.add(hub);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8), MI.metal); shaft.rotation.x = Math.PI / 2; shaft.position.z = -0.025; g.add(shaft);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.055, 10), MI.red); knob.rotation.x = Math.PI / 2; knob.position.set(0.085, 0, 0.032); g.add(knob);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    plate(name, 0.24, 0.045, x, FY + 0.755, pz + 0.002, 0);
    const h = hit(0.3, 0.32, 0.18, x, FY + 0.87, pz + 0.07);
    return interact(h, { label: () => (S.power ? `Turn: ${name}` : null), dial: true, hint,
      apply: (d) => { const before = Math.floor(g.rotation.z / 0.35); apply(d); g.rotation.z -= d * 0.012; if (Math.floor(g.rotation.z / 0.35) !== before) game.sound.tick(); },
      use: () => { if (!S.power) game.say('The console is dead.'); } });
  };
  wheel(-2.55, 'AZIMUTH', 'azimuth', (d) => { S.az = (S.az + d * 0.06 + 360) % 360; });
  wheel(-2.05, 'ELEVATION', 'elevation', (d) => { S.el = clamp(S.el + d * 0.05, 5, 90); });
  wheel(0.0, 'FREQUENCY', 'frequency', (d) => { S.freq = clamp(S.freq + d * 0.012, 1400, 1440); });
  wheel(0.5, 'POLARISER', 'polariser', (d) => { S.pol = (S.pol + d * 0.12 + 180) % 180; });
  const btn = (x, name, mat, onUse, lbl) => {
    const b = cyl(0.05, 0.055, 0.035, mat, x, FY + 0.87, pz + 0.03); b.rotation.x = Math.PI / 2;
    plate(name, 0.2, 0.045, x, FY + 0.755, pz + 0.002, 0);
    interact(hit(0.24, 0.28, 0.16, x, FY + 0.87, pz + 0.06), { label: lbl, use: () => { let t = 0; const z0 = pz + 0.03; const f = (dt) => { t += dt; b.position.z = z0 - Math.sin(Math.min(1, t / 0.25) * Math.PI) * 0.014; if (t > 0.25) { b.position.z = z0; W.updates.splice(W.updates.indexOf(f), 1); } }; W.updates.push(f); onUse(); } });
    return b;
  };
  btn(-1.5, 'SLEW', MI.yellow, () => game.slew(), () => (S.power ? 'Press SLEW' : null));
  btn(1.2, 'LISTEN', MI.red, () => game.listen(), () => (S.power && !S.listening ? 'Press LISTEN' : null));
  const passLampMat = new THREE.MeshBasicMaterial({ color: 0x1a0d08 });
  const passLamp = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), passLampMat); passLamp.position.set(1.2, FY + 1.05, pz + 0.012); scene.add(passLamp);
  plate('PASS', 0.14, 0.04, 1.2, FY + 1.115, pz + 0.002, 0);
  W.updates.push(() => passLampMat.color.setHex(S.listening || (game.ready() && Math.sin(game.time * 5) > -0.3) ? 0xff6a30 : 0x1a0d08));
  interact(hit(0.3, 0.08, 0.38, -3.6, FY + 0.78, dz + 0.45), { label: () => "Read Ilse's instructions", use: () => { game.read('ilse'); S.sawIlse = true; } });
  const chart = plane(0.44, 1.44, canvasTex(textCanvas(170, 556, (g) => {
    g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, 170, 556); g.strokeStyle = 'rgba(60,90,140,.25)'; g.lineWidth = 1;
    for (let y = 0; y < 556; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(170, y); g.stroke(); }
    g.strokeStyle = '#2a3340'; g.lineWidth = 1.5;
    for (let n = 0; n < 7; n++) { const y0 = 30 + n * 74, amp = 60 - n * 7; g.beginPath(); g.moveTo(20, y0);
      for (let y = 0; y < 60; y++) { let v = Math.sin(y * 7.3 + n) * 1.5; for (let k = 0; k < 4; k++) { const d = (y - (8 + k * 13)) / 1.6; v += Math.exp(-d * d) * amp; } g.lineTo(20 + v, y0 + y); } g.stroke(); }
    g.strokeStyle = '#b3261a'; g.lineWidth = 3; g.beginPath(); g.ellipse(58, 58, 50, 36, 0, 0, 7); g.stroke();
    g.fillStyle = '#b3261a'; g.font = '22px "Segoe Print", "Bradley Hand", cursive'; g.fillText('1420.4 !!!', 62, 120);
  })), C.x1 - 0.088, FY + 1.42, -13.2, -Math.PI / 2, { inside: true });
  interact(chart, { label: () => 'Look at the strip chart', use: () => game.read('chart'), range: 3.2 });

  // ---------- yard ----------
  circle(5, 3, 0.16); circle(-7, -7, 1.5);
  for (const [x, z] of [[9.5, 12.6], [10.3, 12.9], [9.9, 13.6]]) circle(x, z, 0.31);
  collide(8.1, 9.1, 13.9, 14.5); collide(-10.15, -9.05, 12.15, 13.05); collide(-8.8, -7.6, 13.7, 14.9); collide(8.55, 9.45, -5.3, -3.7);
  collide(-4.55, -2.65, 9.3, 11.1); circle(-7.2, 15.6, 0.1); circle(1.5, 41, 0.1); circle(3.5, 41, 0.1);
  const plq = plane(0.5, 0.36, canvasTex(textCanvas(512, 368, (g) => {
    g.fillStyle = '#a8873a'; g.fillRect(0, 0, 512, 368); g.fillStyle = '#2a2010'; g.textAlign = 'center';
    g.font = '600 44px Georgia'; g.fillText('FIRST LIGHT', 256, 70); g.font = '22px Georgia';
    ['On this night Professor E. Halloran', 'opened the array and, against regulations,', 'keyed four tones to the sky.', '', 'Asked why, he said:', '“In case anyone is up.”'].forEach((l, i) => g.fillText(l, 256, 130 + i * 38));
  })), 5, 1.4, 3.126, 0);
  plq.material.metalness = 0.7; plq.material.roughness = 0.4;
  interact(plq, { label: () => 'Read the plaque', use: () => game.read('plaque') });
  const sign = plane(2.0, 1.0, canvasTex(textCanvas(1024, 512, (g) => {
    g.fillStyle = '#2b3f55'; g.fillRect(0, 0, 1024, 512); g.strokeStyle = '#e8e4d6'; g.lineWidth = 8; g.strokeRect(22, 22, 980, 468);
    g.fillStyle = '#e8e4d6'; g.textAlign = 'center'; g.font = '600 84px Arial'; g.fillText('MERIDIAN FLAT', 512, 150);
    g.font = '600 52px Arial'; g.fillText('RADIO OBSERVATORY', 512, 232); g.font = '38px Arial'; g.fillText('RADIO QUIET ZONE', 512, 340); g.font = '30px Arial'; g.fillText('switch off all transmitters beyond this point', 512, 400);
  })), 2.5, 1.6, 41.058, 0);
  interact(sign, { label: () => 'Read the sign', use: () => game.read('sign'), range: 5 });
  const truck = A.models.truck; truck.position.set(3.2, -0.1, 126); truck.rotation.set(0, 0.12, 0.04); scene.add(truck);
  collide(1.9, 4.5, 123.2, 128.9);
  for (const [x0, x1, z0, z1] of LAYOUT.walks) floor(x0, x1, z0, z1, LAYOUT.walkY, 'wood');

  // ---------- dishes ----------
  const EL_H = 11.0;
  for (let i = 0; i < 7; i++) {
    const [x, z] = dishPos(i);
    const toC = Math.atan2(-x, -z);
    const g = A.models.dish.clone(true); g.position.set(x, 0, z); g.rotation.y = toC; scene.add(g);
    floor(x - 4.5, x + 4.5, z - 4.5, z + 4.5, 0.24, 'salt');
    player.circles.push({ x, z, r: 1.66 });
    const azG = g.getObjectByName('dish_az'), elG = g.getObjectByName('dish_el'), bk = g.getObjectByName('dish_beacon');
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x150404 }); bk.material = beaconMat; bk.castShadow = false;
    const stowAz = AZ0 + 180 + (rnd() - 0.5) * 30;
    const D = { i, x, z, g, azG, elG, toC, az: stowAz, el: 90, tAz: stowAz, tEl: 90, vAz: 0, vEl: 0, moving: false, beaconMat, seized: false, locked: false };
    // a point on the tower's surface, angle measured from the side that faces the compound
    D.onTower = (deg, y, r = 1.26) => { const a2 = toC + deg * DEG; return { x: x + Math.sin(a2) * r, y, z: z + Math.cos(a2) * r, ry: a2, nx: Math.sin(a2), nz: Math.cos(a2) }; };
    const np = D.onTower(-62, 3.3, 1.19);
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshStandardMaterial({ map: label(String(i + 1), { w: 128, h: 128, bg: '#dedad0', fg: '#22262a', font: '700 104px Arial' }), roughness: 0.6, transparent: false }));
    num.position.set(np.x, np.y, np.z); num.rotation.y = np.ry; scene.add(num);
    if (i === 3) { D.az = D.tAz = TARGET_AZ; D.el = D.tEl = TARGET_EL; D.seized = true; }
    if (i === 5) D.locked = true;
    W.dishes.push(D);
  }
  W.pointDish = (D) => { const phi = (D.az - AZ0) * DEG; D.azG.rotation.y = -phi - D.toC; D.elG.rotation.x = D.el * DEG; };
  W.dishes.forEach(W.pointDish);

  // dish 4: setting circles on the tower
  {
    const D = W.dishes[3];
    const mk = (kind, val, deg) => {
      const c = gaugeCanvas(kind, val), p = D.onTower(deg, 1.5, 1.27);
      const bp = D.onTower(deg, 1.5, 1.2); const back = box(0.7, 0.7, 0.1, M.metal, bp.x, bp.y, bp.z); back.rotation.y = bp.ry;
      const m = plane(0.62, 0.62, canvasTex(c), p.x, p.y, p.z, p.ry);
      interact(m, { label: () => `Read the ${kind === 'az' ? 'azimuth' : 'elevation'} circle`, use: () => { game.ui.picture('g' + kind, kind === 'az' ? 'Dish 4 — azimuth circle' : 'Dish 4 — elevation circle', c); S['saw' + kind] = true; }, range: 3.2 });
      W['gauge_' + kind] = p;
    };
    mk('az', TARGET_AZ, -40); mk('el', TARGET_EL, 40);
  }
  // dish 6: lockout box, Wen's note and Ilse's chair
  {
    const D = W.dishes[5];
    const p = D.onTower(40, 1.35, 1.3);
    const jb = box(0.5, 0.75, 0.2, M.metal, p.x, p.y, p.z); jb.rotation.y = p.ry;
    const lever = new THREE.Group(); lever.position.set(p.x + p.nx * 0.13, 1.3, p.z + p.nz * 0.13); lever.rotation.y = p.ry; scene.add(lever);
    const arm = new THREE.Group(); lever.add(arm);
    const lv = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), M.red); lv.position.y = 0.15; lv.castShadow = true; arm.add(lv);
    const grip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), M.dark); grip.position.y = 0.33; arm.add(grip);
    arm.rotation.x = 2.1;
    const lh = hit(0.5, 0.8, 0.4, p.x + p.nx * 0.2, 1.3, p.z + p.nz * 0.2); lh.rotation.y = p.ry;
    W.lever = { x: p.x + p.nx * 0.2, y: 1.3, z: p.z + p.nz * 0.2 };
    interact(lh, { label: () => (S.dish6 ? null : 'Throw the lockout lever'), use: () => { if (S.dish6) return; if (!S.power) { game.sound.clunk(); game.say('The lever moves, but nothing is powered.'); return; } game.unlockDish6(); }, range: 3 });
    W.updates.push((dt) => { arm.rotation.x = damp(arm.rotation.x, S.dish6 ? 0.5 : 2.1, 10, dt); });
    const q = D.onTower(40, 1.95, 1.285);
    const cn = plane(0.26, 0.2, label('— Wen', { w: 200, h: 150, bg: '#f1ead2', fg: '#2a2620', font: '34px "Segoe Print", cursive' }), q.x, q.y, q.z, q.ry);
    W.campNote = q;
    interact(cn, { label: () => 'Read the note', use: () => game.read('camp'), range: 3 });
    // chair and thermos out on the pad, facing the source
    const c0 = D.onTower(75, 0, 3.3), cx = c0.x, cz2 = c0.z, cr = 2.2;
    const ch = box(0.5, 0.05, 0.5, M.cloth, cx, 0.66, cz2); ch.rotation.y = cr;
    const chb = box(0.5, 0.55, 0.05, M.cloth, cx + Math.sin(cr) * 0.25, 0.94, cz2 + Math.cos(cr) * 0.25); chb.rotation.y = cr;
    for (const [aa, bb] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) box(0.03, 0.42, 0.03, M.metal, cx + aa, 0.44, cz2 + bb);
    cyl(0.045, 0.045, 0.28, M.green, cx + 0.5, 0.38, cz2 + 0.2, 10);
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
  lamp(5.55, 8.55, 3, { intensity: 260, dist: 60 });
  bulkhead(Q.x1 + 0.2, FY + 2.35, 9, 1, 0);
  bulkhead(Gs.x0 - 0.22, FY + 2.6, 8.0, -1, 0);
  bulkhead(3, FY + 2.35, C.z1 + 0.2, 0, 1);
  lamp(-14, FY + 2.3, 4.3, { intensity: 9, dist: 11, color: 0xffe2b0 }); lamp(-14, FY + 2.3, 9.6, { intensity: 9, dist: 11, color: 0xffe2b0 });
  lamp(12.5, FY + 2.5, 9, { intensity: 7, dist: 12, color: 0xfff0d0 });
  lamp(-2.6, FY + 2.3, -13.6, { intensity: 6, dist: 12, color: 0xffd9a0 }); lamp(2.0, FY + 2.3, -13.6, { intensity: 6, dist: 12, color: 0xffd9a0 });
  W.consoleGlow = lamp(-1, FY + 1.15, dz + 0.75, { intensity: 1.6, dist: 4, color: 0x7dffb0 });

  // daylight spilling in through doors and windows: a soft fill per room, following the sky
  W.fills = [[12.5, 1.6, 9, 6, 5], [-12.4, 1.6, 6.5, 8, 6], [-12.4, 1.6, 3, 6, 3], [0, 1.7, -15.6, 8, 6], [3, 1.5, -12, 5, 2.5]].map(([x, y, z, d, k]) => {
    const l = new THREE.PointLight(0xffffff, 0, d, 1.6); l.position.set(x, y, z); l.userData.k = k; scene.add(l); return l; });
  W.update = (dt) => {
    for (const f of W.updates.slice()) f(dt);
    for (const l of W.fills) { l.color.copy(game.sky.hemi.color); l.intensity = l.userData.k * game.sky.hemi.intensity * 2.2; }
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
    let lampAvg = 0;
    for (const L of W.lamps) {
      const target = S.power ? 1 : 0;
      if (target && L.on < 1) { L.delay -= dt; if (L.delay < 0) L.on = Math.min(1, L.on + dt * 1.6); }
      if (!target) L.on = 0;
      const fl = L.on < 1 && L.on > 0 ? (Math.sin(game.time * 47 + L.flick) > 0 ? 1 : 0.25) : 1;
      L.l.intensity = L.intensity * L.on * fl;
      if (L.bulb) L.bulb.material.color.copy(L.color).multiplyScalar(0.05 + L.on * fl * 5);
      lampAvg += L.on * fl;
    }
    lampAvg /= W.lamps.length;
    A.mats.emit_lamp.color.setRGB(0.04 + lampAvg * 5.0, 0.04 + lampAvg * 4.3, 0.035 + lampAvg * 3.0);
    const pw = S.power ? 1 : 0;
    A.mats.emit_led.color.setRGB(0.01 + pw * 0.2, 0.03 + pw * 2.2, 0.02 + pw * 0.7);
    A.mats.emit_red.color.setRGB(0.03 + pw * (Math.sin(game.time * 3.1) > 0 ? 2.4 : 0.3), 0.01 + pw * 0.15, 0.01);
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
