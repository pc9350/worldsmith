import * as THREE from "three";
import type { Shape } from "./spec";

// Every shape is a list of parts inside a unit box: x and z in [-0.5, 0.5],
// y from 0 (its base) to about 1. Objects are then scaled to their size.
// Roles pick the material: c = main colour, c2 = secondary, e = emissive glow,
// w = white, k = dark.
export type Role = "c" | "c2" | "e" | "w" | "k";
export type Tag = "spin" | "wingL" | "wingR" | "tail";
export type Part = {
  geo: THREE.BufferGeometry;
  role: Role;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  tag?: Tag;
};

const geoCache = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

const box = () => geo("box", () => new THREE.BoxGeometry(1, 1, 1));
const sphere = (d = 16) => geo("sphere" + d, () => new THREE.SphereGeometry(0.5, d, Math.round(d * 0.75)));
const ico = (d = 1) => geo("ico" + d, () => new THREE.IcosahedronGeometry(0.5, d));
const cyl = (top = 0.5, bottom = 0.5, seg = 12) =>
  geo(`cyl${top}-${bottom}-${seg}`, () => new THREE.CylinderGeometry(top, bottom, 1, seg));
const cone = (seg = 12) => geo("cone" + seg, () => new THREE.ConeGeometry(0.5, 1, seg));
const octa = () => geo("octa", () => new THREE.OctahedronGeometry(0.5, 0));
const dodeca = () => geo("dodeca", () => new THREE.DodecahedronGeometry(0.5, 0));
const torus = (tube = 0.12) => geo("torus" + tube, () => new THREE.TorusGeometry(0.4, tube, 10, 32));
const disc = () => geo("disc", () => new THREE.CircleGeometry(0.5, 32));

export const DEFAULT_COLOR2: Partial<Record<Shape, string>> = {
  tree: "#6b4a2b", pine: "#5a3d26", palm: "#8a6a42", bush: "#3f6b35", house: "#8a3b2e", tower: "#4a3f5c",
  lighthouse: "#c23b3b", lamp: "#2a2a30", mushroom: "#efe3c8", boat: "#7a4e2d", windmill: "#f2efe6",
  planet: "#d9c7a0", dragon: "#3a1f2e", bird: "#2b2b35", fish: "#ffffff", whale: "#cfd8e0", portal: "#6b6478",
  bridge: "#5a4632", arch: "#8a8291", pillar: "#d8d2c6", tent: "#7a5a3a",
};

const DEG = Math.PI / 180;

