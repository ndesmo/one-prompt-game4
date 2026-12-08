// The salt pan: one surface that is dry salt on the compound's island and a thin mirror of
// water everywhere else, with a planar reflection and ripples from footsteps.
import * as THREE from 'three';
import { G } from './sky.js';
import { smoothstep } from './util.js';

export const ISLAND = { x: 0, z: -2, r0: 25, r1: 37 };

// Height of the salt bed relative to the water surface (y = 0). Mirrored in the shader.
export function bedHeight(x, z) {
  const dx = x - ISLAND.x, dz = (z - ISLAND.z) * 0.86;
  const ang = Math.atan2(dz, dx);
  const d = Math.hypot(dx, dz) + Math.sin(ang * 3.0 + 1.3) * 2.2 + Math.sin(ang * 7.0) * 0.8;
  return 0.17 * smoothstep(ISLAND.r1, ISLAND.r0, d) - 0.05;
}

const MAX_RIPPLES = 12;

export class PlanarReflection {
  constructor(w, h) {
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 0 });
    this.cam = new THREE.PerspectiveCamera();
    this.matrix = new THREE.Matrix4();
    this._v = { n: new THREE.Vector3(0, 1, 0), cp: new THREE.Vector3(), view: new THREE.Vector3(), rot: new THREE.Matrix4(), look: new THREE.Vector3(), target: new THREE.Vector3(), plane: new THREE.Plane(), clip: new THREE.Vector4(), q: new THREE.Vector4(), origin: new THREE.Vector3(0, 0, 0) };
  }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(renderer, scene, camera, hide) {
    const v = this._v, vc = this.cam;
    v.cp.setFromMatrixPosition(camera.matrixWorld);
    if (v.cp.y <= 0.01) return;
    v.view.subVectors(v.origin, v.cp).reflect(v.n).negate().add(v.origin);
    v.rot.extractRotation(camera.matrixWorld);
    v.look.set(0, 0, -1).applyMatrix4(v.rot).add(v.cp);
    v.target.subVectors(v.origin, v.look).reflect(v.n).negate().add(v.origin);
    vc.position.copy(v.view);
    vc.up.set(0, 1, 0).applyMatrix4(v.rot).reflect(v.n);
    vc.lookAt(v.target);
    vc.far = camera.far; vc.near = camera.near;
    vc.updateMatrixWorld();
    vc.projectionMatrix.copy(camera.projectionMatrix);
    vc.matrixWorldInverse.copy(vc.matrixWorld).invert();
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.matrix.multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    // Oblique near plane so nothing below the water gets into the reflection.
    v.plane.setFromNormalAndCoplanarPoint(v.n, v.origin).applyMatrix4(vc.matrixWorldInverse);
    v.clip.set(v.plane.normal.x, v.plane.normal.y, v.plane.normal.z, v.plane.constant);
    const pm = vc.projectionMatrix, q = v.q;
    q.x = (Math.sign(v.clip.x) + pm.elements[8]) / pm.elements[0];
    q.y = (Math.sign(v.clip.y) + pm.elements[9]) / pm.elements[5];
    q.z = -1.0;
    q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    v.clip.multiplyScalar(2.0 / v.clip.dot(q));
    pm.elements[2] = v.clip.x; pm.elements[6] = v.clip.y;
    pm.elements[10] = v.clip.z + 1.0 - 0.003; pm.elements[14] = v.clip.w;

    const vis = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, vc);
    renderer.setRenderTarget(prevRT);
    hide.forEach((o, i) => (o.visible = vis[i]));
  }
}

function makeNoiseTexture() {
  // Tileable soft noise used for water wind ripples and salt grain.
  const N = 256, data = new Uint8Array(N * N * 4);
  let s = 1234567;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const layers = [8, 16, 32, 64].map((f) => { const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = rnd(); return { f, g }; });
  const sample = (L, u, v) => {
    const x = u * L.f, y = v * L.f; const x0 = Math.floor(x), y0 = Math.floor(y);
    let fx = x - x0, fy = y - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const at = (i, j) => L.g[((j % L.f + L.f) % L.f) * L.f + ((i % L.f + L.f) % L.f)];
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
  };
  const h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N;
    h[j * N + i] = sample(layers[0], u, v) * 0.5 + sample(layers[1], u, v) * 0.27 + sample(layers[2], u, v) * 0.15 + sample(layers[3], u, v) * 0.08;
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const hx = h[j * N + ((i + 1) % N)] - h[j * N + ((i + N - 1) % N)];
    const hy = h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i];
    const o = (j * N + i) * 4;
    data[o] = Math.max(0, Math.min(255, 128 + hx * 900));
    data[o + 1] = Math.max(0, Math.min(255, 128 + hy * 900));
    data[o + 2] = h[j * N + i] * 255;
    data[o + 3] = rnd() * 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

