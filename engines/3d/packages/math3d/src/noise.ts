// 种子 value noise / fBm：整数哈希 + 五次 fade 三线性插值；输出落在 [-1, 1]。
// 用于地形起伏、巡逻扰动、程序化摆放；禁止在需要跨引擎逐位一致的规则中使用（三角函数同理）。

function hash2(ix: number, iy: number, seed: number): number {
  let h = seed | 0;
  h = Math.imul(h ^ Math.imul(ix | 0, 0x27d4eb2d), 0x85ebca6b);
  h = Math.imul(h ^ Math.imul(iy | 0, 0x165667b1), 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return h >>> 0;
}

function hash3(ix: number, iy: number, iz: number, seed: number): number {
  let h = seed | 0;
  h = Math.imul(h ^ Math.imul(ix | 0, 0x27d4eb2d), 0x85ebca6b);
  h = Math.imul(h ^ Math.imul(iy | 0, 0x165667b1), 0xc2b2ae35);
  h = Math.imul(h ^ Math.imul(iz | 0, 0x9e3779b1), 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return h >>> 0;
}

function lattice(h: number): number {
  return (h / 4294967295) * 2 - 1;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function valueNoise2D(x: number, y: number, seed = 0): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = fade(x - x0);
  const ty = fade(y - y0);
  const c00 = lattice(hash2(x0, y0, seed));
  const c10 = lattice(hash2(x0 + 1, y0, seed));
  const c01 = lattice(hash2(x0, y0 + 1, seed));
  const c11 = lattice(hash2(x0 + 1, y0 + 1, seed));
  return mix(mix(c00, c10, tx), mix(c01, c11, tx), ty);
}

export function valueNoise3D(x: number, y: number, z: number, seed = 0): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const tx = fade(x - x0);
  const ty = fade(y - y0);
  const tz = fade(z - z0);
  const c000 = lattice(hash3(x0, y0, z0, seed));
  const c100 = lattice(hash3(x0 + 1, y0, z0, seed));
  const c010 = lattice(hash3(x0, y0 + 1, z0, seed));
  const c110 = lattice(hash3(x0 + 1, y0 + 1, z0, seed));
  const c001 = lattice(hash3(x0, y0, z0 + 1, seed));
  const c101 = lattice(hash3(x0 + 1, y0, z0 + 1, seed));
  const c011 = lattice(hash3(x0, y0 + 1, z0 + 1, seed));
  const c111 = lattice(hash3(x0 + 1, y0 + 1, z0 + 1, seed));
  const z0Mix = mix(mix(c000, c100, tx), mix(c010, c110, tx), ty);
  const z1Mix = mix(mix(c001, c101, tx), mix(c011, c111, tx), ty);
  return mix(z0Mix, z1Mix, tz);
}

export interface FbmOptions {
  seed?: number;
  octaves?: number;
  lacunarity?: number;
  gain?: number;
}

function nextSeed(seed: number): number {
  return (Math.imul(seed ^ 0x9e3779b1, 0x85ebca6b) + 0x3c6ef372) | 0;
}

export function fbm2D(x: number, y: number, options: FbmOptions = {}): number {
  const { seed = 0, octaves = 4, lacunarity = 2, gain = 0.5 } = options;
  if (!Number.isInteger(octaves) || octaves < 1) throw new RangeError('octaves must be a positive integer');
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  let s = seed | 0;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * valueNoise2D(x * freq, y * freq, s);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
    s = nextSeed(s);
  }
  return sum / norm;
}

export function fbm3D(x: number, y: number, z: number, options: FbmOptions = {}): number {
  const { seed = 0, octaves = 4, lacunarity = 2, gain = 0.5 } = options;
  if (!Number.isInteger(octaves) || octaves < 1) throw new RangeError('octaves must be a positive integer');
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  let s = seed | 0;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * valueNoise3D(x * freq, y * freq, z * freq, s);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
    s = nextSeed(s);
  }
  return sum / norm;
}