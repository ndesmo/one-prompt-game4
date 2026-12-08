// Procedural sky that moves from golden hour to a starry night, driven by sun elevation.
// Also owns the sun/ambient lights and the directional fog shared by every material.
import * as THREE from 'three';
import { DEG, lerp, clamp } from './util.js';
import { noiseTex } from './noise.js';

// Horizontal direction of the sunset, as seen walking in from the truck (-z is ahead).
export const SUN_H = new THREE.Vector3(-0.42, 0, -0.91).normalize();

// Shared uniforms: every material in the scene reads the same objects.
export const G = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3() },
  uSunH: { value: SUN_H.clone() },
  uSunCol: { value: new THREE.Color() },
  uFogSun: { value: new THREE.Color() },
  uFogFar: { value: new THREE.Color() },
  uZenith: { value: new THREE.Color() },
  uStars: { value: 0 },
  uNight: { value: 0 },
  tNoise: { value: noiseTex },
};

// Keyframes by sun elevation in degrees. Colours are linear, pre-tonemap.
const KEYS = [
  { e: 10, zen: [0.05, 0.14, 0.40], hs: [1.0, 0.70, 0.36], hf: [0.34, 0.42, 0.60], sun: [1.0, 0.70, 0.42], si: 3.6, amb: 0.75, st: 0 },
  { e: 5, zen: [0.045, 0.12, 0.36], hs: [1.0, 0.56, 0.22], hf: [0.34, 0.36, 0.54], sun: [1.0, 0.56, 0.26], si: 3.4, amb: 0.68, st: 0 },
  { e: 1, zen: [0.04, 0.09, 0.30], hs: [1.0, 0.40, 0.12], hf: [0.30, 0.27, 0.46], sun: [1.0, 0.42, 0.16], si: 2.2, amb: 0.55, st: 0.03 },
  { e: -3, zen: [0.028, 0.055, 0.22], hs: [0.95, 0.30, 0.11], hf: [0.18, 0.16, 0.36], sun: [1.0, 0.45, 0.25], si: 0.42, amb: 0.40, st: 0.3 },
  { e: -7, zen: [0.018, 0.034, 0.14], hs: [0.55, 0.2, 0.16], hf: [0.08, 0.09, 0.22], sun: [0.6, 0.4, 0.5], si: 0.16, amb: 0.26, st: 0.75 },
  { e: -13, zen: [0.006, 0.011, 0.045], hs: [0.16, 0.085, 0.15], hf: [0.022, 0.03, 0.08], sun: [0.4, 0.45, 0.7], si: 0.1, amb: 0.16, st: 1 },
];

