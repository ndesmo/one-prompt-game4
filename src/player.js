// First-person walker: fixed-step movement, circle-vs-box collision, head bob, footsteps.
import * as THREE from 'three';
import { clamp, damp, DEG } from './util.js';
import { bedHeight } from './ground.js';

export const EYE = 1.66;
const RADIUS = 0.34;

export class Player {
  constructor(camera) {
    this.camera = camera;
    this.pos = new THREE.Vector3(0, 0, 118);
    this.vel = new THREE.Vector3();
    this.yaw = 0;      // radians; 0 looks down -z
    this.pitch = 0;
    this.y = 0;        // smoothed feet height
    this.bob = 0; this.bobAmt = 0; this.stepPhase = 0;
    this.surface = 'water';
    this.frozen = false;
    this.colliders = []; // {x0,x1,z0,z1,on}
    this.circles = [];   // {x,z,r}
    this.floors = [];    // {x0,x1,z0,z1,y,type}
    this.onStep = null;
    this.landKick = 0;
    this.sway = 0;
  }

  groundAt(x, z) {
    let y = Math.max(0, bedHeight(x, z));
    let type = bedHeight(x, z) < -0.002 ? 'water' : 'salt';
    for (const f of this.floors) {
      if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && f.y >= y) { y = f.y; type = f.type; }
    }
    return { y, type };
  }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = clamp(this.pitch - dy, -85 * DEG, 85 * DEG);
  }

  // input: {f, s, run, lookX, lookY} with f/s in -1..1
  step(dt, input) {
    if (input.lookX || input.lookY) this.look(input.lookX * dt, input.lookY * dt);
    let f = this.frozen ? 0 : input.f, s = this.frozen ? 0 : input.s;
    const len = Math.hypot(f, s);
    if (len > 1) { f /= len; s /= len; }
    const speed = input.run ? 5.6 : 3.1;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = (-sin * f + cos * s) * speed, wz = (-cos * f - sin * s) * speed;
    const accel = len > 0 ? 11 : 9;
    this.vel.x = damp(this.vel.x, wx, accel, dt);
    this.vel.z = damp(this.vel.z, wz, accel, dt);
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;

    for (let it = 0; it < 2; it++) {
      for (const c of this.colliders) {
        if (c.on === false) continue;
        const px = clamp(nx, c.x0, c.x1), pz = clamp(nz, c.z0, c.z1);
        let dx = nx - px, dz = nz - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 < RADIUS * RADIUS) {
          if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = px + (dx / d) * RADIUS; nz = pz + (dz / d) * RADIUS; }
          else {
            // inside the box: push out through the nearest face
            const l = nx - c.x0, r = c.x1 - nx, b = nz - c.z0, t = c.z1 - nz;
            const m = Math.min(l, r, b, t);
            if (m === l) nx = c.x0 - RADIUS; else if (m === r) nx = c.x1 + RADIUS; else if (m === b) nz = c.z0 - RADIUS; else nz = c.z1 + RADIUS;
          }
        }
      }
      for (const c of this.circles) {
        const dx = nx - c.x, dz = nz - c.z, d = Math.hypot(dx, dz), R = c.r + RADIUS;
        if (d < R && d > 1e-6) { nx = c.x + (dx / d) * R; nz = c.z + (dz / d) * R; }
      }
    }
    // keep the player on the map
    const far = Math.hypot(nx, nz + 20);
    if (far > 185) { nx *= 185 / far; nz = (nz + 20) * (185 / far) - 20; }
    const moved = Math.hypot(nx - this.pos.x, nz - this.pos.z);
    this.pos.x = nx; this.pos.z = nz;

    const g = this.groundAt(nx, nz);
    this.surface = g.type;
    const prevY = this.y;
    this.y = damp(this.y, g.y, 14, dt);
    if (g.y < prevY - 0.05) this.landKick = Math.min(0.05, this.landKick + (prevY - g.y) * 0.02);
    this.landKick = damp(this.landKick, 0, 8, dt);

    // head bob and footsteps
    const v = moved / dt;
    this.bobAmt = damp(this.bobAmt, clamp(v / 3.1, 0, 1.4), 8, dt);
    const stride = input.run ? 1.15 : 0.82;
    const before = this.stepPhase;
    this.stepPhase += moved / stride;
    if (Math.floor(this.stepPhase) !== Math.floor(before) && this.onStep) this.onStep(this.surface, v);
    const ph = this.stepPhase * Math.PI;
    this.bob = Math.abs(Math.sin(ph)) * 0.045 * this.bobAmt;
    this.sway = Math.sin(ph) * 0.012 * this.bobAmt;
  }

  apply() {
    const c = this.camera;
    c.position.set(this.pos.x, this.y + EYE - this.bob * 0.9 - this.landKick, this.pos.z);
    c.rotation.set(0, 0, 0, 'YXZ');
    c.rotation.y = this.yaw;
    c.rotation.x = this.pitch;
    c.rotation.z = this.sway * 0.35;
    c.position.x += Math.cos(this.yaw) * this.sway;
    c.position.z += -Math.sin(this.yaw) * this.sway;
  }
}
