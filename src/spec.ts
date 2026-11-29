// The world description language. Claude writes one JSON object per line
// (NDJSON): a "world" line first, then one line per object, scatter, particle
// system or light, so the scene can be assembled while the answer streams in.

export const SHAPES = [
  "box", "sphere", "cylinder", "cone", "torus", "icosahedron", "octahedron", "dodecahedron", "capsule", "ring", "plane",
  "tree", "pine", "palm", "bush", "rock", "crystal", "cloud", "house", "tower", "lighthouse", "lamp", "mushroom",
  "arch", "pillar", "bridge", "boat", "windmill", "tent", "portal", "planet", "dragon", "bird", "fish", "whale",
] as const;
export type Shape = (typeof SHAPES)[number];

export const TERRAINS = ["flat", "hills", "mountains", "dunes", "islands", "canyon", "crater", "none"] as const;
export const PARTICLES = ["snow", "rain", "fireflies", "embers", "dust", "bubbles", "sparkles", "petals", "ash"] as const;
export const ANIMATIONS = ["spin", "bob", "orbit", "pulse", "sway", "drift", "flap"] as const;

export type Vec3 = [number, number, number];

export type Animation = {
  type: (typeof ANIMATIONS)[number];
  speed: number;
  amount: number;
  center?: Vec3; // orbit centre
  radius?: number; // orbit radius
};

export type WorldLine = {
  kind: "world";
  title: string;
  caption: string;
  sky: { top: string; horizon: string; bottom: string; stars: number };
  sun: { color: string; elevation: number; azimuth: number; intensity: number; visible: boolean; size: number };
  ambient: { color: string; intensity: number };
  fog: { color: string; density: number };
  terrain: { kind: (typeof TERRAINS)[number]; height: number; colors: string[]; seed: number; size: number };
  water: { level: number; color: string; opacity: number; waves: number } | null;
  camera: { position: Vec3; target: Vec3 };
  bloom: number;
};

export type ObjectLine = {
  kind: "object";
  name: string;
  shape: Shape;
  position: Vec3;
  size: Vec3;
  rotation: Vec3; // degrees
  color: string;
  color2?: string;
  emissive?: string;
  glow: number;
  metalness: number;
  roughness: number;
  opacity: number;
  onGround: boolean;
  animate?: Animation;
  light?: { color: string; intensity: number; distance: number };
};

export type ScatterLine = {
  kind: "scatter";
  name: string;
  shape: Shape;
  count: number;
  center: [number, number];
  radius: number;
  minSize: number;
  maxSize: number;
  colors: string[];
  color2?: string;
  emissive?: string;
  glow: number;
  y?: number; // fixed height; otherwise placed on the terrain
  avoidWater: boolean;
  animate?: Animation;
};

export type ParticleLine = {
  kind: "particles";
  type: (typeof PARTICLES)[number];
  count: number;
  color: string;
  center: Vec3;
  area: Vec3;
  size: number;
};

export type LightLine = {
  kind: "light";
  color: string;
  intensity: number;
  position: Vec3;
  distance: number;
};

export type ItemLine = ObjectLine | ScatterLine | ParticleLine | LightLine;
export type Line = WorldLine | ItemLine;

export type WorldSpec = { world: WorldLine; items: ItemLine[] };

// ---- validation: the model's output is untrusted, so coerce everything ----------