export function skyParams(e) {
  e = clamp(e, KEYS[KEYS.length - 1].e, KEYS[0].e);
  let i = 0;
  while (i < KEYS.length - 2 && e < KEYS[i + 1].e) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = (a.e - e) / (a.e - b.e);
  const mix3 = (p, q) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
  return {
    zen: mix3(a.zen, b.zen), hs: mix3(a.hs, b.hs), hf: mix3(a.hf, b.hf), sun: mix3(a.sun, b.sun),
    si: lerp(a.si, b.si, t), amb: lerp(a.amb, b.amb, t), st: lerp(a.st, b.st, t),
  };
}

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w * 0.99999;
}`;

const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform float uTime, uStars, uNight;
uniform vec3 uSunDir, uSunH, uSunCol, uFogSun, uFogFar, uZenith;
uniform sampler2D tNoise;

float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float hash31(vec3 p){ p = fract(p*vec3(443.897,441.423,437.195)); p += dot(p, p.yzx+19.19); return fract((p.x+p.y)*p.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return texture2D(tNoise, p*0.031).z*0.55 + texture2D(tNoise, p*0.083+vec2(0.37,0.11)).z*0.30 + texture2D(tNoise, p*0.23+vec2(0.71,0.53)).z*0.15; }

vec3 starLayer(vec3 d, float scale, float thresh){
  vec3 p = d*scale; vec3 ip = floor(p); vec3 fp = fract(p)-0.5;
  float h = hash31(ip);
  if (h < thresh) return vec3(0.0);
  vec3 off = vec3(hash31(ip+11.0), hash31(ip+23.0), hash31(ip+37.0))-0.5;
  float dist = length(fp - off*0.6);
  float b = (h-thresh)/(1.0-thresh);
  float tw = 0.75 + 0.25*sin(uTime*(1.5+b*4.0) + h*100.0);
  float core = smoothstep(0.09, 0.0, dist) * (0.35 + b*b*2.4) * tw;
  vec3 tint = mix(vec3(1.0,0.82,0.65), vec3(0.7,0.82,1.0), hash31(ip+5.0));
  return tint*core;
}

void main(){
  vec3 d = normalize(vDir);
  float below = step(d.y, -0.0001);
  d.y = abs(d.y);
  float y = d.y;
  vec2 dh = normalize(d.xz + 1e-5);
  float sunward = max(dot(dh, uSunH.xz), 0.0);
  float sw = pow(sunward, 3.0);
  vec3 horizon = mix(uFogFar, uFogSun, sw);
  float ay = max(y, 0.0);
  // gradient: horizon band, then mid, then zenith
  float t = 1.0 - exp(-ay*5.5);
  vec3 col = mix(horizon, uZenith, t);
  // warm upper glow around the sun's azimuth
  float glow = pow(max(dot(d, normalize(uSunDir + vec3(0.0,0.10,0.0))), 0.0), 6.0);
  col += uFogSun * glow * 0.42 * (1.0 - uNight*0.6);
  // sun disc and halo
  float sd = max(dot(d, uSunDir), 0.0);
  float disc = smoothstep(0.99962, 0.99982, sd);
  col += uSunCol * (disc*14.0 + pow(sd, 900.0)*1.6 + pow(sd, 60.0)*0.22) * step(-0.02, y);

  // high cirrus, lit from below near the sun
  if (y > 0.015) {
    vec2 cp = d.xz / (y + 0.12);
    float c = fbm(cp*vec2(0.55,1.5) + vec2(uTime*0.004, 3.0));
    float c2 = fbm(cp*vec2(1.6,3.9) + vec2(-uTime*0.006, 9.0));
    float dens = smoothstep(0.50, 0.82, c*0.72 + c2*0.38) * smoothstep(0.015, 0.14, y) * (1.0 - smoothstep(0.55, 0.95, y)*0.7);
    vec3 lit = mix(uFogFar*0.75 + uZenith*0.35, uFogSun*1.9 + uSunCol*0.35, pow(sunward, 1.6)*(1.0-smoothstep(0.0,0.6,y)*0.6));
    col = mix(col, lit, dens*0.7);
  }

  // stars and a faint band of milky way
  if (uStars > 0.001 && y > -0.02) {
    vec3 s = starLayer(d, 130.0, 0.90) + starLayer(d, 260.0, 0.93)*0.6 + starLayer(d, 60.0, 0.975)*1.7;
    vec3 axis = normalize(vec3(0.55, 0.45, -0.7));
    float band = 1.0 - abs(dot(d, axis));
    band = pow(clamp(band, 0.0, 1.0), 9.0);
    float mw = band * (0.45 + fbm(d.xz*5.0 + d.y*3.0)*0.9);
    vec3 mwc = vec3(0.34,0.38,0.58)*mw*0.16 + starLayer(d, 420.0, 0.80)*band*0.8;
    float fade = smoothstep(0.0, 0.22, y) ;
    col += (s + mwc) * uStars * fade * (1.0 - glow*0.8);
  }
  col *= mix(1.0, 0.5, below);
  gl_FragColor = vec4(col, 1.0);
}`;

