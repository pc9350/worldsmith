import type { WorldLine } from "./spec";

// Small seeded value-noise with fractal octaves; enough for stylised low-poly terrain.
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(seed: number) {
  const rand = mulberry(seed);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    perm[i] = i;
    vals[i] = rand() * 2 - 1;
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const fade = (t: number) => t * t * (3 - 2 * t);
  const v = (x: number, z: number) => vals[perm[(x & 255) + perm[z & 255]]];
  const noise = (x: number, z: number) => {
    const xi = Math.floor(x), zi = Math.floor(z);
    const xf = fade(x - xi), zf = fade(z - zi);
    const a = v(xi, zi), b = v(xi + 1, zi), c = v(xi, zi + 1), d = v(xi + 1, zi + 1);
    return a + (b - a) * xf + (c - a) * zf + (a - b - c + d) * xf * zf;
  };
  return (x: number, z: number, octaves = 5) => {
    let sum = 0, amp = 1, freq = 1, norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += noise(x * freq, z * freq) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.03;
    }
    return sum / norm; // roughly -1..1
  };
}

export type HeightFn = (x: number, z: number) => number;

export function heightField(t: WorldLine["terrain"]): HeightFn {
  // No terrain mesh is drawn, but objects still need a floor to stand on.
  if (t.kind === "none") return () => 0;
  const raw = rawField(t);
  const half = t.size / 2;
  // Ease the land down to sea level near the border so it never ends in a jagged wall.
  return (x, z) => {
    const edge = Math.min(1, Math.max(0, (half - Math.max(Math.abs(x), Math.abs(z))) / (half * 0.18)));
    const k = edge * edge * (3 - 2 * edge);
    return raw(x, z) * k;
  };
}

function rawField(t: WorldLine["terrain"]): HeightFn {
  const fbm = makeNoise(t.seed);
  const H = t.height;
  const half = t.size / 2;
  switch (t.kind) {
    case "flat":
      return (x, z) => fbm(x / 60, z / 60, 3) * Math.min(1.5, H * 0.08);
    case "hills":
      return (x, z) => (fbm(x / 70, z / 70) * 0.5 + 0.5) * H;
    case "mountains":
      return (x, z) => {
        const n = 1 - Math.abs(fbm(x / 80, z / 80)); // ridged
        const r = Math.hypot(x, z) / half;
        return Math.pow(n, 2.2) * H * (0.4 + 0.8 * Math.min(1, r * 1.2));
      };
    case "dunes":
      return (x, z) => (Math.sin(x / 9 + fbm(x / 50, z / 50, 3) * 4) * 0.5 + 0.5) * H * 0.35 + fbm(x / 90, z / 90, 2) * H * 0.4;
    case "islands":
      return (x, z) => {
        const r = Math.hypot(x, z) / half;
        return (fbm(x / 45, z / 45) * 0.9 + 0.35 - r * r * 1.1) * H;
      };
    case "canyon":
      return (x, z) => {
        const river = Math.abs(z / 14 + fbm(x / 60, 3.3, 3) * 3);
        // Smoothstep walls: a steeper profile shows the terrain grid as spikes.
        const w = Math.min(1, Math.max(0, (river - 0.5) / 1.3));
        const walls = w * w * (3 - 2 * w);
        return walls * H + fbm(x / 30, z / 30, 3) * H * 0.12 - H * 0.15;
      };
    case "crater":
      return (x, z) => {
        const r = Math.hypot(x, z) / (half * 0.55);
        const rim = Math.exp(-((r - 1) ** 2) * 10);
        const bowl = r < 1 ? -(1 - r * r) * 0.6 : 0;
        return (rim + bowl) * H + fbm(x / 40, z / 40, 4) * H * 0.15;
      };
  }
  return () => 0;
}
