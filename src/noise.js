import * as THREE from 'three';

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


export const noiseTex = makeNoiseTexture();