export class Sky {
  constructor(scene) {
    this.elev = 7;
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(3000, 48, 24),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide,
        depthWrite: false, depthTest: true, fog: false,
        uniforms: G,
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    scene.add(this.mesh);

    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 500;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.06;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    scene.add(this.hemi);
    this.fog = new THREE.FogExp2(0xffffff, 0.0011);
    scene.fog = this.fog;
    // image-based light from the sky itself
    this.envScene = new THREE.Scene();
    const em = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), this.mesh.material); em.frustumCulled = false; this.envScene.add(em);
    this.envElev = 999; this.envRT = null; this.scene = scene;
    this.set(this.elev);
  }

  updateEnv(renderer, force) {
    if (!force && Math.abs(this.elev - this.envElev) < 0.35) return;
    this.envElev = this.elev;
    if (!this.pmrem) this.pmrem = new THREE.PMREMGenerator(renderer);
    const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 200);
    this.scene.environment = rt.texture;
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt;
  }

  set(e) {
    this.elev = e;
    const p = skyParams(e);
    const ce = Math.cos(e * DEG), se = Math.sin(e * DEG);
    G.uSunDir.value.set(SUN_H.x * ce, se, SUN_H.z * ce).normalize();
    G.uSunCol.value.setRGB(p.sun[0], p.sun[1], p.sun[2]);
    G.uFogSun.value.setRGB(p.hs[0], p.hs[1], p.hs[2]);
    G.uFogFar.value.setRGB(p.hf[0], p.hf[1], p.hf[2]);
    G.uZenith.value.setRGB(p.zen[0], p.zen[1], p.zen[2]);
    G.uStars.value = p.st;
    G.uNight.value = clamp((1 - e) / 12, 0, 1);
    // Light: the sun while it is up, then the afterglow as a soft low key from the same side.
    const le = Math.max(e, 4.0);
    const lc = Math.cos(le * DEG), ls = Math.sin(le * DEG);
    this.lightDir = new THREE.Vector3(SUN_H.x * lc, ls, SUN_H.z * lc).normalize();
    this.sun.color.setRGB(p.sun[0], p.sun[1], p.sun[2]);
    this.sun.intensity = p.si;
    this.hemi.color.setRGB(p.zen[0] * 1.0 + p.hf[0] * 0.7 + p.hs[0] * 0.5, p.zen[1] * 1.0 + p.hf[1] * 0.7 + p.hs[1] * 0.5, p.zen[2] * 1.0 + p.hf[2] * 0.7 + p.hs[2] * 0.5);
    this.hemi.groundColor.setRGB(p.hs[0] * 0.5 + p.hf[0] * 0.35, p.hs[1] * 0.5 + p.hf[1] * 0.35, p.hs[2] * 0.5 + p.hf[2] * 0.35);
    this.hemi.intensity = 0.18 * p.amb + 0.06;
    this.fog.color.setRGB(p.hf[0], p.hf[1], p.hf[2]);
  }

  // Keep sky and shadow frustum centred on the viewer.
  follow(camPos) {
    this.mesh.position.copy(camPos);
    const cx = Math.round(camPos.x / 4) * 4, cz = Math.round(camPos.z / 4) * 4;
    this.sun.target.position.set(cx, 0, cz);
    this.sun.position.set(cx + this.lightDir.x * 200, this.lightDir.y * 200, cz + this.lightDir.z * 200);
    this.sun.target.updateMatrixWorld();
  }
}

// Directional fog for every built-in material: orange toward the sunset, blue away from it.
export function installFog() {
  THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogDir;
#endif`;
  THREE.ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogDir = transpose(mat3(viewMatrix)) * mvPosition.xyz;
#endif`;
  THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogDir;
  uniform float fogDensity;
  uniform vec3 uFogSun;
  uniform vec3 uFogFar;
  uniform vec3 uSunH;
#endif`;
  THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  vec2 fdh = normalize(vFogDir.xz + 1e-5);
  float fsw = pow(max(dot(fdh, uSunH.xz), 0.0), 3.0);
  gl_FragColor.rgb = mix( gl_FragColor.rgb, mix(uFogFar, uFogSun, fsw), fogFactor );
#endif`;
  THREE.Material.prototype.onBeforeCompile = function (shader) {
    shader.uniforms.uFogSun = G.uFogSun;
    shader.uniforms.uFogFar = G.uFogFar;
    shader.uniforms.uSunH = G.uSunH;
  };
}
