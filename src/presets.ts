import { parseItem, parseWorld, type WorldSpec } from "./spec";

type Raw = Record<string, unknown>;

function spec(world: Raw, items: Raw[]): WorldSpec {
  return {
    world: parseWorld({ kind: "world", ...world }),
    items: items.map((i) => parseItem(i)).filter((i): i is NonNullable<typeof i> => i !== null),
  };
}

export const PRESETS: { id: string; prompt: string; spec: WorldSpec }[] = [
  {
    id: "lanterns",
    prompt: "A night archipelago where thousands of paper lanterns drift up from a fishing village toward a giant moon",
    spec: spec(
      {
        title: "The Lantern Archipelago",
        caption: "Every night the fishing village lets its wishes go, and the sea fills with drifting lights.",
        sky: { top: "#050816", horizon: "#1d2a52", bottom: "#0a1024", stars: 1 },
        sun: { color: "#9fb4ff", elevation: -12, azimuth: 200, intensity: 0.6, visible: false },
        ambient: { color: "#5a6fb0", intensity: 0.55 },
        fog: { color: "#16213f", density: 0.0065 },
        terrain: { kind: "islands", height: 22, colors: ["#3b3a52", "#2f4a3c", "#3f5e45", "#7c7f8c"], seed: 11, size: 240 },
        water: { level: 4.5, color: "#0d2442", opacity: 0.92, waves: 0.7 },
        camera: { position: [92, 34, 104], target: [0, 10, 0] },
        bloom: 1.35,
      },
      [
        { kind: "object", name: "moon", shape: "sphere", position: [-120, 150, -320], size: 70, color: "#e8ecff", emissive: "#dfe6ff", glow: 2.2 },
        { kind: "object", name: "lighthouse", shape: "lighthouse", position: [18, 0, -6], size: [6, 22, 6], color: "#efe9dc", color2: "#b8393a", emissive: "#fff1b0", glow: 3, light: { color: "#ffe6a0", intensity: 14, distance: 70 } },
        { kind: "object", name: "harbour hall", shape: "house", position: [-10, 0, 12], size: [12, 8, 9], rotation: [0, 20, 0], color: "#8a6a4e", color2: "#4d2d2a", emissive: "#ffb85c", glow: 2 },
        { kind: "object", name: "bell tower", shape: "tower", position: [-24, 0, -4], size: [5, 16, 5], color: "#9b8e7e", color2: "#3c3550", emissive: "#ffc46b", glow: 2 },
        { kind: "scatter", name: "cottages", shape: "house", count: 16, center: [-4, 2], radius: 34, minSize: 3.5, maxSize: 6, colors: ["#9a7b5b", "#7d6a59", "#b08d68"], color2: "#5a2f2a", emissive: "#ffb85c", glow: 1.8 },
        { kind: "scatter", name: "pines", shape: "pine", count: 140, center: [0, 0], radius: 90, minSize: 4, maxSize: 9, colors: ["#20402f", "#2b5039", "#1b3628"] },
        { kind: "scatter", name: "harbour lamps", shape: "lamp", count: 14, center: [-6, 16], radius: 26, minSize: 3, maxSize: 3.5, colors: ["#2a2a30"], emissive: "#ffcf7a", glow: 2.5 },
        { kind: "scatter", name: "fishing boats", shape: "boat", count: 9, center: [10, 50], radius: 30, minSize: 4, maxSize: 7, colors: ["#f2ead8"], color2: "#6a3f24", avoidWater: false, animate: { type: "bob", speed: 0.6, amount: 0.4 } },
        { kind: "scatter", name: "rising lanterns", shape: "capsule", count: 260, center: [0, 10], radius: 110, minSize: 0.8, maxSize: 1.6, y: 30, colors: ["#ff9d3c", "#ffb347", "#ff7b2e"], emissive: "#ff9a3c", glow: 1.8, animate: { type: "bob", speed: 0.35, amount: 9 } },
        { kind: "scatter", name: "low lanterns", shape: "capsule", count: 90, center: [6, 34], radius: 46, minSize: 0.7, maxSize: 1.1, y: 3, colors: ["#ffc06b"], emissive: "#ffb85c", glow: 2, avoidWater: false, animate: { type: "drift", speed: 0.5, amount: 1.5 } },
        { kind: "scatter", name: "sea rocks", shape: "rock", count: 30, center: [0, 0], radius: 100, minSize: 2, maxSize: 6, colors: ["#4b4a5c", "#3a3a4a"], avoidWater: false },
        { kind: "particles", type: "fireflies", count: 400, color: "#ffd27a", center: [0, 8, 0], area: [120, 16, 120], size: 0.9 },
        { kind: "light", color: "#ff9d4a", intensity: 10, position: [-6, 6, 10], distance: 60 },
      ],
    ),
  },
  {
    id: "canyon",
    prompt: "A red sandstone canyon at sunset with a dragon circling ancient stone arches over a turquoise river",
    spec: spec(
      {
        title: "Ember Canyon",
        caption: "The last light catches the dragon's wings as it circles the arches it has guarded for a thousand years.",
        sky: { top: "#3a4a8f", horizon: "#ff9a5a", bottom: "#c46a4a", stars: 0.1 },
        sun: { color: "#ffb070", elevation: 7, azimuth: 250, intensity: 3.4, visible: true, size: 2.4 },
        ambient: { color: "#b98aa0", intensity: 0.55 },
        fog: { color: "#e89a73", density: 0.0055 },
        terrain: { kind: "canyon", height: 42, colors: ["#8a4a32", "#b5603d", "#d0814f", "#e3a66b"], seed: 5, size: 260 },
        water: { level: 1.5, color: "#2fb5b0", opacity: 0.9, waves: 0.4 },
        camera: { position: [-110, 30, 60], target: [10, 6, 0] },
        bloom: 0.9,
      },
      [
        { kind: "object", name: "the dragon", shape: "dragon", position: [40, 34, 0], size: [16, 10, 16], color: "#7a1f2b", color2: "#3a0f19", emissive: "#ffb03a", glow: 3, animate: { type: "orbit", speed: 0.6, amount: 4, center: [0, 0, 0], radius: 42 } },
        { kind: "object", name: "great arch", shape: "arch", position: [0, 0, 0], size: [26, 30, 9], color: "#c26a43" },
        { kind: "object", name: "east arch", shape: "arch", position: [46, 0, -8], size: [16, 20, 7], rotation: [0, 30, 0], color: "#b55c3a" },
        { kind: "object", name: "fallen arch", shape: "arch", position: [-52, 0, 6], size: [14, 15, 6], rotation: [0, -20, 8], color: "#a9563a" },
        { kind: "scatter", name: "hoodoos", shape: "pillar", count: 24, center: [0, 0], radius: 110, minSize: 4, maxSize: 14, colors: ["#c26a43", "#d08050", "#a9563a"] },
        { kind: "scatter", name: "boulders", shape: "rock", count: 70, center: [0, 0], radius: 120, minSize: 1.5, maxSize: 6, colors: ["#9a4f35", "#b9714b"] },
        { kind: "scatter", name: "desert shrubs", shape: "bush", count: 120, center: [0, 0], radius: 120, minSize: 1, maxSize: 2.4, colors: ["#7f8a4a", "#6e7a40", "#9a8c4f"] },
        { kind: "scatter", name: "dragonfire crystals", shape: "crystal", count: 18, center: [0, 4], radius: 30, minSize: 2, maxSize: 5, colors: ["#ff7a2e"], emissive: "#ff7a2e", glow: 2.2 },
        { kind: "scatter", name: "hawks", shape: "bird", count: 10, center: [0, 0], radius: 70, minSize: 1.5, maxSize: 2, y: 45, colors: ["#3a2a24"], animate: { type: "orbit", speed: 0.8, amount: 3 } },
        { kind: "particles", type: "embers", count: 500, color: "#ffa040", center: [0, 25, 0], area: [80, 50, 80], size: 0.8 },
        { kind: "particles", type: "dust", count: 600, color: "#ffd0a0", center: [0, 15, 0], area: [220, 30, 220], size: 0.6 },
      ],
    ),
  },
  {
    id: "hollow",
    prompt: "A misty twilight forest of giant glowing mushrooms around a portal to another dimension",
    spec: spec(
      {
        title: "Mushroom Hollow",
        caption: "Where the old forest dreams, the mushrooms grow taller than the trees and hum softly around the portal.",
        sky: { top: "#1b1238", horizon: "#6b3f8f", bottom: "#2a1a44", stars: 0.5 },
        sun: { color: "#c9a0ff", elevation: 2, azimuth: 120, intensity: 0.9, visible: true, size: 1.4 },
        ambient: { color: "#7a6ad0", intensity: 0.7 },
        fog: { color: "#3e2c66", density: 0.011 },
        terrain: { kind: "hills", height: 16, colors: ["#2b3a3a", "#2f4d3f", "#3f6a4c", "#55805a"], seed: 23, size: 220 },
        water: null,
        camera: { position: [62, 22, 70], target: [0, 9, 0] },
        bloom: 1.5,
      },
      [
        { kind: "object", name: "dimensional portal", shape: "portal", position: [0, 0, 0], size: [16, 20, 2], color2: "#4d4660", emissive: "#5ef0ff", glow: 3.5, light: { color: "#6ff6ff", intensity: 16, distance: 60 }, animate: { type: "pulse", speed: 0.8, amount: 0.6 } },
        { kind: "object", name: "portal stones", shape: "rock", position: [-12, 0, 4], size: 5, color: "#4d4a5c" },
        { kind: "object", name: "portal stones", shape: "rock", position: [11, 0, 5], size: 4, color: "#4d4a5c" },
        { kind: "object", name: "elder mushroom", shape: "mushroom", position: [-26, 0, -18], size: [22, 30, 22], color: "#ff4fa3", color2: "#f3e3ff", emissive: "#ff4fa3", glow: 1.4 },
        { kind: "object", name: "twin mushroom", shape: "mushroom", position: [28, 0, -24], size: [16, 24, 16], color: "#7a5cff", color2: "#efe6ff", emissive: "#7a5cff", glow: 1.4 },
        { kind: "scatter", name: "glowcaps", shape: "mushroom", count: 90, center: [0, 0], radius: 70, minSize: 1.5, maxSize: 7, colors: ["#ff4fa3", "#7a5cff", "#3fe0ff", "#ffb347"], color2: "#f3e3ff", emissive: "#ff6fc0", glow: 1.2 },
        { kind: "scatter", name: "ancient trees", shape: "tree", count: 120, center: [0, 0], radius: 105, minSize: 7, maxSize: 15, colors: ["#25503f", "#2f6048", "#1f4436"], color2: "#3a2c2a" },
        { kind: "scatter", name: "ferns", shape: "bush", count: 140, center: [0, 0], radius: 80, minSize: 1, maxSize: 2.6, colors: ["#3f7a55", "#2f6a4a"] },
        { kind: "scatter", name: "floating spores", shape: "icosahedron", count: 70, center: [0, 0], radius: 40, minSize: 0.4, maxSize: 0.9, y: 14, colors: ["#b8fff6"], emissive: "#8ffff0", glow: 3, animate: { type: "bob", speed: 0.4, amount: 4 } },
        { kind: "particles", type: "fireflies", count: 700, color: "#c8ff9a", center: [0, 8, 0], area: [140, 18, 140], size: 0.8 },
        { kind: "particles", type: "sparkles", count: 300, color: "#7ff6ff", center: [0, 10, 0], area: [24, 22, 10], size: 0.7 },
      ],
    ),
  },
  {
    id: "rings",
    prompt: "A glass desert under a ringed gas giant, with crystal spires and the ruins of an alien temple",
    spec: spec(
      {
        title: "The Glass Sea of Teyra",
        caption: "Wind sings through the crystal spires while the ringed giant rises over a temple no one remembers building.",
        sky: { top: "#0f3550", horizon: "#9fd4d8", bottom: "#d6e6d8", stars: 0.25 },
        sun: { color: "#fff4dc", elevation: 32, azimuth: 60, intensity: 2.6, visible: true, size: 1 },
        ambient: { color: "#a6d2e0", intensity: 0.8 },
        fog: { color: "#bfe0dc", density: 0.0045 },
        terrain: { kind: "dunes", height: 18, colors: ["#d9c9a8", "#e9dcc0", "#f4ecd8"], seed: 77, size: 260 },
        water: null,
        camera: { position: [-70, 26, 110], target: [0, 18, -20] },
        bloom: 0.7,
      },
      [
        { kind: "object", name: "ringed giant", shape: "planet", position: [150, 120, -460], size: 120, color: "#e0a98a", color2: "#f4dcc0", emissive: "#a86a52", glow: 0.4 },
        { kind: "object", name: "second moon", shape: "sphere", position: [-160, 120, -360], size: 26, color: "#cfe8f0", emissive: "#bfe0f0", glow: 0.8 },
        { kind: "object", name: "temple steps", shape: "box", position: [0, 0, -20], size: [40, 4, 30], color: "#cbbfa8" },
        { kind: "object", name: "temple dais", shape: "box", position: [0, 4, -20], size: [26, 4, 20], color: "#d8ccb4" },
        { kind: "object", name: "temple core", shape: "octahedron", position: [0, 10, -20], size: [10, 18, 10], color: "#5ad2d8", emissive: "#5ad2d8", glow: 1.6, metalness: 0.3, roughness: 0.2, animate: { type: "spin", speed: 0.3, amount: 1 } },
        { kind: "scatter", name: "temple pillars", shape: "pillar", count: 10, center: [0, -20], radius: 18, minSize: 10, maxSize: 14, colors: ["#e6dcc6", "#d2c5ab"] },
        { kind: "scatter", name: "crystal spires", shape: "crystal", count: 60, center: [0, 0], radius: 120, minSize: 4, maxSize: 18, colors: ["#8fe3e8", "#a6c8ff", "#d0a6ff"], emissive: "#7fd8e8", glow: 0.6 },
        { kind: "scatter", name: "glass shards", shape: "octahedron", count: 160, center: [0, 0], radius: 120, minSize: 0.6, maxSize: 2.4, colors: ["#bff4f0", "#d8e8ff"] },
        { kind: "scatter", name: "ruin stones", shape: "box", count: 40, center: [0, -20], radius: 45, minSize: 1.5, maxSize: 4, colors: ["#cfc3a9", "#b9ad94"] },
        { kind: "scatter", name: "sky jellies", shape: "mushroom", count: 14, center: [0, 0], radius: 80, minSize: 3, maxSize: 6, y: 40, colors: ["#d0a6ff"], color2: "#f0e6ff", emissive: "#c89aff", glow: 1.4, animate: { type: "bob", speed: 0.3, amount: 5 } },
        { kind: "particles", type: "dust", count: 900, color: "#fff4e0", center: [0, 12, 0], area: [240, 25, 240], size: 0.5 },
      ],
    ),
  },
];