export function partsFor(shape: Shape): Part[] {
  switch (shape) {
    case "box": return [{ geo: box(), role: "c", pos: [0, 0.5, 0] }];
    case "sphere": return [{ geo: sphere(24), role: "c", pos: [0, 0.5, 0] }];
    case "cylinder": return [{ geo: cyl(), role: "c", pos: [0, 0.5, 0] }];
    case "cone": return [{ geo: cone(), role: "c", pos: [0, 0.5, 0] }];
    case "torus": return [{ geo: torus(), role: "c", pos: [0, 0.5, 0] }];
    case "icosahedron": return [{ geo: ico(0), role: "c", pos: [0, 0.5, 0] }];
    case "octahedron": return [{ geo: octa(), role: "c", pos: [0, 0.5, 0] }];
    case "dodecahedron": return [{ geo: dodeca(), role: "c", pos: [0, 0.5, 0] }];
    case "capsule": return [{ geo: geo("capsule", () => new THREE.CapsuleGeometry(0.3, 0.4, 6, 12)), role: "c", pos: [0, 0.5, 0] }];
    case "ring": return [{ geo: torus(0.05), role: "c", pos: [0, 0.5, 0], rot: [90, 0, 0], scale: [1.2, 1.2, 1.2] }];
    case "plane": return [{ geo: box(), role: "c", pos: [0, 0.01, 0], scale: [1, 0.02, 1] }];

    case "tree": return [
      { geo: cyl(0.35, 0.5, 7), role: "c2", pos: [0, 0.22, 0], scale: [0.16, 0.44, 0.16] },
      { geo: ico(1), role: "c", pos: [0, 0.62, 0], scale: [0.78, 0.72, 0.78] },
      { geo: ico(0), role: "c", pos: [0.14, 0.78, 0.06], scale: [0.4, 0.4, 0.4] },
    ];
    case "pine": return [
      { geo: cyl(0.4, 0.5, 6), role: "c2", pos: [0, 0.12, 0], scale: [0.12, 0.25, 0.12] },
      { geo: cone(7), role: "c", pos: [0, 0.42, 0], scale: [0.9, 0.42, 0.9] },
      { geo: cone(7), role: "c", pos: [0, 0.64, 0], scale: [0.68, 0.36, 0.68] },
      { geo: cone(7), role: "c", pos: [0, 0.84, 0], scale: [0.44, 0.32, 0.44] },
    ];
    case "palm": {
      const parts: Part[] = [{ geo: cyl(0.6, 1, 6), role: "c2", pos: [0.04, 0.4, 0], rot: [0, 0, -6], scale: [0.09, 0.82, 0.09] }];
      for (let i = 0; i < 6; i++) parts.push({ geo: sphere(8), role: "c", pos: [0.1 + Math.cos(i * 60 * DEG) * 0.2, 0.8, Math.sin(i * 60 * DEG) * 0.2], rot: [0, -i * 60, -18], scale: [0.5, 0.05, 0.14] });
      return parts;
    }
    case "bush": return [
      { geo: ico(1), role: "c", pos: [-0.15, 0.3, 0], scale: [0.6, 0.55, 0.6] },
      { geo: ico(1), role: "c", pos: [0.18, 0.28, 0.08], scale: [0.55, 0.5, 0.55] },
      { geo: ico(1), role: "c", pos: [0, 0.45, -0.1], scale: [0.5, 0.5, 0.5] },
    ];
    case "rock": return [{ geo: dodeca(), role: "c", pos: [0, 0.35, 0], rot: [12, 30, 8], scale: [1, 0.72, 0.88] }];
    case "crystal": return [
      { geo: octa(), role: "c", pos: [0, 0.5, 0], scale: [0.36, 1, 0.36] },
      { geo: octa(), role: "c", pos: [0.22, 0.3, 0.1], rot: [0, 0, -24], scale: [0.22, 0.6, 0.22] },
      { geo: octa(), role: "c", pos: [-0.2, 0.26, -0.08], rot: [8, 0, 28], scale: [0.2, 0.52, 0.2] },
    ];
    case "cloud": return [
      { geo: ico(1), role: "c", pos: [0, 0.3, 0], scale: [0.55, 0.45, 0.5] },
      { geo: ico(1), role: "c", pos: [-0.28, 0.22, 0.05], scale: [0.42, 0.32, 0.4] },
      { geo: ico(1), role: "c", pos: [0.3, 0.24, -0.04], scale: [0.45, 0.35, 0.42] },
      { geo: ico(1), role: "c", pos: [0.1, 0.42, 0.06], scale: [0.36, 0.3, 0.34] },
    ];
    case "house": return [
      { geo: box(), role: "c", pos: [0, 0.28, 0], scale: [0.8, 0.56, 0.7] },
      { geo: cone(4), role: "c2", pos: [0, 0.78, 0], rot: [0, 45, 0], scale: [1.2, 0.44, 1.05] },
      { geo: box(), role: "k", pos: [0, 0.14, 0.351], scale: [0.16, 0.28, 0.02] },
      { geo: box(), role: "e", pos: [-0.24, 0.34, 0.351], scale: [0.14, 0.13, 0.02] },
      { geo: box(), role: "e", pos: [0.24, 0.34, 0.351], scale: [0.14, 0.13, 0.02] },
    ];
    case "tower": return [
      { geo: cyl(0.5, 0.5, 10), role: "c", pos: [0, 0.36, 0], scale: [0.56, 0.72, 0.56] },
      { geo: cone(10), role: "c2", pos: [0, 0.86, 0], scale: [0.7, 0.28, 0.7] },
      { geo: box(), role: "e", pos: [0, 0.55, 0.28], scale: [0.08, 0.12, 0.02] },
      { geo: box(), role: "e", pos: [0.28, 0.32, 0], scale: [0.02, 0.12, 0.08] },
    ];
    case "lighthouse": return [
      { geo: cyl(0.36, 0.56, 12), role: "c", pos: [0, 0.38, 0], scale: [0.5, 0.76, 0.5] },
      { geo: cyl(0.44, 0.48, 12), role: "c2", pos: [0, 0.28, 0], scale: [0.5, 0.1, 0.5] },
      { geo: cyl(0.4, 0.43, 12), role: "c2", pos: [0, 0.55, 0], scale: [0.5, 0.1, 0.5] },
      { geo: cyl(0.5, 0.5, 10), role: "e", pos: [0, 0.82, 0], scale: [0.3, 0.12, 0.3] },
      { geo: cone(10), role: "c2", pos: [0, 0.94, 0], scale: [0.38, 0.13, 0.38] },
    ];
    case "lamp": return [
      { geo: cyl(), role: "k", pos: [0, 0.45, 0], scale: [0.05, 0.9, 0.05] },
      { geo: sphere(12), role: "e", pos: [0, 0.93, 0], scale: [0.18, 0.18, 0.18] },
    ];
    case "mushroom": return [
      { geo: cyl(0.4, 0.5, 10), role: "c2", pos: [0, 0.25, 0], scale: [0.24, 0.5, 0.24] },
      { geo: geo("dome", () => new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), role: "c", pos: [0, 0.45, 0], scale: [1, 0.85, 1] },
    ];
    case "arch": return [
      { geo: box(), role: "c", pos: [-0.38, 0.42, 0], scale: [0.22, 0.84, 0.3] },
      { geo: box(), role: "c", pos: [0.38, 0.42, 0], scale: [0.22, 0.84, 0.3] },
      { geo: box(), role: "c", pos: [0, 0.92, 0], scale: [1, 0.16, 0.34] },
    ];
    case "pillar": return [
      { geo: box(), role: "c", pos: [0, 0.04, 0], scale: [0.5, 0.08, 0.5] },
      { geo: cyl(0.5, 0.5, 12), role: "c", pos: [0, 0.5, 0], scale: [0.34, 0.84, 0.34] },
      { geo: box(), role: "c", pos: [0, 0.96, 0], scale: [0.5, 0.08, 0.5] },
    ];
    case "bridge": return [
      { geo: box(), role: "c", pos: [0, 0.94, 0], scale: [1, 0.1, 1] },
      { geo: box(), role: "c2", pos: [-0.42, 0.45, 0], scale: [0.08, 0.9, 0.8] },
      { geo: box(), role: "c2", pos: [0.42, 0.45, 0], scale: [0.08, 0.9, 0.8] },
      { geo: box(), role: "c2", pos: [0, 1.05, 0.46], scale: [1, 0.12, 0.04] },
      { geo: box(), role: "c2", pos: [0, 1.05, -0.46], scale: [1, 0.12, 0.04] },
    ];
    case "boat": return [
      { geo: box(), role: "c2", pos: [0, 0.12, 0], scale: [0.9, 0.24, 0.36] },
      { geo: cone(4), role: "c2", pos: [0.52, 0.12, 0], rot: [0, 45, -90], scale: [0.36, 0.2, 0.36] },
      { geo: cyl(), role: "k", pos: [0, 0.55, 0], scale: [0.025, 0.7, 0.025] },
      { geo: box(), role: "c", pos: [0.08, 0.6, 0], scale: [0.02, 0.5, 0.36], rot: [0, 90, 0] },
    ];
    case "windmill": {
      const parts: Part[] = [
        { geo: cyl(0.55, 1, 8), role: "c", pos: [0, 0.36, 0], scale: [0.34, 0.72, 0.34] },
        { geo: cone(8), role: "c2", pos: [0, 0.8, 0], scale: [0.36, 0.2, 0.36] },
      ];
      for (let i = 0; i < 4; i++) parts.push({ geo: box(), role: "c2", pos: [0, 0.66, 0.22], rot: [0, 0, i * 90], scale: [0.07, 0.62, 0.02], tag: "spin" });
      return parts;
    }
    case "tent": return [{ geo: cone(4), role: "c", pos: [0, 0.36, 0], rot: [0, 45, 0], scale: [1.2, 0.72, 1.2] }];
    case "portal": return [
      { geo: torus(0.08), role: "c2", pos: [0, 0.5, 0] },
      { geo: disc(), role: "e", pos: [0, 0.5, 0], scale: [0.78, 0.78, 0.78] },
    ];
    case "planet": return [
      { geo: sphere(32), role: "c", pos: [0, 0.5, 0] },
      { geo: torus(0.03), role: "c2", pos: [0, 0.5, 0], rot: [74, 0, 18], scale: [1.9, 1.9, 1.9] },
    ];
    case "dragon": return [
      { geo: sphere(12), role: "c", pos: [0, 0.5, 0], scale: [0.6, 0.24, 0.22] },
      { geo: cone(6), role: "c", pos: [0.38, 0.6, 0], rot: [0, 0, -60], scale: [0.12, 0.34, 0.12] },
      { geo: box(), role: "c", pos: [0.5, 0.72, 0], scale: [0.16, 0.08, 0.1] },
      { geo: cone(6), role: "c", pos: [-0.45, 0.48, 0], rot: [0, 0, 92], scale: [0.1, 0.48, 0.1], tag: "tail" },
      { geo: cone(3), role: "c2", pos: [0, 0.58, 0.26], rot: [90, 0, 0], scale: [0.5, 0.5, 0.02], tag: "wingL" },
      { geo: cone(3), role: "c2", pos: [0, 0.58, -0.26], rot: [-90, 0, 0], scale: [0.5, 0.5, 0.02], tag: "wingR" },
      { geo: sphere(6), role: "e", pos: [0.57, 0.75, 0.04], scale: [0.03, 0.03, 0.03] },
    ];
    case "bird": return [
      { geo: sphere(10), role: "c", pos: [0, 0.5, 0], scale: [0.5, 0.22, 0.2] },
      { geo: box(), role: "c2", pos: [0, 0.52, 0.25], scale: [0.26, 0.02, 0.45], tag: "wingL" },
      { geo: box(), role: "c2", pos: [0, 0.52, -0.25], scale: [0.26, 0.02, 0.45], tag: "wingR" },
    ];
    case "fish": return [
      { geo: sphere(12), role: "c", pos: [0, 0.5, 0], scale: [0.8, 0.4, 0.2] },
      { geo: cone(4), role: "c2", pos: [-0.46, 0.5, 0], rot: [0, 0, 90], scale: [0.3, 0.22, 0.04], tag: "tail" },
    ];
    case "whale": return [
      { geo: sphere(16), role: "c", pos: [0, 0.5, 0], scale: [1, 0.36, 0.36] },
      { geo: sphere(12), role: "c2", pos: [0.05, 0.42, 0], scale: [0.8, 0.2, 0.3] },
      { geo: box(), role: "c", pos: [-0.56, 0.52, 0], scale: [0.12, 0.03, 0.4], tag: "tail" },
    ];
  }
  return [{ geo: box(), role: "c", pos: [0, 0.5, 0] }];
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

export function partMatrix(p: Part) {
  _e.set((p.rot?.[0] ?? 0) * DEG, (p.rot?.[1] ?? 0) * DEG, (p.rot?.[2] ?? 0) * DEG);
  _q.setFromEuler(_e);
  _p.set(...(p.pos ?? [0, 0, 0]));
  _s.set(...(p.scale ?? [1, 1, 1]));
  return new THREE.Matrix4().compose(_p, _q, _s);
}

// Shapes that are natural light sources glow even when the model gives no emissive colour.
export const DEFAULT_GLOW: Partial<Record<Shape, string>> = {
  lamp: "#ffd58a", lighthouse: "#fff2b0", house: "#ffc46b", tower: "#ffc46b", portal: "#8fe3ff", dragon: "#ff5a1f",
};
