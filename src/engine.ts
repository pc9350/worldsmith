import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { heightField, mulberry, type HeightFn } from "./noise";
import { DEFAULT_COLOR2, DEFAULT_GLOW, partMatrix, partsFor, type Part, type Role } from "./shapes";
import type { Animation, ItemLine, LightLine, ObjectLine, ParticleLine, ScatterLine, WorldLine } from "./spec";

// Per-frame callback; return false to be removed.
type Updater = (t: number, dt: number) => boolean | void;

const DEG = Math.PI / 180;
const easeOutBack = (x: number) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
const easeOutCubic = (x: number) => 1 - (1 - x) ** 3;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

function col(c: string | undefined, fallback = "#cccccc") {
  const out = new THREE.Color(fallback);
  if (c) {
    try {
      out.setStyle(c);
    } catch {
      // Unknown colour names keep the fallback.
    }
  }
  return out;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const SKY_FRAG = /* glsl */ `
  uniform vec3 top, horizon, bottom, sunDir, sunColor, fogColor;
  uniform float sunSize, sunVisible, fogAmount;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.55)) : mix(horizon, bottom, pow(-h, 0.4));
    // Melt into the fog at the horizon so distant land has no seam against the sky.
    c = mix(c, fogColor, exp(-abs(h) * 14.0) * fogAmount);
    float s = max(dot(d, sunDir), 0.0);
    float disk = smoothstep(1.0 - 0.00085 * sunSize, 1.0 - 0.00045 * sunSize, s);
    float halo = pow(s, 90.0 / sunSize) * 0.6 + pow(s, 7.0) * 0.18;
    c += sunColor * (disk * 4.0 + halo) * sunVisible;
    gl_FragColor = vec4(c, 1.0);
  }`;

function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.75)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.5, 3000);
  readonly controls: OrbitControls;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private stars: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
  private land = new THREE.Group();
  private items = new THREE.Group();
  private worldUpdaters: Updater[] = [];
  private itemUpdaters: Updater[] = [];
  private dot = dotTexture();
  private clock = new THREE.Clock();
  private pointLights = 0;
  private flight: { from: THREE.Vector3; to: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3; start: number; dur: number } | null = null;
  heightAt: HeightFn = () => 0;
  waterLevel: number | null = null;
  world: WorldLine | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.autoRotateSpeed = 0.35;
    this.controls.maxPolarAngle = 88 * DEG;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 600;

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1400, 32, 16),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color() },
          horizon: { value: new THREE.Color() },
          bottom: { value: new THREE.Color() },
          sunDir: { value: new THREE.Vector3(0, 1, 0) },
          sunColor: { value: new THREE.Color() },
          sunSize: { value: 1 },
          sunVisible: { value: 1 },
          fogColor: { value: new THREE.Color() },
          fogAmount: { value: 0 },
        },
      }),
    );
    this.sky.renderOrder = -10;

    const starPos = new Float32Array(2500 * 3);
    const rand = mulberry(42);
    for (let i = 0; i < 2500; i++) {
      const u = rand() * 2 - 1, a = rand() * Math.PI * 2, r = 1300;
      const s = Math.sqrt(1 - u * u);
      starPos.set([Math.cos(a) * s * r, Math.abs(u) * r, Math.sin(a) * s * r], i * 3);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, color: 0xffffff, transparent: true, depthWrite: false, fog: false, map: this.dot }),
    );

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    this.scene.add(this.sky, this.stars, this.sun, this.sun.target, this.hemi, this.land, this.items);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.35, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.camera.position.set(80, 60, 110);
    this.resize();
    window.addEventListener("resize", () => this.resize());
    this.renderer.setAnimationLoop(() => this.frame());
  }

  resize() {
    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  set autoRotate(on: boolean) {
    this.controls.autoRotate = on;
  }
  get autoRotate() {
    return this.controls.autoRotate;
  }

  // Height of whatever you would stand on at (x, z): ground, or water if higher.
  surface(x: number, z: number) {
    const g = this.heightAt(x, z);
    return this.waterLevel != null ? Math.max(g, this.waterLevel) : g;
  }

  // ---- world ------------------------------------------------------------------

  setWorld(w: WorldLine, fly = true) {
    this.world = w;
    this.clearItems();
    this.disposeGroup(this.land);
    this.worldUpdaters = [];

    const u = this.sky.material.uniforms;
    u.top.value = col(w.sky.top);
    u.horizon.value = col(w.sky.horizon);
    u.bottom.value = col(w.sky.bottom);
    const el = w.sun.elevation * DEG, az = w.sun.azimuth * DEG;
    const dir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
    u.sunDir.value = dir;
    u.sunColor.value = col(w.sun.color);
    u.sunSize.value = w.sun.size;
    u.sunVisible.value = w.sun.visible && w.sun.elevation > -5 ? 1 : 0;
    this.stars.material.opacity = w.sky.stars;
    this.stars.visible = w.sky.stars > 0.01;

    this.sun.color = col(w.sun.color);
    this.sun.intensity = w.sun.elevation < 0 ? w.sun.intensity * 0.15 : w.sun.intensity;
    this.sun.position.copy(dir).multiplyScalar(220);
    const half = w.terrain.size / 2 + 30;
    Object.assign(this.sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 10, far: 600 });
    this.sun.shadow.camera.updateProjectionMatrix();

    this.hemi.color = col(w.ambient.color);
    this.hemi.groundColor = col(w.terrain.colors[0]).multiplyScalar(0.5);
    this.hemi.intensity = w.ambient.intensity;
    this.scene.fog = new THREE.FogExp2(col(w.fog.color), w.fog.density);
    u.fogColor.value = col(w.fog.color);
    u.fogAmount.value = Math.min(1, w.fog.density * 160);
    this.bloom.strength = w.bloom * 0.55;

    this.heightAt = heightField(w.terrain);
    this.waterLevel = w.water ? w.water.level : null;
    if (w.terrain.kind !== "none") this.buildTerrain(w);
    if (w.water) this.buildWater(w);

    if (fly) this.flyTo(w.camera.position, w.camera.target);
  }

  flyTo(pos: [number, number, number], target: [number, number, number], dur = 2.6) {
    const to = new THREE.Vector3(pos[0], this.surface(pos[0], pos[2]) + pos[1], pos[2]);
    const toT = new THREE.Vector3(target[0], this.surface(target[0], target[2]) + target[1], target[2]);
    this.flight = { from: this.camera.position.clone(), to, fromT: this.controls.target.clone(), toT, start: this.clock.elapsedTime, dur };
  }

  private buildTerrain(w: WorldLine) {
    const { size, colors } = w.terrain;
    const seg = 150;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const n = pos.count;
    const target = new Float32Array(n);
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < n; i++) {
      const h = this.heightAt(pos.getX(i), pos.getZ(i));
      target[i] = h;
      min = Math.min(min, h);
      max = Math.max(max, h);
    }
    const stops = colors.map((c) => col(c));
    const rand = mulberry(w.terrain.seed + 1);
    const colorsArr = new Float32Array(n * 3);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      // Clamp: heights are stored as float32, so the lowest can round just below min.
      const t = Math.min(1, Math.max(0, (target[i] - min) / (max - min || 1)));
      const f = t * (stops.length - 1);
      const k = Math.min(stops.length - 2, Math.floor(f));
      c.copy(stops[k]).lerp(stops[k + 1], f - k);
      c.multiplyScalar(0.94 + rand() * 0.12);
      colorsArr.set([c.r, c.g, c.b], i * 3);
      pos.setY(i, 0);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colorsArr, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
    // Receives shadows only: flat-shaded terrain shadowing itself shows striped acne.
    mesh.receiveShadow = true;
    this.land.add(mesh);

    // A wide skirt so the land doesn't end in a cliff at the horizon.
    const skirt = new THREE.Mesh(
      new THREE.CircleGeometry(2200, 48),
      new THREE.MeshStandardMaterial({ color: stops[0].clone().multiplyScalar(0.85), roughness: 1 }),
    );
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.y = Math.min(min, 0) - 0.6;
    skirt.receiveShadow = true;
    this.land.add(skirt);

    // The land rises out of the ground.
    const start = this.clock.elapsedTime;
    this.worldUpdaters.push((t) => {
      const k = easeOutCubic(Math.min(1, (t - start) / 1.8));
      for (let i = 0; i < n; i++) pos.setY(i, target[i] * k);
      pos.needsUpdate = true;
      if (k >= 1) {
        geo.computeBoundingSphere();
        return false;
      }
    });
  }

  private buildWater(w: WorldLine) {
    const water = w.water!;
    const size = w.terrain.size * 5;
    const geo = new THREE.PlaneGeometry(size, size, 90, 90);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: col(water.color),
      transparent: true,
      opacity: water.opacity,
      roughness: 0.18,
      metalness: 0.25,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = water.level;
    mesh.receiveShadow = true;
    this.land.add(mesh);
    if (water.waves <= 0) return;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const amp = water.waves * 0.45;
    this.worldUpdaters.push((t) => {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        pos.setY(i, (Math.sin(x * 0.07 + t * 1.2) + Math.cos(z * 0.09 + t * 0.9) + Math.sin((x + z) * 0.05 + t * 1.7) * 0.6) * amp);
      }
      pos.needsUpdate = true;
    });
  }

  // ---- items ------------------------------------------------------------------

  clearItems() {
    this.disposeGroup(this.items);
    this.itemUpdaters = [];
    this.pointLights = 0;
  }

  addItem(item: ItemLine) {
    switch (item.kind) {
      case "object": return this.addObject(item);
      case "scatter": return this.addScatter(item);
      case "particles": return this.addParticles(item);
      case "light": return this.addLight(item);
    }
  }

  private materials(shape: ObjectLine["shape"], o: { color: string; color2?: string; emissive?: string; glow: number; metalness?: number; roughness?: number; opacity?: number }, parts: Part[], instanced = false) {
    const hasGlowPart = parts.some((p) => p.role === "e");
    const glowColor = col(o.emissive ?? DEFAULT_GLOW[shape] ?? "#ffe2a0");
    const glow = o.glow || (hasGlowPart ? 1.2 : 0);
    const base = (c: THREE.Color) =>
      new THREE.MeshStandardMaterial({
        color: c,
        flatShading: true,
        metalness: o.metalness ?? 0.05,
        roughness: o.roughness ?? 0.8,
        transparent: (o.opacity ?? 1) < 1,
        opacity: o.opacity ?? 1,
      });
    const main = base(instanced ? new THREE.Color(0xffffff) : col(o.color));
    if (o.emissive && !hasGlowPart) {
      main.emissive = glowColor;
      main.emissiveIntensity = glow * 0.75;
    }
    const mats: Record<Role, THREE.MeshStandardMaterial> = {
      c: main,
      c2: base(col(o.color2 ?? DEFAULT_COLOR2[shape], "#6b4a2b")),
      e: new THREE.MeshStandardMaterial({ color: glowColor, emissive: glowColor, emissiveIntensity: Math.max(0.6, glow) * 1.1, flatShading: true, side: THREE.DoubleSide }),
      w: base(new THREE.Color("#f4f1ea")),
      k: base(new THREE.Color("#25222b")),
    };
    return mats;
  }

  private addObject(o: ObjectLine) {
    const parts = partsFor(o.shape);
    const mats = this.materials(o.shape, o, parts);
    const outer = new THREE.Group();
    const inner = new THREE.Group();
    outer.add(inner);
    const pivots: { obj: THREE.Object3D; tag: string }[] = [];
    for (const p of parts) {
      const mesh = new THREE.Mesh(p.geo, mats[p.role]);
      mesh.castShadow = p.role !== "e";
      mesh.receiveShadow = true;
      if (p.tag) {
        // Moving parts hinge on a pivot: blades on the hub, wings on the body.
        const pivot = new THREE.Group();
        const [px, py, pz] = p.pos ?? [0, 0, 0];
        const wing = p.tag === "wingL" || p.tag === "wingR";
        pivot.position.set(px, py, wing ? 0 : pz);
        mesh.position.set(0, 0, wing ? pz : 0);
        if (p.rot) mesh.rotation.set(p.rot[0] * DEG, p.rot[1] * DEG, p.rot[2] * DEG);
        if (p.scale) mesh.scale.set(...p.scale);
        pivot.add(mesh);
        inner.add(pivot);
        pivots.push({ obj: pivot, tag: p.tag });
      } else {
        mesh.applyMatrix4(partMatrix(p));
        inner.add(mesh);
      }
    }
    const [x, y, z] = o.position;
    outer.position.set(x, this.surface(x, z) + y, z);
    // Moons and planets far beyond the land would otherwise vanish into the fog.
    if (Math.hypot(x, z) > (this.world?.terrain.size ?? 220) * 0.75 && y > 40) {
      for (const m of Object.values(mats)) m.fog = false;
    }
    outer.rotation.set(o.rotation[0] * DEG, o.rotation[1] * DEG, o.rotation[2] * DEG);
    const size = new THREE.Vector3(...o.size);
    inner.scale.setScalar(0.001);
    this.items.add(outer);

    if (o.light && this.pointLights < 12) {
      this.pointLights++;
      const l = new THREE.PointLight(col(o.light.color), o.light.intensity * 10, o.light.distance, 1);
      l.position.set(0, o.size[1] * 0.85, 0);
      outer.add(l);
    }

    const start = this.clock.elapsedTime;
    const phase = Math.random() * Math.PI * 2;
    const base = { pos: outer.position.clone(), rot: outer.rotation.clone() };
    this.itemUpdaters.push((t) => {
      const k = Math.min(1, (t - start) / 0.75);
      inner.scale.copy(size).multiplyScalar(Math.max(0.001, easeOutBack(k)));
      for (const p of pivots) {
        if (p.tag === "spin") p.obj.rotation.z = t * 2.2;
        else if (p.tag === "wingL") p.obj.rotation.x = Math.sin(t * 5 + phase) * 0.55;
        else if (p.tag === "wingR") p.obj.rotation.x = -Math.sin(t * 5 + phase) * 0.55;
        else if (p.tag === "tail") p.obj.rotation.y = Math.sin(t * 2.5 + phase) * 0.35;
      }
      if (o.animate) animate(outer, o.animate, base, t, phase, [x, z]);
    });
    return o.name;
  }

  private addScatter(s: ScatterLine) {
    const parts = partsFor(s.shape);
    const mats = this.materials(s.shape, { ...s, color: s.colors[0] }, parts, true);
    const rand = mulberry(Math.round(s.center[0] * 13 + s.center[1] * 7 + s.count * 31 + s.radius));
    const n = s.count;
    const inst = Array.from({ length: n }, (_, i) => {
      let x = 0, z = 0, ground = 0;
      for (let tries = 0; tries < 8; tries++) {
        const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * s.radius;
        x = s.center[0] + Math.cos(a) * r;
        z = s.center[1] + Math.sin(a) * r;
        ground = this.heightAt(x, z);
        if (!(s.avoidWater && this.waterLevel != null && ground < this.waterLevel + 0.3 && s.y == null)) break;
      }
      const base = s.y != null ? this.surface(x, z) + s.y : s.avoidWater ? ground : this.surface(x, z);
      const size = s.minSize + rand() * (s.maxSize - s.minSize);
      return {
        x, y: base, z, size,
        stretch: 0.85 + rand() * 0.3,
        rotY: rand() * Math.PI * 2,
        phase: rand() * Math.PI * 2,
        delay: (i / n) * 0.9 + rand() * 0.2,
        orbitR: Math.hypot(x - s.center[0], z - s.center[1]),
        orbitA: Math.atan2(z - s.center[1], x - s.center[0]),
      };
    });

    const meshes = parts.map((p) => {
      const m = new THREE.InstancedMesh(p.geo, mats[p.role], n);
      m.castShadow = n <= 400 && p.role !== "e";
      m.receiveShadow = true;
      m.frustumCulled = false;
      if (p.role === "c") {
        const c = new THREE.Color();
        for (let i = 0; i < n; i++) {
          c.copy(col(s.colors[i % s.colors.length])).multiplyScalar(0.9 + rand() * 0.2);
          m.setColorAt(i, c);
        }
      }
      this.items.add(m);
      return { m, local: partMatrix(p) };
    });

    const M = new THREE.Matrix4(), tmp = new THREE.Matrix4();
    const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const start = this.clock.elapsedTime;
    const a = s.animate;
    let settled = false;
    this.itemUpdaters.push((t) => {
      const age = t - start;
      if (settled && !a) return;
      for (let i = 0; i < n; i++) {
        const it = inst[i];
        const k = Math.min(1, Math.max(0, (age - it.delay) / 0.6));
        let x = it.x, y = it.y, z = it.z, ry = it.rotY, rz = 0, f = easeOutBack(k);
        if (a) {
          const sp = a.speed;
          switch (a.type) {
            case "bob": y += Math.sin(t * sp * 2 + it.phase) * a.amount; break;
            case "spin": ry += t * sp; break;
            case "drift": x += Math.sin(t * sp * 0.25 + it.phase) * a.amount * 3; z += Math.cos(t * sp * 0.2 + it.phase) * a.amount * 2; break;
            case "sway": rz = Math.sin(t * sp * 2 + it.phase) * 0.06 * a.amount; break;
            case "pulse": f *= 1 + Math.sin(t * sp * 3 + it.phase) * 0.08 * a.amount; break;
            case "orbit":
            case "flap": {
              const ang = it.orbitA + t * sp * 0.3;
              x = s.center[0] + Math.cos(ang) * it.orbitR;
              z = s.center[1] + Math.sin(ang) * it.orbitR;
              y += Math.sin(t * sp + it.phase) * a.amount;
              ry = -(ang + Math.PI / 2);
              break;
            }
          }
        }
        e.set(0, ry, rz);
        q.setFromEuler(e);
        const size = it.size * Math.max(0.001, f);
        M.compose(v.set(x, y, z), q, sc.set(size, size * it.stretch, size));
        for (const { m, local } of meshes) m.setMatrixAt(i, tmp.multiplyMatrices(M, local));
      }
      for (const { m } of meshes) m.instanceMatrix.needsUpdate = true;
      if (age > 1.8) settled = true;
    });
    return `${n} ${s.name}`;
  }

  private addParticles(p: ParticleLine) {
    const n = p.count;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    const [cx, cy, cz] = p.center;
    const [ax, ay, az] = p.area;
    const ground = this.surface(cx, cz);
    for (let i = 0; i < n; i++) {
      pos.set([cx + (Math.random() - 0.5) * ax, ground + cy + (Math.random() - 0.5) * ay, cz + (Math.random() - 0.5) * az], i * 3);
      seed[i] = Math.random() * 100;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const glowy = ["fireflies", "embers", "sparkles"].includes(p.type);
    const mat = new THREE.PointsMaterial({
      color: col(p.color),
      size: p.size * (p.type === "rain" ? 0.35 : glowy ? 0.9 : 0.6),
      map: this.dot,
      transparent: true,
      depthWrite: false,
      blending: glowy ? THREE.AdditiveBlending : THREE.NormalBlending,
      opacity: glowy ? 1 : 0.85,
    });
    if (glowy) mat.color.multiplyScalar(1.6); // bright enough to bloom
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.items.add(points);

    const lo = ground + cy - ay / 2, hi = ground + cy + ay / 2;
    const attr = geo.attributes.position as THREE.BufferAttribute;
    const a = attr.array as Float32Array;
    this.itemUpdaters.push((t, dt) => {
      for (let i = 0; i < n; i++) {
        const o = i * 3, s = seed[i];
        switch (p.type) {
          case "snow": case "ash": case "petals":
            a[o + 1] -= dt * (p.type === "snow" ? 3 : 2);
            a[o] += Math.sin(t * 0.8 + s) * dt * (p.type === "petals" ? 3 : 1.2);
            a[o + 2] += Math.cos(t * 0.6 + s) * dt;
            break;
          case "rain": a[o + 1] -= dt * 60; a[o] += dt * 4; break;
          case "embers": case "bubbles":
            a[o + 1] += dt * (p.type === "embers" ? 6 : 4) * (0.6 + (s % 1));
            a[o] += Math.sin(t * 2 + s) * dt * 1.5;
            break;
          case "fireflies": case "dust":
            a[o] += Math.sin(t * 0.7 + s) * dt * 2;
            a[o + 1] += Math.sin(t * 1.1 + s * 2) * dt * 1.2;
            a[o + 2] += Math.cos(t * 0.6 + s) * dt * 2;
            break;
          case "sparkles": a[o + 1] += Math.sin(t * 2 + s) * dt * 0.5; break;
        }
        if (a[o + 1] < lo) a[o + 1] = hi;
        else if (a[o + 1] > hi) a[o + 1] = lo;
      }
      attr.needsUpdate = true;
      if (p.type === "fireflies" || p.type === "sparkles") mat.opacity = 0.7 + Math.sin(t * 3) * 0.3;
    });
    return p.type;
  }

  private addLight(l: LightLine) {
    if (this.pointLights >= 12) return "light";
    this.pointLights++;
    const light = new THREE.PointLight(col(l.color), l.intensity * 10, l.distance, 1);
    light.position.set(l.position[0], this.surface(l.position[0], l.position[2]) + l.position[1], l.position[2]);
    this.items.add(light);
    return "light";
  }

  // ---- loop -------------------------------------------------------------------

  private frame() {
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;
    if (this.flight) {
      const f = this.flight;
      const k = Math.min(1, (t - f.start) / f.dur);
      const e = easeInOut(k);
      this.camera.position.lerpVectors(f.from, f.to, e);
      // Arc upward mid-flight for a sweeping move.
      this.camera.position.y += Math.sin(Math.PI * k) * f.from.distanceTo(f.to) * 0.12;
      this.controls.target.lerpVectors(f.fromT, f.toT, e);
      if (k >= 1) this.flight = null;
    }
    this.worldUpdaters = this.worldUpdaters.filter((u) => u(t, dt) !== false);
    this.itemUpdaters = this.itemUpdaters.filter((u) => u(t, dt) !== false);
    this.controls.update(dt);
    const floor = this.surface(this.camera.position.x, this.camera.position.z) + 2;
    if (this.camera.position.y < floor) this.camera.position.y = floor;
    this.sky.position.copy(this.camera.position);
    this.stars.position.copy(this.camera.position);
    this.composer.render(dt);
  }

  screenshot(): string {
    this.composer.render(0);
    return this.renderer.domElement.toDataURL("image/jpeg", 0.92);
  }

  private disposeGroup(g: THREE.Group) {
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
      // Shape geometries are shared from a cache; only the terrain/water/particle ones are owned.
      if (m.geometry && (o.parent === this.land || o instanceof THREE.Points)) m.geometry.dispose();
    });
    g.clear();
  }
}