export class Ground {
  constructor(scene, renderer) {
    this.refl = new PlanarReflection(960, 540);
    this.ripples = [];
    for (let i = 0; i < MAX_RIPPLES; i++) this.ripples.push(new THREE.Vector4(0, 0, -100, 0));
    this.ripIdx = 0;
    this.noise = makeNoiseTexture();
    this.uniforms = {
      tRefl: { value: this.refl.rt.texture },
      uReflMatrix: { value: this.refl.matrix },
      tNoise: { value: this.noise },
      uRip: { value: this.ripples },
      uIsland: { value: new THREE.Vector4(ISLAND.x, ISLAND.z, ISLAND.r0, ISLAND.r1) },
      uTime: G.uTime, uSunDir: G.uSunDir, uSunCol: G.uSunCol, uNight: G.uNight,
      uFogSun: G.uFogSun, uFogFar: G.uFogFar, uSunH: G.uSunH,
    };

    // Fine grid over the compound, coarse skirt out to the horizon.
    const inner = new THREE.PlaneGeometry(200, 200, 200, 200);
    inner.rotateX(-Math.PI / 2);
    const p = inner.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, Math.max(0, bedHeight(p.getX(i), p.getZ(i))));
    inner.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
    mat.onBeforeCompile = (sh) => this._patch(sh);
    mat.customProgramCacheKey = () => 'ground';
    this.mesh = new THREE.Mesh(inner, mat);
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);

    const R = 3600, H = 100;
    const pos = [], idx = [];
    const ring = [[-H, -H], [H, -H], [H, H], [-H, H]];
    const outer = [[-R, -R], [R, -R], [R, R], [-R, R]];
    for (const [x, z] of ring) pos.push(x, 0, z);
    for (const [x, z] of outer) pos.push(x, 0, z);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; idx.push(i, j, i + 4, j, j + 4, i + 4); }
    const og = new THREE.BufferGeometry();
    og.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    og.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    og.setIndex(idx);
    this.skirt = new THREE.Mesh(og, mat);
    this.skirt.receiveShadow = true;
    this.skirt.frustumCulled = false;
    scene.add(this.skirt);
  }

  addRipple(x, z, time, strength = 1) {
    this.ripples[this.ripIdx].set(x, z, time, strength);
    this.ripIdx = (this.ripIdx + 1) % MAX_RIPPLES;
  }

  render(renderer, scene, camera) {
    this.refl.render(renderer, scene, camera, [this.mesh, this.skirt]);
  }

  _patch(sh) {
    Object.assign(sh.uniforms, this.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vWP;
uniform sampler2D tRefl, tNoise;
uniform mat4 uReflMatrix;
uniform vec4 uRip[${MAX_RIPPLES}];
uniform vec4 uIsland;
uniform float uTime, uNight;
uniform vec3 uSunDir, uSunCol;
float gBed; float gWater; vec3 gWN; float gRidge;
vec2 h22(vec2 p){ p = vec2(dot(p,vec2(127.1,311.7)), dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
// Voronoi: x = distance to nearest edge, y = cell random
vec2 voro(vec2 x){
  vec2 n = floor(x), f = fract(x); vec2 mg, mr; float md = 8.0; vec2 mid;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 o=h22(n+g); vec2 r=g+o-f; float d=dot(r,r); if(d<md){md=d;mr=r;mg=g;mid=n+g;} }
  md = 8.0;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(float(i),float(j)); vec2 o=h22(n+g); vec2 r=g+o-f; if(dot(mr-r,mr-r)>0.00001) md=min(md, dot(0.5*(mr+r), normalize(r-mr))); }
  return vec2(md, h22(mid).x);
}
float bedH(vec2 p){
  vec2 dd = vec2(p.x-uIsland.x, (p.y-uIsland.y)*0.86);
  float ang = atan(dd.y, dd.x);
  float d = length(dd) + sin(ang*3.0+1.3)*2.2 + sin(ang*7.0)*0.8;
  return 0.17*smoothstep(uIsland.w, uIsland.z, d) - 0.05;
}`)
      .replace('#include <map_fragment>', /* glsl */ `
  {
    vec2 p = vWP.xz;
    float dist = length(vWP - cameraPosition);
    gBed = bedH(p);
    vec4 nz = texture2D(tNoise, p*0.07);
    vec4 nz2 = texture2D(tNoise, p*0.9);
    vec2 warp = (nz.xy-0.5)*0.9;
    vec2 v = voro(p*0.62 + warp);
    float far = smoothstep(90.0, 30.0, dist);
    gRidge = smoothstep(0.075, 0.0, v.x) * far;
    float ridgeSoft = smoothstep(0.30, 0.0, v.x) * far;
    vec3 plate = mix(vec3(0.74,0.72,0.69), vec3(0.86,0.84,0.80), v.y);
    plate *= 0.90 + nz2.z*0.22;
    plate = mix(plate, vec3(0.62,0.57,0.50), smoothstep(0.55,0.9,nz.z)*0.35);
    vec3 salt = mix(plate, vec3(0.97,0.96,0.94), gRidge*0.9 + ridgeSoft*0.18);
    // fine crystalline sparkle up close
    salt *= 0.94 + nz2.w*0.12*smoothstep(12.0, 2.0, dist);
    // water presence and a damp, darker shoreline band
    gWater = smoothstep(0.004, -0.012, gBed + (nz.z-0.5)*0.02 + gRidge*0.012);
    float damp = smoothstep(0.07, 0.0, gBed + (nz.z-0.5)*0.03);
    salt *= mix(1.0, 0.62, damp*(1.0-gWater));
    // submerged salt: slightly darker, cooler
    salt = mix(salt, salt*vec3(0.60,0.68,0.74), gWater);
    diffuseColor.rgb = salt;
  }`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
  {
    vec2 p = vWP.xz;
    float dist = length(vWP - cameraPosition);
    // wind ripples: nearly still, with slow gust patches
    vec2 w1 = texture2D(tNoise, p*0.11 + vec2(uTime*0.012, uTime*0.007)).xy-0.5;
    vec2 w2 = texture2D(tNoise, p*0.43 - vec2(uTime*0.021, -uTime*0.016)).xy-0.5;
    float gust = texture2D(tNoise, p*0.006 + vec2(uTime*0.004, 0.0)).z;
    vec2 wn = (w1*0.9 + w2*0.5) * (0.018 + 0.07*smoothstep(0.45,0.8,gust));
    // footsteps
    for (int i=0;i<${MAX_RIPPLES};i++){
      vec4 r = uRip[i]; float age = uTime - r.z;
      if (age < 0.0 || age > 4.5) continue;
      vec2 dv = p - r.xy; float dl = length(dv);
      float rad = age*0.85 + 0.08;
      float wv = dl - rad;
      float env = r.w * exp(-age*1.05) * exp(-wv*wv*9.0) * smoothstep(4.5, 3.0, age);
      wn += (dv/max(dl,0.001)) * sin(wv*22.0) * env * 0.30;
    }
    wn *= smoothstep(260.0, 20.0, dist)*0.85 + 0.15;
    gWN = normalize(vec3(wn.x, 1.0, wn.y));
    // salt micro relief on dry ground
    vec2 e = vec2(0.02, 0.0);
    vec2 warp = (texture2D(tNoise, p*0.07).xy-0.5)*0.9;
    float h0 = smoothstep(0.30,0.0,voro(p*0.62+warp).x);
    float hx = smoothstep(0.30,0.0,voro((p+e.xy)*0.62+warp).x);
    float hz = smoothstep(0.30,0.0,voro((p+e.yx)*0.62+warp).x);
    vec2 grain = texture2D(tNoise, p*1.7).xy-0.5;
    float nearF = smoothstep(40.0, 8.0, dist);
    vec3 nW = normalize(vec3(-(hx-h0)*1.1*nearF + grain.x*0.35*nearF, 1.0, -(hz-h0)*1.1*nearF + grain.y*0.35*nearF));
    nW = normalize(mix(nW, vec3(0.0,1.0,0.0), gWater*0.6));
    normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
  }`)
      .replace('#include <opaque_fragment>', /* glsl */ `
  {
    vec3 V = normalize(cameraPosition - vWP);
    float dist = length(vWP - cameraPosition);
    vec4 rc = uReflMatrix * vec4(vWP, 1.0);
    vec2 ruv = rc.xy / rc.w + gWN.xz * vec2(0.55, 1.1) * (1.0 / (1.0 + dist*0.02));
    vec3 refl = texture2D(tRefl, clamp(ruv, 0.001, 0.999)).rgb;
    float cosT = clamp(dot(V, gWN), 0.0, 1.0);
    float F = 0.035 + 0.965*pow(1.0 - cosT, 4.2);
    // sun glitter on the ripples
    vec3 Hh = normalize(V + uSunDir);
    float spec = pow(max(dot(gWN, Hh), 0.0), 900.0) * step(0.0, uSunDir.y + 0.02);
    vec3 water = mix(outgoingLight, refl, F) + uSunCol * spec * 6.0;
    outgoingLight = mix(outgoingLight, water, gWater);
  }
#include <opaque_fragment>`);
  }
}
