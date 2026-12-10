import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Small helpers for the specimen rig: a static batch that merges every fixed part into one mesh per material (the
 * whole bench, console shell and lab costs a handful of draw calls), and seeded canvas textures. All geometry is
 * authored here in code (src/fly/data/NOTICE.md).
 */
export interface Place {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  /** Cast shadows (default true). Fine detail such as rivets and labels stays out of the shadow pass. */
  shadow?: boolean;
}

const euler = new THREE.Euler(),
  quat = new THREE.Quaternion(),
  pos = new THREE.Vector3(),
  scl = new THREE.Vector3();
export function placeMatrix(p: Place, out = new THREE.Matrix4()) {
  euler.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
  quat.setFromEuler(euler);
  pos.set(p.x ?? 0, p.y ?? 0, p.z ?? 0);
  scl.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
  return out.compose(pos, quat, scl);
}

/** Bring a geometry to the shared layout: non-indexed position, normal and uv. */
function normalize(geometry: THREE.BufferGeometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const name of Object.keys(g.attributes))
    if (name !== "position" && name !== "normal" && name !== "uv") g.deleteAttribute(name);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv)
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 2), 2));
  g.clearGroups();
  return g;
}

/** A full placement matrix plus its shadow flag, for parts posed relative to an aimed frame. */
export interface Placed {
  matrix: THREE.Matrix4;
  shadow?: boolean;
}

export function createBatch() {
  const buckets = new Map<string, { material: THREE.Material; shadow: boolean; parts: THREE.BufferGeometry[] }>();
  const m = new THREE.Matrix4();
  const api = {
    /** Add a copy of `geometry` placed by `p` (or by a full matrix). The source geometry is not consumed. */
    add(geometry: THREE.BufferGeometry, material: THREE.Material, p: Place | Placed | THREE.Matrix4 = {}) {
      const shadow = p instanceof THREE.Matrix4 ? true : p.shadow ?? true;
      const matrix = p instanceof THREE.Matrix4 ? p : "matrix" in p ? p.matrix : placeMatrix(p, m);
      const g = normalize(geometry).applyMatrix4(matrix);
      const key = `${material.uuid}:${shadow}`;
      let bucket = buckets.get(key);
      if (!bucket) buckets.set(key, (bucket = { material, shadow, parts: [] }));
      bucket.parts.push(g);
      return api;
    },
    /** Merge everything added so far into `parent`; returns the meshes (one per material and shadow flag). */
    build(parent: THREE.Object3D) {
      const meshes: THREE.Mesh[] = [];
      for (const { material, shadow, parts } of buckets.values()) {
        const merged = mergeGeometries(parts, false);
        parts.forEach((g) => g.dispose());
        if (!merged) continue;
        const mesh = new THREE.Mesh(merged, material);
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        parent.add(mesh);
        meshes.push(mesh);
      }
      buckets.clear();
      return meshes;
    },
  };
  return api;
}

/** Deterministic 0..1 noise so the rig looks the same on every load. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTexture(
  width: number,
  height: number,
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void,
  options: { srgb?: boolean; repeat?: [number, number]; anisotropy?: number } = {},
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (options.srgb !== false) texture.colorSpace = THREE.SRGBColorSpace;
  if (options.repeat) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(...options.repeat);
  }
  texture.anisotropy = options.anisotropy ?? 4;
  return texture;
}

/** Speckle, mottling and edge wear over a flat paint colour. */
export function paintNoise(c: CanvasRenderingContext2D, w: number, h: number, seed: number, strength = 1) {
  const rand = seeded(seed);
  for (let i = 0; i < (w * h) / 90; i++) {
    const light = rand() > 0.5;
    c.fillStyle = light ? `rgba(255,248,220,${0.025 * strength})` : `rgba(0,0,0,${0.05 * strength})`;
    const r = 1 + rand() * 2.5;
    c.fillRect(rand() * w, rand() * h, r, r);
  }
  for (let i = 0; i < 26; i++) {
    const x = rand() * w,
      y = rand() * h,
      r = 30 + rand() * 120;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${0.06 * strength})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/** A rounded rectangle path. */
export function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** A soft round glow sprite texture, shared by halos and point sprites. */
export function glowTexture(size = 64, falloff = 2.2) {
  return canvasTexture(size, size, (c, w) => {
    const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      g.addColorStop(t, `rgba(255,255,255,${Math.pow(1 - t, falloff).toFixed(3)})`);
    }
    c.fillStyle = g;
    c.fillRect(0, 0, w, w);
  }, { srgb: false });
}