function animate(obj: THREE.Object3D, a: Animation, base: { pos: THREE.Vector3; rot: THREE.Euler }, t: number, phase: number, origin: [number, number]) {
  const sp = a.speed;
  switch (a.type) {
    case "spin": obj.rotation.y = base.rot.y + t * sp; break;
    case "bob": obj.position.y = base.pos.y + Math.sin(t * sp * 2 + phase) * a.amount; break;
    case "pulse": obj.scale.setScalar(1 + Math.sin(t * sp * 3) * 0.08 * a.amount); break;
    case "sway": obj.rotation.z = base.rot.z + Math.sin(t * sp * 2 + phase) * 0.06 * a.amount; break;
    case "drift": obj.position.x = base.pos.x + Math.sin(t * sp * 0.25 + phase) * a.amount * 3; break;
    case "orbit":
    case "flap": {
      const cx = a.center?.[0] ?? 0, cz = a.center?.[2] ?? 0;
      const r = a.radius ?? Math.max(5, Math.hypot(origin[0] - cx, origin[1] - cz));
      const ang = Math.atan2(origin[1] - cz, origin[0] - cx) + t * sp * 0.3;
      obj.position.x = cx + Math.cos(ang) * r;
      obj.position.z = cz + Math.sin(ang) * r;
      obj.position.y = base.pos.y + Math.sin(t * sp + phase) * a.amount;
      obj.rotation.y = -(ang + Math.PI / 2);
      break;
    }
  }
}
