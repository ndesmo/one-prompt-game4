// Loads the Blender-built models and gives them their real-time materials.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { G } from './sky.js';
import { noiseTex } from './noise.js';

export const A = { models: {}, tex: {} };

// Painted and galvanised surfaces get streaks and blotches from a shared noise texture,
// sampled in object space so the weathering turns with the part.
export function weathered(mat, { streak = 0.3, blotch = 0.2, rough = 0.25, scale = 1, tint = [0.55, 0.42, 0.3], back = null } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFogSun = G.uFogSun; sh.uniforms.uFogFar = G.uFogFar; sh.uniforms.uSunH = G.uSunH;
    sh.uniforms.tNoise = { value: noiseTex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON; uniform sampler2D tNoise; float gWear;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  {
    vec3 an = abs(normalize(vON));
    // object space from Blender export: y is up
    vec2 side = an.x > an.z ? vOP.zy : vOP.xy;
    float st = texture2D(tNoise, vec2(side.x*0.9, side.y*0.045)*${scale.toFixed(2)}).z;
    float st2 = texture2D(tNoise, vec2(side.x*2.7+0.3, side.y*0.11)*${scale.toFixed(2)}).z;
    float bl = texture2D(tNoise, (an.y > 0.6 ? vOP.xz : side)*0.23*${scale.toFixed(2)}).z;
    float fine = texture2D(tNoise, (an.y > 0.6 ? vOP.xz : side)*2.1).w;
    float up = smoothstep(0.75, 0.2, an.y);
    float s = smoothstep(0.52, 0.80, st*0.6+st2*0.4) * up;
    gWear = clamp(s*${streak.toFixed(2)}*2.2 + smoothstep(0.5,0.85,bl)*${blotch.toFixed(2)}*1.6, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(${tint.map((v) => v.toFixed(2)).join(',')}), gWear);
    diffuseColor.rgb *= 0.93 + fine*0.1;
    ${back ? `if (!gl_FrontFacing) diffuseColor.rgb *= vec3(${back.join(',')});` : ''}
  }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor + gWear*${rough.toFixed(2)} , 0.05, 1.0);`);
  };
  mat.customProgramCacheKey = () => `w${streak}${blotch}${rough}${scale}${tint.join()}${back}`;
  return mat;
}

export function makeMaterials() {
  const s = (color, roughness, metalness, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, vertexColors: true, ...o });
  return {
    paint_white: weathered(s(0xe6e2d8, 0.5, 0.05), { streak: 0.34, blotch: 0.16 }),
    panel_white: weathered(s(0xece9e0, 0.36, 0.1, { side: THREE.DoubleSide }), { streak: 0.0, blotch: 0.2, tint: [0.72, 0.68, 0.62], back: ['0.50', '0.52', '0.54'] }),
    panel_back: weathered(s(0x9a9c9b, 0.5, 0.35), { streak: 0.0, blotch: 0.3 }),
    steel_galv: weathered(s(0x8e9499, 0.42, 0.8), { streak: 0.2, blotch: 0.3, tint: [0.6, 0.45, 0.32] }),
    steel_dark: s(0x24272a, 0.5, 0.6),
    paint_yellow: weathered(s(0xd9a216, 0.55, 0.1), { streak: 0.3, blotch: 0.3, tint: [0.5, 0.36, 0.25] }),
    paint_red: s(0x9c2a1c, 0.5, 0.1),
    concrete: weathered(s(0x9d9a90, 0.95, 0), { streak: 0.5, blotch: 0.5, tint: [0.62, 0.58, 0.52] }),
    grating: s(0x34373a, 0.6, 0.7, { side: THREE.DoubleSide }),
  };
}

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader();
  const mats = (A.mats = makeMaterials());
  const names = ['dish'];
  let done = 0;
  await Promise.all(names.map(async (n) => {
    const g = await loader.loadAsync(`./models/${n}.glb`);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = mats[o.material.name];
      if (m) o.material = m; else console.warn('no material for', o.material.name);
      if (!o.geometry.attributes.color) o.material = o.material.clone(), (o.material.vertexColors = false);
      o.castShadow = true; o.receiveShadow = true;
    });
    A.models[n] = g.scene;
    done++; onProgress && onProgress(done / names.length);
  }));
  return A;
}