const num = (v: unknown, def: number, min = -Infinity, max = Infinity) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
const str = (v: unknown, def: string, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : def);
const color = (v: unknown, def: string) => (typeof v === "string" && /^#?[0-9a-f]{3,8}$|^[a-z]{3,20}$/i.test(v.trim()) ? (/^[0-9a-f]{3,8}$/i.test(v.trim()) ? "#" + v.trim() : v.trim()) : def);
const vec = (v: unknown, def: Vec3, lim = 1000): Vec3 =>
  Array.isArray(v) ? [num(v[0], def[0], -lim, lim), num(v[1], def[1], -lim, lim), num(v[2], def[2], -lim, lim)] : def;
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function size(v: unknown): Vec3 {
  if (typeof v === "number" || typeof v === "string") {
    const s = num(v, 1, 0.05, 200);
    return [s, s, s];
  }
  return vec(v, [1, 1, 1], 200).map((x) => Math.max(0.05, Math.abs(x))) as Vec3;
}

function animation(v: unknown): Animation | undefined {
  const a = obj(v);
  if (!a.type) return undefined;
  return {
    type: oneOf(a.type, ANIMATIONS, "bob"),
    speed: num(a.speed, 1, 0.05, 10),
    amount: num(a.amount, 1, 0, 50),
    center: a.center ? vec(a.center, [0, 0, 0]) : undefined,
    radius: a.radius != null ? num(a.radius, 10, 0, 300) : undefined,
  };
}

export function parseWorld(raw: Record<string, unknown>): WorldLine {
  const sky = obj(raw.sky), sun = obj(raw.sun), amb = obj(raw.ambient), fog = obj(raw.fog);
  const ter = obj(raw.terrain), wat = raw.water ? obj(raw.water) : null, cam = obj(raw.camera);
  const colors = Array.isArray(ter.colors) ? ter.colors.slice(0, 5).map((c) => color(c, "#7a8a5a")) : [];
  return {
    kind: "world",
    title: str(raw.title, "Untitled world", 80),
    caption: str(raw.caption, "", 240),
    sky: {
      top: color(sky.top, "#2b4a8a"),
      horizon: color(sky.horizon, "#f0b27a"),
      bottom: color(sky.bottom, color(sky.horizon, "#f0b27a")),
      stars: num(sky.stars, 0, 0, 1),
    },
    sun: {
      color: color(sun.color, "#fff1d6"),
      elevation: num(sun.elevation, 35, -30, 90),
      azimuth: num(sun.azimuth, 140, -360, 360),
      intensity: num(sun.intensity, 2.2, 0, 8),
      visible: sun.visible !== false,
      size: num(sun.size, 1, 0.2, 6),
    },
    ambient: { color: color(amb.color, "#9fb4d8"), intensity: num(amb.intensity, 0.6, 0, 4) },
    fog: { color: color(fog.color, color(sky.horizon, "#c8b8a8")), density: num(fog.density, 0.008, 0, 0.06) },
    terrain: {
      kind: oneOf(ter.kind, TERRAINS, "hills"),
      height: num(ter.height, 12, 0, 80),
      colors: colors.length >= 2 ? colors : ["#c2b280", "#5f8f4e", "#8a8f99"],
      seed: num(ter.seed, 7, 0, 1e6),
      size: num(ter.size, 220, 60, 400),
    },
    water: wat
      ? {
          level: num(wat.level, 0, -20, 60),
          color: color(wat.color, "#2a7fa8"),
          opacity: num(wat.opacity, 0.85, 0.2, 1),
          waves: num(wat.waves, 0.5, 0, 3),
        }
      : null,
    camera: { position: vec(cam.position, [70, 45, 90], 400), target: vec(cam.target, [0, 5, 0], 400) },
    bloom: num(raw.bloom, 0.6, 0, 2.5),
  };
}

export function parseItem(raw: Record<string, unknown>): ItemLine | null {
  switch (raw.kind) {
    case "object": {
      const light = raw.light ? obj(raw.light) : null;
      return {
        kind: "object",
        name: str(raw.name, String(raw.shape ?? "object"), 60),
        shape: oneOf(raw.shape, SHAPES, "box"),
        position: vec(raw.position, [0, 0, 0]),
        size: size(raw.size),
        rotation: vec(raw.rotation, [0, 0, 0], 720),
        color: color(raw.color, "#cccccc"),
        color2: raw.color2 ? color(raw.color2, "#6b4a2b") : undefined,
        emissive: raw.emissive ? color(raw.emissive, "#ffffff") : undefined,
        glow: num(raw.glow, raw.emissive ? 1 : 0, 0, 6),
        metalness: num(raw.metalness, 0.05, 0, 1),
        roughness: num(raw.roughness, 0.8, 0, 1),
        opacity: num(raw.opacity, 1, 0.05, 1),
        onGround: raw.onGround === true,
        animate: animation(raw.animate),
        light: light ? { color: color(light.color, "#ffd9a0"), intensity: num(light.intensity, 2, 0, 50), distance: num(light.distance, 30, 1, 300) } : undefined,
      };
    }
    case "scatter": {
      const colors = Array.isArray(raw.colors) ? raw.colors.slice(0, 6).map((c) => color(c, "#5f8f4e")) : [color(raw.color, "#5f8f4e")];
      const minSize = num(raw.minSize, 1, 0.05, 60);
      return {
        kind: "scatter",
        name: str(raw.name, String(raw.shape ?? "things"), 60),
        shape: oneOf(raw.shape, SHAPES, "tree"),
        count: Math.round(num(raw.count, 30, 1, 600)),
        center: Array.isArray(raw.center) ? [num(raw.center[0], 0, -400, 400), num(raw.center[1], 0, -400, 400)] : [0, 0],
        radius: num(raw.radius, 60, 1, 300),
        minSize,
        maxSize: Math.max(minSize, num(raw.maxSize, minSize * 1.6, 0.05, 80)),
        colors,
        color2: raw.color2 ? color(raw.color2, "#6b4a2b") : undefined,
        emissive: raw.emissive ? color(raw.emissive, "#ffffff") : undefined,
        glow: num(raw.glow, raw.emissive ? 1 : 0, 0, 6),
        y: raw.y != null ? num(raw.y, 0, -50, 300) : undefined,
        avoidWater: raw.avoidWater !== false,
        animate: animation(raw.animate),
      };
    }
    case "particles":
      return {
        kind: "particles",
        type: oneOf(raw.type, PARTICLES, "dust"),
        count: Math.round(num(raw.count, 400, 10, 4000)),
        color: color(raw.color, "#ffffff"),
        center: vec(raw.center, [0, 20, 0]),
        area: vec(raw.area, [120, 40, 120], 500).map((x) => Math.max(1, Math.abs(x))) as Vec3,
        size: num(raw.size, 1, 0.1, 8),
      };
    case "light":
      return {
        kind: "light",
        color: color(raw.color, "#ffd9a0"),
        intensity: num(raw.intensity, 4, 0, 80),
        position: vec(raw.position, [0, 10, 0]),
        distance: num(raw.distance, 40, 1, 400),
      };
  }
  return null;
}

export function parseLine(text: string): Line | null {
  const t = text.trim().replace(/,$/, "");
  if (!t.startsWith("{")) return null;
  try {
    const raw = JSON.parse(t) as Record<string, unknown>;
    if (raw.kind === "world") return parseWorld(raw);
    return parseItem(raw);
  } catch {
    return null;
  }
}

export function toNdjson(spec: WorldSpec) {
  return [spec.world, ...spec.items].map((l) => JSON.stringify(l)).join("\n");
}

export function fromNdjson(text: string): WorldSpec | null {
  let world: WorldLine | null = null;
  const items: ItemLine[] = [];
  for (const line of text.split("\n")) {
    const l = parseLine(line);
    if (!l) continue;
    if (l.kind === "world") world = l;
    else items.push(l);
  }
  return world ? { world, items } : null;
}
