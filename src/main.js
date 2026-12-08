import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Sky, G, installFog } from './sky.js';
import { Ground } from './ground.js';
import { Player } from './player.js';
import { buildWorld, drawScreens, dishPos, FY } from './world.js';
import { UI } from './ui.js';
import { Sound, CALL, REPLY } from './audio.js';
import { loadAssets } from './models.js';
import { DOOR_CODE, TARGET_AZ, TARGET_EL, TARGET_FREQ, TARGET_POL, ENDING_RADIO } from './story.js';
import { DEG, clamp, damp, angDiff, mulberry32 } from './util.js';

const DT = 1 / 60;
const params = new URLSearchParams(location.search);

class Game {
  constructor() {
    this.time = 0; this.tick = 0;
    this.rnd = mulberry32(20261207);
    this.touch = false;
    this.manual = false;
    this.started = false;
    this.interactables = [];
    this.S = {
      arrived: false, relay: false, gen: { isolator: false, fuel: false, glow: 0, glowReady: 0, running: false, cranking: 0, willCatch: false, spin: 0 },
      power: false, powerT: -1, doorOpen: false, sawIlse: false, az: 0, el: 90, cmdAz: null, cmdEl: null, slewing: 0, aligned: false,
      dish6: false, freq: 1408.0, pol: 12, wasTuned: false, listening: false, listenT: 0, canLeave: false, ended: false, endT: 0,
    };
    this.keys = {}; this.mouseDX = 0; this.mouseDY = 0; this.useHeld = false; this.dial = null; this.dialT = 0;
    this.target = null; this.holding = null;
    this.stick = { x: 0, y: 0, id: null }; this.lookTouch = null;
    this.todLock = params.has('tod') ? Number(params.get('tod')) : null;
    this.events = []; // scheduled {t, fn} on listen timeline

    const canvas = document.getElementById('c');
    this.canvas = canvas;
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NoToneMapping;
    installFog();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.08, 6000);
    this.sky = new Sky(this.scene);
    this.ground = new Ground(this.scene, renderer);
    this.player = new Player(this.camera);
    this.sound = new Sound();
    this.ui = new UI(this);
    this.ui.read.push('manifest');
    this.world = buildWorld(this);
    this.player.onStep = (surface, v) => {
      this.sound.step(surface, v, this.rnd);
      if (surface === 'water') this.ground.addRipple(this.player.pos.x, this.player.pos.z, this.time, clamp(v / 3.1, 0.6, 1.5));
    };

    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.7, 1.0);
    this.composer.addPass(this.bloom);
    this.out = new OutputPass();
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
    this.composer.addPass(this.out);

    this.ray = new THREE.Raycaster();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.bindInput();
    this.applyDebugStart();
    this.player.y = this.player.groundAt(this.player.pos.x, this.player.pos.z).y;
    this.sky.set(this.todLock ?? this.todTarget());
    this.last = performance.now(); this.acc = 0; this.frames = 0; this.fpsT = 0; this.screenT = 0;
    if (params.has('fps')) document.getElementById('fps').style.display = 'block';
    requestAnimationFrame((t) => this.frame(t));
    setTimeout(() => this.ui.fade(0, 2.4), 60);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.fov = w < h ? 82 : 68; this.camera.updateProjectionMatrix();
    const pr = this.renderer.getPixelRatio();
    this.ground.refl.setSize(Math.round(w * pr * 0.6), Math.round(h * pr * 0.6));
  }

  // ---------- test and debug starts ----------
  applyDebugStart() {
    const S = this.S, st = Number(params.get('s') || 0), W = this.world, p = this.player;
    if (st >= 1) { p.pos.set(0, 0, 22); S.arrived = true; }
    if (st >= 2) { S.relay = true; S.gen.isolator = S.gen.fuel = true; S.gen.running = true; S.gen.spin = 1; S.power = true; S.powerT = 10; p.pos.set(3, 0, -8); W.lamps.forEach((l) => { l.on = 1; l.delay = -1; }); }
    if (st >= 3) { S.doorOpen = true; S.sawIlse = true; W.cDoor.setOpen(true, true); p.pos.set(-1.5, 0, -15.2); }
    if (st >= 4) { S.az = TARGET_AZ; S.el = TARGET_EL; S.cmdAz = TARGET_AZ; S.cmdEl = TARGET_EL; S.aligned = true; W.dishes.forEach((D) => { if (!D.locked) { D.az = D.tAz = TARGET_AZ; D.el = D.tEl = TARGET_EL; W.pointDish(D); } }); }
    if (st >= 5) { S.dish6 = true; const D = W.dishes[5]; D.az = D.tAz = TARGET_AZ; D.el = D.tEl = TARGET_EL; W.pointDish(D); }
    if (st >= 6) { S.freq = TARGET_FREQ; S.pol = TARGET_POL; p.pos.set(0.9, 0, -15.6); }
    if (st >= 7) { this.started = true; this.listen(true); }
    if (params.has('pos')) { const [x, z, yaw, pitch] = params.get('pos').split(',').map(Number); p.pos.set(x, 0, z); p.yaw = (yaw || 0) * DEG; p.pitch = (pitch || 0) * DEG; }
    if (params.has('s') || params.has('pos')) { this.started = true; document.getElementById('title').style.display = 'none'; }
  }

  info() {
    const p = this.player, S = this.S;
    return { t: this.tick, x: p.pos.x, z: p.pos.z, y: p.y + 1.66, yaw: p.yaw / DEG, pitch: p.pitch / DEG, surface: p.surface, prompt: this.target ? this.target.label() : null,
      open: this.ui.open, dial: !!this.dial, tod: this.sky.elev, started: this.started,
      S: JSON.parse(JSON.stringify(S)), ready: this.ready(), tuned: this.tunedNow(), level: this.signalLevel(), read: this.ui.read.slice(),
      dishes: this.world.dishes.map((d) => [Math.round(d.az * 10) / 10, Math.round(d.el * 10) / 10]),
      marks: { gaz: this.world.gauge_az, gel: this.world.gauge_el, lever: this.world.lever, camp: this.world.campNote } };
  }
  stepN(n, draw = true) { for (let i = 0; i < n; i++) this.step(); if (draw) this.render(Math.max(1, n) * DT); return this.info(); }

  // ---------- story actions ----------
  say(text, secs) { this.ui.toast(text, secs); }
  read(id) { this.ui.note(id); }
  todTarget() {
    const S = this.S;
    if (S.listening) return -13;
    if (S.aligned && S.dish6 && S.wasTuned) return -8.5;
    if (S.aligned && S.dish6) return -6.5;
    if (S.aligned) return -4;
    if (S.doorOpen) return 0.3;
    if (S.power) return 2.6;
    if (S.relay) return 5;
    return 7;
  }
  tryStart() {
    const g = this.S.gen;
    if (g.running || g.cranking > 0) return;
    this.sound.click();
    if (!g.isolator) { this.say('Nothing. The panel is dead.'); return; }
    if (!this.S.relay) { this.say('A click from the panel, and nothing. The relay socket is empty.'); return; }
    g.willCatch = g.fuel && g.glowReady > 0;
    g.cranking = g.willCatch ? 2.3 : 1.7;
    this.sound.crank(g.cranking, g.willCatch);
  }
  openKeypad() {
    if (this.S.doorOpen) return;
    if (!this.S.power) { this.sound.tick(); this.say('The keypad is dark. No power.'); return; }
    this.ui.keypad((code) => {
      if (code !== DOOR_CODE) return false;
      this.S.doorOpen = true; this.doorT = 0.6;
      return true;
    });
  }
  slew() {
    const S = this.S;
    if (!S.power) { this.say('The console is dead.'); return; }
    if (S.listening) return;
    this.sound.click();
    S.cmdAz = S.az; S.cmdEl = S.el; S.slewing = 0.6; S.aligned = false;
    for (const D of this.world.dishes) { if (D.seized || (D.locked && !S.dish6)) continue; D.tAz = S.cmdAz; D.tEl = S.cmdEl; }
  }
  pointingRight() { const S = this.S; return S.cmdAz !== null && Math.abs(angDiff(S.cmdAz, TARGET_AZ)) <= 1.5 && Math.abs(S.cmdEl - TARGET_EL) <= 1.5; }
  pointStatus() {
    const S = this.S;
    if (S.cmdAz === null) return { text: 'POINTING MEMORY LOST - ENTER AZ / EL - SLEW', bad: true };
    if (S.slewing > 0) return { text: 'SLEWING...', bad: false };
    if (S.aligned) return S.dish6 ? { text: 'ON SOURCE  7/7', bad: false } : { text: 'ON SOURCE 6/7 - DISH 6 LOCKED OUT AT DISH', bad: true };
    return { text: 'NO CARRIER AT THIS POINTING', bad: true };
  }
  unlockDish6() {
    const S = this.S; S.dish6 = true; this.sound.clunk();
    const D = this.world.dishes[5];
    if (S.cmdAz !== null) { D.tAz = S.cmdAz; D.tEl = S.cmdEl; this.say('Above you, twelve metres of dish wakes up and starts to turn.'); }
    else this.say('Relays chatter in the pedestal. Dish 6 is live.');
  }
  polGain() { const c = Math.cos((this.S.pol - TARGET_POL) * DEG); return c * c; }
  signalLevel() {
    const S = this.S; if (!S.aligned) return 0.03;
    const d = (S.freq - TARGET_FREQ) / 1.5;
    return clamp(Math.exp(-d * d) * (0.3 + 0.7 * this.polGain()) * (S.dish6 ? 1 : 0.6), 0.03, 1);
  }
  tunedNow() { const S = this.S; return S.aligned && Math.abs(S.freq - TARGET_FREQ) <= 0.4 && this.polGain() >= 0.9; }
  ready() { const S = this.S; return S.power && S.aligned && S.dish6 && this.tunedNow() && !S.listening; }
  listenPhase() { return clamp((this.S.listenT - 1.5) / 4.4, 0, 1); }
  listen(force) {
    const S = this.S;
    if (S.listening) return;
    if (!force && !this.ready()) {
      this.sound.deny();
      this.say(!S.power ? 'The console is dead.' : !S.aligned ? 'The PASS lamp is dark. The array is not on the source.' : !S.dish6 ? 'The PASS lamp is dark. It needs all seven dishes.' : 'The PASS lamp is dark. The receiver is not locked.');
      return;
    }
    this.sound.click();
    S.listening = true; S.listenT = 0; this.dial = null;
    const ev = (t, fn) => this.events.push({ t, fn });
    ev(0.2, () => this.say('20:48.', 3));
    CALL.forEach((f, k) => ev(1.5 + k * 1.1, () => this.sound.note(f, 0, 0.9, 0)));
    ev(6.6, () => this.say('Four notes. Thirty-one years old, exactly as sent.', 4));
    ev(9.5, () => this.sound.pad(0, 46));
    REPLY.forEach((f, k) => ev(11.5 + k * 1.6, () => this.sound.note(f, 0, 1.5, 1)));
    ev(19.5, () => this.say('…and four more that nobody sent.', 5));
    ENDING_RADIO.forEach(([t, line], k) => ev(26 + t, () => { if (k === 0) this.sound.radio(); this.ui.sub(line, 4.2); }));
    ev(54, () => { S.canLeave = true; this.say('Step outside.', 8); });
  }

  // ---------- input ----------
  grabPointer() { if (this.touch || this.ui.open || !this.started || this.S.ended) return; const p = this.canvas.requestPointerLock && this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); }
  releasePointer() { if (document.pointerLockElement) document.exitPointerLock(); }
  start() {
    if (this.started) return;
    this.started = true; this.sound.init(); this.ui.hideTitle(); this.grabPointer();
    setTimeout(() => this.say('Three days late, with one small box. The truck is not going any further.', 6), 1500);
    setTimeout(() => { if (!this.S.arrived) this.say('The station is straight ahead, across the water.', 5); }, 9000);
  }
  bindInput() {
    const title = document.getElementById('title');
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches) {
      this.touch = true; document.body.classList.add('touch');
    }
    title.addEventListener('click', () => this.start());
    title.addEventListener('touchend', (e) => { e.preventDefault(); this.touch = true; document.body.classList.add('touch'); document.getElementById('go').textContent = 'Tap to begin'; this.start(); });
    document.getElementById('again').addEventListener('click', () => location.replace(location.pathname));
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault();
      if (!this.started) { if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') this.start(); return; }
      if (e.repeat) return;
      this.sound.init();
      if (this.ui.open === 'keypad') {
        if (/^(Digit|Numpad)\d$/.test(e.code)) this.ui.key(e.code.slice(-1));
        else if (e.code === 'Backspace') this.ui.key('⌫');
        else if (e.code === 'Escape') this.ui.close();
        return;
      }
      if (this.ui.open) { if (['KeyE', 'Escape', 'Space', 'Enter', 'Tab'].includes(e.code)) this.ui.close(); return; }
      if (e.code === 'Tab') { this.ui.toggleBook(); return; }
      this.keys[e.code] = true;
      if (e.code === 'KeyE' || e.code === 'Enter') this.useDown();
      if (e.code === 'Escape' && this.dial) this.dial = null;
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; if (e.code === 'KeyE' || e.code === 'Enter') this.useUp(); });
    window.addEventListener('blur', () => { this.keys = {}; this.useUp(); });
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.touch || !this.started || this.ui.open) return;
      this.sound.init();
      if (document.pointerLockElement !== this.canvas) { this.grabPointer(); return; }
      if (e.button === 0) this.useDown();
    });
    window.addEventListener('mouseup', () => this.useUp());
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.canvas) return;
      if (this.dial) { this.dial.apply(e.movementX); return; }
      this.mouseDX += e.movementX; this.mouseDY += e.movementY;
    });
    // touch: left thumb walks, right thumb looks, tap uses
    const stickEl = document.getElementById('stick'), nub = stickEl.firstElementChild;
    const c = this.canvas;
    c.addEventListener('touchstart', (e) => {
      e.preventDefault(); this.touch = true; document.body.classList.add('touch'); this.sound.init();
      for (const t of e.changedTouches) {
        if (this.dial) { this.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, t0: performance.now(), moved: 0 }; continue; }
        if (t.clientX < window.innerWidth * 0.42 && this.stick.id === null && t.clientY > window.innerHeight * 0.3) {
          this.stick.id = t.identifier; this.stick.ox = t.clientX; this.stick.oy = t.clientY; this.stick.x = this.stick.y = 0;
          stickEl.style.display = 'block'; stickEl.style.left = t.clientX + 'px'; stickEl.style.top = t.clientY + 'px'; nub.style.transform = '';
        } else if (!this.lookTouch) {
          this.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, t0: performance.now(), moved: 0 };
          const it = this.pick(t.clientX, t.clientY) || this.target;
          if (it && it.holdable) { this.holding = it; it.use && it.use(); }
        }
      }
    }, { passive: false });
    c.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) {
          let dx = t.clientX - this.stick.ox, dy = t.clientY - this.stick.oy; const l = Math.hypot(dx, dy), m = 50;
          if (l > m) { dx *= m / l; dy *= m / l; }
          this.stick.x = dx / m; this.stick.y = dy / m; nub.style.transform = `translate(${dx}px,${dy}px)`;
        } else if (this.lookTouch && t.identifier === this.lookTouch.id) {
          const L = this.lookTouch, dx = t.clientX - L.x, dy = t.clientY - L.y; L.x = t.clientX; L.y = t.clientY; L.moved += Math.abs(dx) + Math.abs(dy);
          if (this.dial) this.dial.apply(dx * 1.6);
          else if (!this.holding) this.player.look(dx * 0.0058, dy * 0.0058);
        }
      }
    }, { passive: false });
    const end = (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) { this.stick.id = null; this.stick.x = this.stick.y = 0; stickEl.style.display = 'none'; }
        else if (this.lookTouch && t.identifier === this.lookTouch.id) {
          const L = this.lookTouch; this.lookTouch = null;
          if (this.holding) { this.holding = null; continue; }
          if (L.moved < 14 && performance.now() - L.t0 < 450) {
            if (this.dial) { this.dial = null; continue; }
            const it = this.pick(L.sx, L.sy) || this.target;
            if (it) this.use(it);
          }
        }
      }
    };
    c.addEventListener('touchend', end, { passive: false }); c.addEventListener('touchcancel', end, { passive: false });
  }
  useDown() {
    if (this.S.ended) return;
    this.useHeld = true;
    if (this.dial) { this.dial = null; this.sound.tick(); return; }
    if (this.target) this.use(this.target);
  }
  useUp() { this.useHeld = false; this.holding = null; }
  use(it) {
    if (it.label && it.label() === null) return;
    if (it.dial && this.S.power) { this.dial = it; this.dialT = 0; this.sound.tick(); return; }
    if (it.use) it.use();
    if (it.holdable) this.holding = it;
  }

  // What is under a screen point (or the crosshair), within reach and not behind a wall.
  pick(cx, cy) {
    const v = new THREE.Vector2(cx === undefined ? 0 : (cx / window.innerWidth) * 2 - 1, cy === undefined ? 0 : -(cy / window.innerHeight) * 2 + 1);
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(v, this.camera);
    this.ray.far = 5.2;
    const meshes = this._im || (this._im = this.interactables.map((i) => i.mesh));
    const hits = this.ray.intersectObjects(meshes, false);
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    for (const h of hits) {
      const it = h.object.userData.it;
      const reach = (cx === undefined ? it.range : it.range + 0.8);
      if (h.distance > reach) continue;
      if (it.label && it.label() === null) continue;
      // wall occlusion in plan view
      let blocked = false;
      for (const c of this.player.colliders) {
        if (!c.wall || c.on === false) continue;
        let t0 = 0, t1 = h.distance - 0.14;
        for (const [oo, dd, a, b] of [[o.x, d.x, c.x0, c.x1], [o.z, d.z, c.z0, c.z1]]) {
          if (Math.abs(dd) < 1e-6) { if (oo < a || oo > b) { t0 = 1; t1 = 0; } continue; }
          let ta = (a - oo) / dd, tb = (b - oo) / dd; if (ta > tb) [ta, tb] = [tb, ta];
          t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        }
        if (t0 < t1) { blocked = true; break; }
      }
      if (!blocked) return it;
    }
    return null;
  }

  // ---------- simulation ----------
  step() {
    const S = this.S, p = this.player, K = this.keys;
    this.tick++; this.time = this.tick * DT;
    G.uTime.value = this.time;
    const overlay = !!this.ui.open;
    const inp = { f: 0, s: 0, run: false, lookX: 0, lookY: 0 };
    if (this.started && !overlay && !S.ended) {
      const ax = (K.ArrowRight ? 1 : 0) - (K.ArrowLeft ? 1 : 0), ay = (K.ArrowDown ? 1 : 0) - (K.ArrowUp ? 1 : 0);
      if (this.dial) {
        const dir = ((K.KeyD || K.ArrowRight) ? 1 : 0) - ((K.KeyA || K.ArrowLeft) ? 1 : 0);
        if (dir) { this.dialT += DT; this.dial.apply(dir * (this.dialT < 0.5 ? 40 : this.dialT < 1.4 ? 160 : 520) * DT); } else this.dialT = 0;
        if (Math.hypot(p.pos.x - this.dial.mesh.position.x, p.pos.z - this.dial.mesh.position.z) > 3) this.dial = null;
      } else {
        inp.f = ((K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0)) - this.stick.y;
        inp.s = ((K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0)) + this.stick.x;
        inp.run = !!(K.ShiftLeft || K.ShiftRight) || Math.hypot(this.stick.x, this.stick.y) > 0.92;
        inp.lookX = ax * 1.9; inp.lookY = ay * 1.3;
      }
    }
    p.frozen = !!this.dial;
    p.step(DT, inp);
    p.apply();

    if (!S.arrived && p.pos.z < 36) { S.arrived = true; }

    // generator
    const g = S.gen;
    if (g.glowReady > 0 && !g.running) { g.glowReady -= DT; if (g.glowReady <= 0) { g.glowReady = 0; g.glow = 0; } }
    if (g.cranking > 0) {
      g.cranking -= DT;
      if (g.cranking <= 0) {
        if (g.willCatch) { g.running = true; S.powerT = 1.6; this.say('She catches.', 3); }
        else this.say(!g.fuel ? 'She turns over and dies. No fuel is reaching her.' : 'She coughs white smoke and dies. Cold.', 5);
      }
    }
    g.spin = damp(g.spin, g.running ? 1 : g.cranking > 0 ? 0.35 : 0, 1.6, DT);
    if (S.powerT > 0 && !S.power) { S.powerT -= DT; if (S.powerT <= 0) { S.power = true; this.sound.lightsOn(); this.say('Lights. All across the station.', 5); } }

    if (this.doorT > 0) { this.doorT -= DT; if (this.doorT <= 0) this.world.cDoor.setOpen(true); }
    // array
    if (S.slewing > 0) {
      S.slewing = Math.max(0.01, S.slewing - DT);
      if (S.slewing <= 0.02 && !this.world.moving) {
        S.slewing = 0;
        if (this.pointingRight()) { S.aligned = true; this.sound.lock(); this.say(S.dish6 ? 'All seven dishes are on it.' : 'On source. But only six dishes moved: dish 6 shows a fault.', 6); }
        else { this.sound.deny(); this.say('The dishes settle. Nothing there but sky.', 4); }
      }
    }
    if (this.tunedNow() && !S.wasTuned) { S.wasTuned = true; this.sound.lock(); if (S.dish6) this.say('Lock. The PASS lamp comes on.', 5); else this.say('Lock, but faint. It needs the seventh dish.', 5); }
    if (!this.tunedNow() && S.wasTuned && !S.listening) S.wasTuned = false;

    // the pass
    if (S.listening) {
      S.listenT += DT;
      while (this.events.length && this.events[0].t <= S.listenT) this.events.shift().fn();
      const inside = p.pos.x > -5 && p.pos.x < 5 && p.pos.z > -17.3 && p.pos.z < -10.7;
      if (!S.ended && ((S.canLeave && !inside) || S.listenT > 90)) { S.ended = true; S.endT = 0; this.dial = null; this.releasePointer(); this.endFrom = p.pos.clone(); this.endYaw = p.yaw; this.endPitch = p.pitch; }
    }
    if (S.ended) S.endT += DT;

    // time of day follows progress
    const tt = this.todLock ?? this.todTarget();
    const e = this.sky.elev, rate = S.listening ? 0.16 : 0.24;
    if (Math.abs(tt - e) > 0.001) this.sky.set(e + clamp(tt - e, -rate * DT, rate * DT));

    this.world.update(DT);

    // what the crosshair is on
    if (this.touch && !overlay && !S.ended && this.started) {
      this.target = this.dial ? null : this.pick();   // what the centre dot is on: shown as a prompt, used by a tap that misses
      if (this.holding && this.holding.hold) this.holding.hold(DT);
    } else if (!overlay && !S.ended && this.started) {
      this.target = this.dial ? null : this.pick();
      if (this.holding && this.useHeld && this.target === this.holding && this.holding.hold) this.holding.hold(DT);
      else if (!this.useHeld) this.holding = null;
    } else {
      this.target = null;
      if (this.touch && this.holding && this.holding.hold) this.holding.hold(DT);
    }
  }

  render(dtReal) {
    const S = this.S, p = this.player, cam = this.camera;
    if (S.ended) {
      // the camera lifts away from the player
      const t = S.endT, k = 1 - Math.exp(-t * 0.09);
      const tgt = new THREE.Vector3(8, 9, -60);
      cam.position.set(this.endFrom.x + (-28 - this.endFrom.x) * k * 0.9, p.y + 1.66 + k * 30, this.endFrom.z + (64 - this.endFrom.z) * k * 0.9);
      const m = new THREE.Matrix4().lookAt(cam.position, tgt, new THREE.Vector3(0, 1, 0));
      const q = new THREE.Quaternion().setFromRotationMatrix(m);
      const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.endPitch, this.endYaw, 0, 'YXZ'));
      cam.quaternion.copy(q0).slerp(q, clamp(t / 7, 0, 1) ** 2 * (3 - 2 * clamp(t / 7, 0, 1)));
      if (t > 9 && !this._endShown) { this._endShown = true; this.ui.showEnd(); }
    }
    cam.updateMatrixWorld();
    this.sky.follow(cam.position);
    this.ui.tick(dtReal);
    this.ui.prompt(this.target && !this.ui.open ? this.target.label() : null, this.touch ? (this.target && this.target.holdable ? 'hold' : 'tap') : this.target && this.target.holdable ? 'hold E' : 'E');
    this.ui.dialHint(this.dial ? (this.touch ? `drag to turn the ${this.dial.hint} · tap to let go` : `A / D or mouse to turn the ${this.dial.hint} · E to let go`) : null);
    this.screenT -= dtReal;
    if (this.screenT <= 0) { this.screenT = 0.066; drawScreens(this.world, this); }
    // sound mix
    const inC = p.pos.x > -5 && p.pos.x < 5 && p.pos.z > -17.3 && p.pos.z < -10.7;
    const inG = p.pos.x > 11.5 && p.pos.x < 16.5 && p.pos.z > 5.7 && p.pos.z < 12.3;
    const inQ = p.pos.x > -16.8 && p.pos.x < -11.2 && p.pos.z > 1.5 && p.pos.z < 12.5;
    const dGen = Math.hypot(p.pos.x - 14.7, p.pos.z - 9);
    const genVol = S.gen.spin * clamp(0.5 / (1 + dGen * dGen * 0.02), 0, 0.5) * (inG ? 1 : 0.7) * (S.listening ? 0.35 : 1);
    this.sound.update({
      gen: genVol, genPitch: 0.45 + 0.55 * S.gen.spin, genInside: inG,
      motor: this.world.moving ? clamp(0.16 / (1 + this.world.movingDist * 0.012), 0.02, 0.16) : 0,
      rx: S.power && inC && !S.listening ? 0.5 : 0, sig: this.signalLevel() * (this.tunedNow() ? 1 : 0.8), detune: clamp(S.freq - TARGET_FREQ, -3, 3),
      hum: S.power ? (inC ? 0.02 : 0.006) : 0, indoors: inC || inG || inQ,
    });
    this.bloom.strength = 0.2 + G.uNight.value * 0.25;
    this.sky.updateEnv(this.renderer);
    this.ground.render(this.renderer, this.scene, cam);
    this.renderer.shadowMap.autoUpdate = false;
    this.composer.render();
    this.renderer.shadowMap.autoUpdate = true;
  }

  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (!this.manual) {
      if (this.mouseDX || this.mouseDY) { this.player.look(this.mouseDX * 0.0021, this.mouseDY * 0.0021); this.mouseDX = this.mouseDY = 0; }
      this.acc += dt; let n = 0;
      while (this.acc >= DT && n < 6) { this.step(); this.acc -= DT; n++; }
      if (n === 6) this.acc = 0;
      this.player.apply();
      this.render(dt);
    }
    this.frames++; this.fpsT += dt;
    if (this.fpsT >= 1) { this.fps = this.frames / this.fpsT; document.getElementById('fps').textContent = this.fps.toFixed(0) + ' fps'; this.frames = 0; this.fpsT = 0;
      // Hold the frame rate: if a whole second ran slow, render fewer pixels (never below 55 %).
      this.fpsN = (this.fpsN || 0) + 1;
      if (!this.manual && this.fpsN > 2 && this.fps < 50 && document.hasFocus()) {
        const base = Math.min(window.devicePixelRatio || 1, 1.5), cur = this.renderer.getPixelRatio();
        if (cur > base * 0.56) { const pr = Math.max(base * 0.55, cur * (this.fps < 35 ? 0.75 : 0.87)); this.renderer.setPixelRatio(pr); this.composer.setPixelRatio(pr); this.resize(); this.fpsN = 1; }
      }
    }
  }
}

const go = document.getElementById('go');
go.textContent = 'Loading…';
loadAssets().then(() => { window.__game = new Game(); go.textContent = window.__game.touch ? 'Tap to begin' : 'Click to begin'; }).catch((e) => { go.textContent = 'Could not load: ' + e.message; console.error(e); });
