// Loads the Blender-built models and gives them their real-time materials.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { G } from './sky.js';
import { noiseTex } from './noise.js';

export const A = { models: {}, tex: {}, mats: {} };

const f2 = (v) => Number(v).toFixed(3);
const v3 = (a) => `vec3(${a.map(f2).join(',')})`;

// One patch for every model surface:
//  - weathering streaks and blotches from a shared noise texture, in object space
//  - an optional triplanar texture (no UVs needed): 'replace' the colour, or 'rust' through paint
//  - baked sky visibility from the vertex colours, applied to ambient light only, so rooms are
//    dark until the sun or a lamp reaches them
export function surface(mat, o = {}) {
  const { streak = 0, blotch = 0, rough = 0.25, tint = [0.55, 0.42, 0.3], back = null, tex = null, ao = true, rustBase = 0, grain = 0.1 } = o;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFogSun = G.uFogSun; sh.uniforms.uFogFar = G.uFogFar; sh.uniforms.uSunH = G.uSunH;
    sh.uniforms.tNoise = { value: noiseTex };
    if (tex) { sh.uniforms.tTri = { value: tex.map }; if (tex.rough) sh.uniforms.tTriR = { value: tex.rough }; }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP; varying vec3 vON; varying float vAO;\n${ao ? 'attribute vec3 color;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvOP = position; vON = normal; vAO = ${ao ? 'color.r' : '1.0'};`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vOP; varying vec3 vON; varying float vAO; uniform sampler2D tNoise; float gWear;
${tex ? 'uniform sampler2D tTri;' : ''}${tex && tex.rough ? 'uniform sampler2D tTriR;' : ''}
vec3 triW(vec3 n){ vec3 w = pow(abs(n), vec3(5.0)); return w/(w.x+w.y+w.z); }
vec4 triS(sampler2D t, vec3 p, vec3 w, float s){ return texture2D(t, p.zy*s)*w.x + texture2D(t, p.xz*s)*w.y + texture2D(t, p.xy*s)*w.z; }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  {
    vec3 nn = normalize(vON);
    vec3 an = abs(nn);
    vec3 tw = triW(nn);
    vec2 side = an.x > an.z ? vOP.zy : vOP.xy;
    vec2 flat2 = an.y > 0.6 ? vOP.xz : side;
    float st = texture2D(tNoise, vec2(side.x*0.9, side.y*0.045)).z;
    float st2 = texture2D(tNoise, vec2(side.x*2.7+0.3, side.y*0.11)).z;
    float bl = texture2D(tNoise, flat2*0.23).z;
    float fine = texture2D(tNoise, flat2*2.1).w;
    float up = smoothstep(0.75, 0.2, an.y);
    float s = smoothstep(0.52, 0.80, st*0.6+st2*0.4) * up;
    gWear = clamp(s*${f2(streak)}*2.2 + smoothstep(0.5,0.85,bl)*${f2(blotch)}*1.6, 0.0, 1.0);
    ${tex && tex.mode === 'replace' ? `diffuseColor.rgb *= triS(tTri, vOP, tw, ${f2(1 / tex.scale)}).rgb * ${f2(tex.gain || 1)};` : ''}
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*${v3(tint)}, gWear);
    ${tex && tex.mode === 'rust' ? `{
      vec3 r = triS(tTri, vOP, tw, ${f2(1 / tex.scale)}).rgb;
      float rustness = clamp((r.r - r.b)*3.2, 0.0, 1.0);
      float low = ${rustBase > 0 ? `smoothstep(${f2(rustBase)}, 0.0, vOP.y + (bl-0.5)*${f2(rustBase)})` : '0.0'};
      float m = clamp(${f2(tex.amt || 0.4)}*(0.25 + s*1.3 + smoothstep(0.45,0.8,bl)*0.8) + low*1.4, 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, r*vec3(0.62,0.5,0.42), rustness*m);
      gWear = max(gWear, rustness*m);
    }` : ''}
    diffuseColor.rgb *= ${f2(1 - grain / 2)} + fine*${f2(grain)};
    ${back ? `if (!gl_FrontFacing) diffuseColor.rgb *= ${v3(back)};` : ''}
  }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  ${tex && tex.rough ? `roughnessFactor *= triS(tTriR, vOP, triW(normalize(vON)), ${f2(1 / tex.scale)}).g * 1.25;` : ''}
  roughnessFactor = clamp(roughnessFactor + gWear*${f2(rough)}, 0.05, 1.0);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  { float a = clamp(vAO, 0.0, 1.0);
    float ia = a*a + 0.24*sqrt(a)*(1.0-a) + 0.035;
    reflectedLight.indirectDiffuse *= ia; reflectedLight.indirectSpecular *= a*a;
    float dk = mix(1.0, smoothstep(0.0, 0.5, a), 0.45);
    reflectedLight.directDiffuse *= dk; reflectedLight.directSpecular *= dk; }`);
  };
  mat.customProgramCacheKey = () => JSON.stringify([streak, blotch, rough, tint, back, tex && [tex.map.uuid, tex.mode, tex.scale, tex.amt, tex.gain, !!tex.rough], ao, rustBase, grain]);
  return mat;
}

function loadTex(name, srgb) {
  const t = new THREE.TextureLoader().load(`./tex/${name}.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeMaterials() {
  const T = A.tex;
  T.rust = loadTex('rusty_metal_02_diff', true);
  T.wood = loadTex('wood_planks_grey_diff', true); T.woodR = loadTex('wood_planks_grey_rough');
  T.lino = loadTex('linoleum_brown_diff', true); T.linoR = loadTex('linoleum_brown_rough');
  const s = (color, roughness, metalness, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
  const rust = (amt, scale = 1.6) => ({ map: T.rust, mode: 'rust', scale, amt });
  const M = {
    // dish
    paint_white: surface(s(0xe6e2d8, 0.5, 0.05), { streak: 0.3, blotch: 0.14, tex: rust(0.22) }),
    panel_white: surface(s(0xece9e0, 0.36, 0.1, { side: THREE.DoubleSide }), { blotch: 0.2, tint: [0.72, 0.68, 0.62], back: [0.5, 0.52, 0.54] }),
    steel_galv: surface(s(0x8e9499, 0.42, 0.8), { streak: 0.2, blotch: 0.3, tint: [0.6, 0.45, 0.32], tex: rust(0.3) }),
    steel_dark: surface(s(0x24272a, 0.5, 0.6), {}),
    paint_yellow: surface(s(0xd9a216, 0.55, 0.1), { streak: 0.3, blotch: 0.3, tint: [0.5, 0.36, 0.25], tex: rust(0.5) }),
    paint_red: surface(s(0x9c2a1c, 0.5, 0.1), { tex: rust(0.4) }),
    concrete: surface(s(0x9d9a90, 0.95, 0), { streak: 0.5, blotch: 0.5, tint: [0.62, 0.58, 0.52] }),
    grating: surface(s(0x34373a, 0.6, 0.7, { side: THREE.DoubleSide }), {}),
    // buildings
    wall_ext: surface(s(0xd8d6cc, 0.55, 0.1), { streak: 0.4, blotch: 0.2, tex: rust(0.3, 2.2), rustBase: 0.7 }),
    wall_ext_b: surface(s(0x9fb3b0, 0.55, 0.1), { streak: 0.4, blotch: 0.25, tex: rust(0.35, 2.2), rustBase: 0.7 }),
    wall_ext_c: surface(s(0xc9b98f, 0.55, 0.1), { streak: 0.4, blotch: 0.25, tex: rust(0.4, 2.2), rustBase: 0.8 }),
    wall_int: surface(s(0xcfc8b6, 0.8, 0), { blotch: 0.25, tint: [0.8, 0.74, 0.64], streak: 0.1 }),
    ceiling: surface(s(0xc9c5b8, 0.9, 0), { blotch: 0.3, tint: [0.75, 0.7, 0.6] }),
    floor_lino: surface(s(0xb9b0a2, 0.75, 0), { tex: { map: T.lino, rough: T.linoR, mode: 'replace', scale: 2.0, gain: 1.5 }, blotch: 0.35, tint: [0.6, 0.55, 0.5] }),
    roof: surface(s(0x9a9c98, 0.5, 0.5), { streak: 0.2, blotch: 0.5, tex: rust(0.5, 2.5) }),
    trim: surface(s(0x4c5357, 0.5, 0.5), { tex: rust(0.3) }),
    frame: surface(s(0x3f464a, 0.45, 0.6), {}),
    wood: surface(s(0xcfc6b8, 0.9, 0), { tex: { map: T.wood, rough: T.woodR, mode: 'replace', scale: 1.5, gain: 1.6 }, blotch: 0.2 }),
    wood_dark: surface(s(0x8a7458, 0.85, 0), { tex: { map: T.wood, mode: 'replace', scale: 1.2, gain: 1.5 }, blotch: 0.2 }),
    metal_grey: surface(s(0x7d8387, 0.5, 0.6), { streak: 0.2, blotch: 0.2, tex: rust(0.25) }),
    metal_green: surface(s(0x4d6b55, 0.5, 0.3), { streak: 0.3, blotch: 0.3, tex: rust(0.5, 1.2), rustBase: 0.25 }),
    metal_blue: surface(s(0x3d5a78, 0.5, 0.3), { streak: 0.3, blotch: 0.3, tex: rust(0.5, 1.2) }),
    metal_red: surface(s(0x9c3a26, 0.5, 0.3), { streak: 0.3, blotch: 0.3, tex: rust(0.7, 1.0), rustBase: 0.2 }),
    metal_black: surface(s(0x1c1e20, 0.45, 0.5), {}),
    rubber: surface(s(0x161616, 0.9, 0), {}),
    plastic_cream: surface(s(0xd6cfbd, 0.55, 0), { blotch: 0.2, tint: [0.8, 0.72, 0.6] }),
    plastic_dark: surface(s(0x2a2c2e, 0.5, 0), {}),
    cloth_grey: surface(s(0x6b7480, 0.95, 0), { blotch: 0.3, tint: [0.7, 0.7, 0.7] }),
    cloth_olive: surface(s(0x6d6c4f, 0.95, 0), { blotch: 0.3, tint: [0.7, 0.7, 0.7] }),
    cloth_red: surface(s(0x8c3b30, 0.95, 0), { blotch: 0.3, tint: [0.7, 0.7, 0.7] }),
    mattress: surface(s(0xcfc8b8, 0.95, 0), { blotch: 0.4, tint: [0.8, 0.74, 0.62] }),
    paper: surface(s(0xe9e3cf, 0.9, 0), {}),
    brass: surface(s(0xb08d3c, 0.35, 0.9), { blotch: 0.4, tint: [0.5, 0.5, 0.4] }),
    enamel_white: surface(s(0xe9e6dd, 0.3, 0.05), { blotch: 0.15 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
  };
  M.emit_lamp = new THREE.MeshBasicMaterial({ color: 0x0a0a09 });
  M.emit_led = new THREE.MeshBasicMaterial({ color: 0x020503 });
  M.emit_red = new THREE.MeshBasicMaterial({ color: 0x080202 });
  // for small moving parts made in code: no baked occlusion
  const dyn = (env) => { const d = (c, r, me, o) => { const mt = surface(s(c, r, me), { ao: false, ...o }); mt.envMapIntensity = env; return mt; };
    return { metal: d(0x8e9499, 0.42, 0.8, { blotch: 0.2 }), dark: d(0x24272a, 0.5, 0.6, {}), red: d(0xa8301f, 0.45, 0.15, {}), yellow: d(0xd9a216, 0.5, 0.1, {}), green: d(0x3f8f52, 0.45, 0.15, {}),
      white: d(0xe6e2d8, 0.5, 0.05, {}), brass: d(0xb08d3c, 0.35, 0.9, {}), cloth: d(0x6d6c4f, 0.95, 0, { blotch: 0.3 }), wood: d(0xcfc6b8, 0.9, 0, { tex: { map: T.wood, mode: 'replace', scale: 1.5, gain: 1.6 } }) }; };
  A.dyn = dyn(1); A.dynIn = dyn(0.12);
  return M;
}

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader();
  const mats = (A.mats = makeMaterials());
  const names = ['dish', 'door', 'quarters', 'shed', 'control', 'yard', 'truck'];
  let done = 0;
  await Promise.all(names.map(async (n) => {
    const g = await loader.loadAsync(`./models/${n}.glb`);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      let m = mats[o.material.name];
      if (!m) { console.warn('no material for', o.material.name); m = mats.metal_grey; }
      if (!o.geometry.attributes.color && !m.isMeshBasicMaterial && m !== mats.glass) {
        // no baked occlusion on this mesh: give it white
        const n2 = o.geometry.attributes.position.count; o.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n2 * 3).fill(1), 3));
      }
      o.material = m;
      o.castShadow = m !== mats.glass; o.receiveShadow = true;
    });
    A.models[n] = g.scene;
    done++; onProgress && onProgress(done / names.length);
  }));
  return A;
}
