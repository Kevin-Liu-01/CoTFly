import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * CoTFly's procedural flies in tanker headgear: segmented thorax and abdomen with bristles, faceted compound eyes,
 * veined iridescent wings, halteres, a proboscis and six jointed legs whose clawed feet grip. The cockpit specimen
 * (specimen.ts) poses one on the trackball; the card scene (tools/cotfly-card) seats them on tanks. Original, authored
 * geometry; no upstream fly mesh is copied (src/fly/data/NOTICE.md).
 *
 * One unit is about one body width, and every variant shares the same leg rig (hips, rest knees, toes at y = -0.62), so
 * a pose written for one fly fits them all. Variants differ in colour, proportions, pattern, wings, headgear and decal;
 * `size` is the variant's body width relative to the fruit fly, for scenes that show several together.
 */
export interface FlyLeg {
  side: number;
  index: number;
  upper: THREE.Mesh;
  lower: THREE.Mesh;
  foot: THREE.Mesh;
  hip: THREE.Vector3;
  knee: THREE.Vector3;
  toe: THREE.Vector3;
  tip: THREE.Vector3;
}
export interface FlyModel {
  root: THREE.Group;
  wings: THREE.Group[];
  legs: FlyLeg[];
  helmet: THREE.Mesh;
  variant: FlyVariant;
}
export type FlyHeadgear = "cvc" | "padded" | "goggles" | "beret" | "commander";
export type FlyDecal = "badge" | "star" | "chevron" | "roundel" | "bars" | "band";
export type FlyPattern = "banded" | "striped" | "metallic" | "tabanid" | "hover";
export interface FlyVariant {
  id: string;
  name: string;
  species: string;
  /** Body width relative to the fruit fly; the model itself is always about one unit wide. */
  size: number;
  thorax: number;
  abdomen: number;
  /** Pattern colour: tergite bands, thoracic stripes, wasp bands. */
  stripe: number;
  /** Second pattern colour: house fly flank, horse fly triangles, hover fly yellow. */
  accent: number;
  legs: number;
  eye: number;
  /** Horse flies carry coloured bands across the eye. */
  eyeBand?: number;
  /** 0 matte chitin, 1 a blow fly's metallic sheen. */
  metallic: number;
  pattern: FlyPattern;
  wing: { tint: number; opacity: number; length: number; width: number; stigma?: number };
  build: { eye: number; abdomenLength: number; abdomenWidth: number; abdomenDepth: number; bristles: number };
  headgear: FlyHeadgear;
  helmet: number;
  trim: number;
  decal: FlyDecal;
  decalColor: number;
}

export const FLY_VARIANTS: readonly FlyVariant[] = [
  {
    id: "fruit", name: "Fruit fly", species: "Drosophila melanogaster", size: 1,
    thorax: 0x6a4e2f, abdomen: 0xa88550, stripe: 0x33281b, accent: 0xc9a466, legs: 0x7a5c33,
    eye: 0xb02a1a, metallic: 0, pattern: "banded",
    wing: { tint: 0xe4ecd6, opacity: 0.3, length: 1, width: 1 },
    build: { eye: 1, abdomenLength: 1, abdomenWidth: 1, abdomenDepth: 1, bristles: 1 },
    headgear: "cvc", helmet: 0x435236, trim: 0x23291f, decal: "badge", decalColor: 0xd4ab57,
  },
  {
    id: "house", name: "House fly", species: "Musca domestica", size: 1.2,
    thorax: 0x6c6d68, abdomen: 0x77705f, stripe: 0x1c1d1b, accent: 0xb08f52, legs: 0x1e1e1c,
    eye: 0x7c2216, metallic: 0.05, pattern: "striped",
    wing: { tint: 0xd9ddd6, opacity: 0.32, length: 1.02, width: 1.08 },
    build: { eye: 1.14, abdomenLength: 0.95, abdomenWidth: 1.06, abdomenDepth: 0.95, bristles: 1.8 },
    headgear: "padded", helmet: 0x2b2622, trim: 0x55473a, decal: "star", decalColor: 0xc23a2c,
  },
  {
    id: "greenbottle", name: "Green bottle fly", species: "Lucilia sericata", size: 1.15,
    thorax: 0x2f7d45, abdomen: 0x2c8c4c, stripe: 0x123a20, accent: 0x9ac25a, legs: 0x1a1c19,
    eye: 0xa3301f, metallic: 0.9, pattern: "metallic",
    wing: { tint: 0xe0e6dc, opacity: 0.28, length: 0.98, width: 1.04 },
    build: { eye: 1.1, abdomenLength: 0.9, abdomenWidth: 1.12, abdomenDepth: 1.05, bristles: 1.5 },
    headgear: "goggles", helmet: 0x8b7f5c, trim: 0x3b3428, decal: "chevron", decalColor: 0xf0e8cf,
  },
  {
    id: "bluebottle", name: "Blue bottle fly", species: "Calliphora vomitoria", size: 1.3,
    thorax: 0x3b434e, abdomen: 0x2a4fa6, stripe: 0x141b30, accent: 0x7d94c9, legs: 0x18191b,
    eye: 0x8f2a1c, metallic: 0.85, pattern: "metallic",
    wing: { tint: 0xd8dde2, opacity: 0.3, length: 1.02, width: 1.1 },
    build: { eye: 1.1, abdomenLength: 0.95, abdomenWidth: 1.2, abdomenDepth: 1.12, bristles: 2.2 },
    headgear: "beret", helmet: 0x1a1b20, trim: 0x8c7a4c, decal: "roundel", decalColor: 0xb8312a,
  },
  {
    id: "horse", name: "Horse fly", species: "Tabanus sp.", size: 1.6,
    thorax: 0x4b4130, abdomen: 0x57452f, stripe: 0x2a2118, accent: 0xd2bd8c, legs: 0x8a6a40,
    eye: 0x2f7a3e, eyeBand: 0x7a3a86, metallic: 0, pattern: "tabanid",
    wing: { tint: 0x9c8a6c, opacity: 0.42, length: 1.08, width: 1.12 },
    build: { eye: 1.2, abdomenLength: 1.15, abdomenWidth: 1.24, abdomenDepth: 0.78, bristles: 0.6 },
    headgear: "commander", helmet: 0x5b6340, trim: 0x262a1c, decal: "bars", decalColor: 0xe3c35a,
  },
  {
    id: "hover", name: "Hover fly", species: "Episyrphus balteatus", size: 1.1,
    thorax: 0x46402a, abdomen: 0xe2a72c, stripe: 0x1b1710, accent: 0xf0b938, legs: 0xc98d35,
    eye: 0x7b3e1c, metallic: 0.35, pattern: "hover",
    wing: { tint: 0xf0f1e8, opacity: 0.22, length: 1.05, width: 0.96, stigma: 0x7a5a2c },
    build: { eye: 1.26, abdomenLength: 1.08, abdomenWidth: 1.02, abdomenDepth: 0.62, bristles: 0.3 },
    headgear: "cvc", helmet: 0xb39a68, trim: 0x2e271c, decal: "band", decalColor: 0x1b1710,
  },
];
export const FLY_VARIANT_IDS: readonly string[] = FLY_VARIANTS.map((v) => v.id);
export const DEFAULT_FLY_VARIANT = "fruit";
export function isFlyVariant(id: string | null | undefined): id is string {
  return !!id && FLY_VARIANT_IDS.includes(id);
}
/** The console's pilot: `?fly=<variant>` picks one; anything else keeps the fruit fly. */
export function flyVariantFromUrl(search = typeof location === "undefined" ? "" : location.search): string {
  const id = new URLSearchParams(search).get("fly");
  return isFlyVariant(id) ? id : DEFAULT_FLY_VARIANT;
}
/** The variant with this id; throws on an unknown id. */
export function getFlyVariant(id: string = DEFAULT_FLY_VARIANT): FlyVariant {
  const variant = FLY_VARIANTS.find((v) => v.id === id);
  if (!variant) throw new Error(`Unknown fly variant "${id}" (have ${FLY_VARIANT_IDS.join(", ")})`);
  return variant;
}

const axis = new THREE.Vector3(0, 1, 0), scratch = new THREE.Vector3();
/** Stretch a unit rod between two points (legs are re-posed each frame). */
export function setRod(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3): void {
  scratch.copy(b).sub(a);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.scale.y = scratch.length();
  mesh.quaternion.setFromUnitVectors(axis, scratch.normalize());
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const color = (hex: number) => new THREE.Color(hex);
/** Deterministic 0..1 hash, so every fly of a variant is identical. */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const standard = (hex: number, roughness = 0.6, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
/** Write a colour per vertex of a geometry from its (unit-sphere) position. */
function paint(geometry: THREE.BufferGeometry, painter: (n: THREE.Vector3, out: THREE.Color) => void) {
  const position = geometry.attributes.position, colors = new Float32Array(position.count * 3);
  const n = new THREE.Vector3(), out = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(position, i);
    painter(n, out);
    out.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}
const tint = (geometry: THREE.BufferGeometry, hex: number) => paint(geometry, (_, out) => out.setHex(hex));
/** Keep merged parts compatible: every part carries position, normal, uv and colour, non-indexed. */
function part(geometry: THREE.BufferGeometry, hex: number) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return tint(g, hex);
}

const unitSphere = new THREE.SphereGeometry(1, 30, 20);

/**
 * `headgear` names the variant whose tanker kit (headgear, helmet and trim colours, decal) the fly wears;
 * it defaults to the fly's own kit.
 */
export function createFlyModel(options: { variant?: string; headgear?: string } = {}): FlyModel {
  const variant = getFlyVariant(options.variant);
  const kit = options.headgear ? getFlyVariant(options.headgear) : variant;
  const { build } = variant;
  const fly = new THREE.Group();
  fly.name = `fly:${variant.id}`;
  const body = (roughness: number) =>
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: roughness * (1 - variant.metallic * 0.55),
      metalness: variant.metallic * 0.65,
      clearcoat: 0.25 + variant.metallic * 0.6,
      clearcoatRoughness: 0.35,
      iridescence: variant.metallic * 0.7,
      iridescenceIOR: 1.5,
      iridescenceThicknessRange: [260, 640],
    });
  const thoraxMat = body(0.5), abdomenMat = body(0.55);
  const legMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.5 });
  const bristleMat = standard(0x1a1713, 0.55);
  const chitin = standard(variant.thorax, 0.5, variant.metallic * 0.5);
  const dark = standard(0x22241f, 0.6);

  const ellipsoid = (material: THREE.Material, pos: THREE.Vector3, sx: number, sy: number, sz: number,
    geometry: THREE.BufferGeometry = unitSphere, parent: THREE.Object3D = fly) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(pos);
    mesh.scale.set(sx, sy, sz);
    parent.add(mesh);
    return mesh;
  };
  const painted = (material: THREE.Material, pos: THREE.Vector3, sx: number, sy: number, sz: number,
    painter: (n: THREE.Vector3, out: THREE.Color) => void, parent: THREE.Object3D = fly) =>
    ellipsoid(material, pos, sx, sy, sz, paint(unitSphere.clone(), painter), parent);
  const tube = (curve: THREE.Curve<THREE.Vector3>, radius: number, material: THREE.Material, parent: THREE.Object3D = fly) => {
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, radius, 6), material);
    parent.add(mesh);
    return mesh;
  };

  // Bristles: one instanced cone per fly, laid from a base point along a direction.
  const bristles: { at: THREE.Vector3; dir: THREE.Vector3; length: number; radius: number }[] = [];
  const bristle = (at: THREE.Vector3, dir: THREE.Vector3, length: number, radius = 0.006) =>
    bristles.push({ at, dir: dir.normalize(), length, radius });

  // ---- Thorax: collar, mesonotum, scutellum. --------------------------------------------------------------------
  const thoraxColor = color(variant.thorax), stripeColor = color(variant.stripe), accentColor = color(variant.accent);
  const thoraxPainter = (n: THREE.Vector3, out: THREE.Color) => {
    out.copy(thoraxColor).multiplyScalar(0.82 + 0.25 * Math.max(0, n.y));
    const x = Math.abs(n.x);
    if (variant.pattern === "striped" && n.y > 0.05 && ((x > 0.07 && x < 0.19) || (x > 0.34 && x < 0.48)))
      out.lerp(stripeColor, 0.85);
    if (variant.pattern === "tabanid" && n.y > 0.1 && ((x > 0.1 && x < 0.15) || (x > 0.38 && x < 0.43)))
      out.lerp(accentColor, 0.55);
    if (variant.pattern === "hover" && x > 0.72 && n.y > -0.25 && n.z > -0.4) out.lerp(accentColor, 0.9);
    if (variant.pattern === "banded" && n.y > 0.2 && x < 0.3) out.multiplyScalar(0.9 + 0.1 * Math.cos(x * 40));
  };
  painted(thoraxMat, v3(0, 0.01, 0.02), 0.32, 0.31, 0.44, thoraxPainter);
  painted(thoraxMat, v3(0, -0.01, 0.37), 0.25, 0.23, 0.13, thoraxPainter);
  painted(thoraxMat, v3(0, 0.19, -0.33), 0.17, 0.08, 0.11, (n, out) => {
    out.copy(variant.pattern === "hover" ? accentColor : thoraxColor).multiplyScalar(0.9 + 0.2 * Math.max(0, n.y));
  });
  // Microchaetae over the dorsum, then the paired macrochaetae that a dipterist would count.
  const micro = Math.round(46 * build.bristles);
  for (let i = 0; i < micro; i++) {
    const y = 0.25 + 0.75 * hash(i + 3), phi = i * 2.399963, r = Math.sqrt(1 - y * y);
    const n = v3(Math.cos(phi) * r, y, Math.sin(phi) * r);
    const at = v3(n.x * 0.32, 0.01 + n.y * 0.31, 0.02 + n.z * 0.44);
    bristle(at, n.clone().multiplyScalar(0.6).add(v3(0, 0.25, -0.75)), 0.05 + hash(i) * 0.03, 0.0045);
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const z = 0.26 - k * 0.15, x = side * 0.11;
      const y = 0.01 + 0.31 * Math.sqrt(Math.max(0, 1 - (x / 0.32) ** 2 - ((z - 0.02) / 0.44) ** 2));
      bristle(v3(x, y, z), v3(side * 0.15, 0.55, -1), 0.13 + 0.02 * k * Math.min(1, build.bristles), 0.008);
    }
    bristle(v3(side * 0.08, 0.25, -0.39), v3(side * 0.2, 0.25, -1), 0.17, 0.008);
    bristle(v3(side * 0.13, 0.24, -0.31), v3(side * 0.6, 0.3, -1), 0.13, 0.007);
    bristle(v3(side * 0.29, 0.1, 0.2), v3(side, 0.55, -0.35), 0.12, 0.007);
    bristle(v3(side * 0.3, 0.06, -0.12), v3(side, 0.4, -0.6), 0.11, 0.007);
  }

  // ---- Abdomen: overlapping tergites along a gentle downward curve. ----------------------------------------------
  const segments = 6, length = 1.22 * build.abdomenLength, start = -0.24;
  const abdomenColor = color(variant.abdomen);
  for (let i = 0; i < segments; i++) {
    const t = (i + 0.5) / segments;
    const r = 0.37 * build.abdomenWidth * Math.pow(Math.sin(Math.PI * (0.16 + 0.84 * t)), 0.55) + 0.03;
    const pos = v3(0, -0.04 - t * t * 0.16, start - t * length);
    const half = (length / segments) * 0.78;
    const seg = painted(abdomenMat, pos, r, r * 0.8 * build.abdomenDepth, half, (n, out) => {
      const x = Math.abs(n.x);
      out.copy(abdomenColor).multiplyScalar(0.72 + 0.32 * Math.max(0, n.y));
      switch (variant.pattern) {
        case "banded":
          if ((n.z < -0.12 && n.y > -0.5) || (i >= segments - 2 && n.y > -0.3)) out.lerp(stripeColor, 0.9);
          break;
        case "striped": {
          const bucket = Math.floor((Math.atan2(n.x, n.y) + Math.PI) / (Math.PI / 4));
          if ((bucket + (n.z > 0 ? 1 : 0) + i) % 2 === 0) out.multiplyScalar(0.62);
          if (x < 0.1 && n.y > 0) out.lerp(stripeColor, 0.85);
          if (i < 2 && x > 0.62 && n.y < 0.45) out.lerp(accentColor, 0.75);
          break;
        }
        case "metallic":
          if (n.z < -0.62) out.lerp(stripeColor, 0.55);
          break;
        case "tabanid":
          if (n.y > 0.2 && x < 0.32 * (0.5 - n.z * 0.5)) out.lerp(accentColor, 0.9);
          if (n.z < -0.58 && n.y > -0.1 && i < segments - 1) out.lerp(accentColor, 0.4);
          break;
        case "hover":
          if (i === 0) out.copy(stripeColor);
          else if (n.z > -0.15 && n.z < 0.5 && (x > 0.07 || i > 2)) out.copy(accentColor).multiplyScalar(0.85 + 0.2 * Math.max(0, n.y));
          else out.copy(stripeColor);
          break;
      }
    });
    seg.rotation.x = 0.1 + t * 0.2;
    // A fringe of marginal bristles along each tergite's rear edge.
    const fringe = Math.round(7 * build.bristles);
    for (let k = 0; k < fringe; k++) {
      const a = -1.2 + (2.4 * k) / Math.max(1, fringe - 1);
      const at = v3(Math.sin(a) * r * 0.95, pos.y + Math.cos(a) * r * 0.78 * build.abdomenDepth, pos.z - half * 0.55);
      bristle(at, v3(Math.sin(a) * 0.4, Math.cos(a) * 0.5, -1), 0.05 + 0.03 * Math.min(1, build.bristles), 0.0045);
    }
  }

  // ---- Head: capsule, face, faceted compound eyes, antennae, proboscis. -----------------------------------------
  const eyeScale = build.eye;
  ellipsoid(chitin, v3(0, 0.08, 0.52), 0.3, 0.26, 0.22);
  const mouthparts = color(variant.legs).lerp(color(variant.accent), 0.35).multiplyScalar(0.7).getHex();
  ellipsoid(standard(color(variant.accent).multiplyScalar(0.75).getHex(), 0.6), v3(0, 0.02, 0.69), 0.12, 0.16, 0.08);
  const eyeColor = color(variant.eye), bandColor = variant.eyeBand === undefined ? null : color(variant.eyeBand);
  for (const side of [-1, 1]) {
    const eye = new THREE.IcosahedronGeometry(1, 6);
    const position = eye.attributes.position, colors = new Float32Array(position.count * 3);
    const a = new THREE.Vector3(), c = new THREE.Color();
    // One colour per facet (three vertices), jittered so flat shading reads as ommatidia.
    for (let f = 0; f < position.count; f += 3) {
      a.fromBufferAttribute(position, f).add(scratch.fromBufferAttribute(position, f + 1)).add(scratch.fromBufferAttribute(position, f + 2)).normalize();
      c.copy(eyeColor);
      if (bandColor) {
        const band = Math.floor((a.y + 0.03 * Math.sin(a.z * 4) + 1.1) * 2.4);
        if (band % 2 === 1) c.copy(bandColor);
      }
      c.multiplyScalar(0.78 + 0.4 * hash(f * 0.37 + side));
      // A darker pseudopupil where the eye faces outward and forward.
      if (a.x * side > 0.62 && a.z > 0.15 && a.y > -0.3 && a.y < 0.35) c.multiplyScalar(0.7);
      for (let k = 0; k < 3; k++) c.toArray(colors, (f + k) * 3);
    }
    eye.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, vertexColors: true, flatShading: true, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12,
    });
    const ex = side * (0.243 + (eyeScale - 1) * 0.07);
    ellipsoid(eyeMat, v3(ex, 0.12 + (eyeScale - 1) * 0.06, 0.59), 0.18 * eyeScale, 0.235 * eyeScale, 0.2 * Math.sqrt(eyeScale), eye);
    // Antenna: scape, pedicel, a first flagellomere, then a feathered arista.
    ellipsoid(chitin, v3(side * 0.07, 0.15, 0.74), 0.035, 0.035, 0.04);
    ellipsoid(standard(variant.accent, 0.55), v3(side * 0.085, 0.1, 0.77), 0.045, 0.06, 0.085);
    const arista = new THREE.QuadraticBezierCurve3(v3(side * 0.1, 0.13, 0.8), v3(side * 0.16, 0.22, 0.88), v3(side * 0.2, 0.33, 0.89));
    tube(arista, 0.006, dark);
    for (let k = 1; k <= 5; k++) {
      const p = arista.getPoint(0.2 + k * 0.14);
      bristle(p.clone(), v3(side * 0.3, 0.6, 0.8), 0.035, 0.0025);
      bristle(p.clone(), v3(side * 0.6, 0.2, -0.6), 0.03, 0.0025);
    }
  }
  tube(new THREE.QuadraticBezierCurve3(v3(0, -0.02, 0.66), v3(0, -0.13, 0.75), v3(0, -0.19, 0.86)), 0.034, standard(mouthparts, 0.55));
  for (const side of [-1, 1]) ellipsoid(standard(mouthparts, 0.7), v3(side * 0.03, -0.2, 0.87), 0.036, 0.024, 0.046);

  // ---- Halteres: small knobbed balancers behind the wings. -------------------------------------------------------
  for (const side of [-1, 1]) {
    tube(new THREE.QuadraticBezierCurve3(v3(side * 0.23, 0.1, -0.27), v3(side * 0.29, 0.12, -0.32), v3(side * 0.33, 0.1, -0.38)), 0.008, chitin);
    ellipsoid(standard(variant.pattern === "hover" ? variant.accent : 0xd8c9a0, 0.5), v3(side * 0.335, 0.1, -0.39), 0.028, 0.024, 0.03);
  }

  // ---- Wings: iridescent membrane on veins (costa, L1-L5, two crossveins). ---------------------------------------
  const wings: THREE.Group[] = [];
  const wingMat = new THREE.MeshPhysicalMaterial({
    color: variant.wing.tint,
    transparent: true,
    opacity: variant.wing.opacity,
    roughness: 0.18,
    metalness: 0.05,
    iridescence: 1,
    iridescenceIOR: 1.33,
    iridescenceThicknessRange: [220, 680],
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const veinMat = standard(new THREE.Color(variant.wing.tint).multiplyScalar(0.32).getHex(), 0.5);
  const W = variant.wing.width, L = variant.wing.length;
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.21, 0.23, -0.06);
    wing.rotation.y = side * 0.25;
    fly.add(wing);
    wings.push(wing);
    const blade = new THREE.Group();
    blade.rotation.z = -side * 0.1; // the outer edge rests a little lower, over the abdomen's flank
    wing.add(blade);
    const p2 = (x: number, y: number) => new THREE.Vector2(side * x * W, y * L);
    const leading = new THREE.CubicBezierCurve(p2(0, 0), p2(0.36, -0.12), p2(0.92, -0.89), p2(0.74, -1.43));
    const trailing = new THREE.CubicBezierCurve(p2(0.74, -1.43), p2(0.58, -1.74), p2(0.19, -1.22), p2(0, 0));
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(leading.v1.x, leading.v1.y, leading.v2.x, leading.v2.y, leading.v3.x, leading.v3.y);
    shape.bezierCurveTo(trailing.v1.x, trailing.v1.y, trailing.v2.x, trailing.v2.y, 0, 0);
    const membrane = new THREE.Mesh(new THREE.ShapeGeometry(shape, 28), wingMat);
    membrane.rotation.x = Math.PI / 2;
    membrane.castShadow = false;
    blade.add(membrane);
    const at = (p: THREE.Vector2, lift = 0.006) => v3(p.x, lift, p.y);
    const root = at(p2(0.04, -0.06));
    const vein = (end: THREE.Vector2, bend: number) => {
      const e = at(end), mid = root.clone().lerp(e, 0.5);
      mid.x -= side * bend * W;
      return new THREE.QuadraticBezierCurve3(root, mid, e);
    };
    const longitudinal = [
      vein(leading.getPoint(0.5), 0.02),
      vein(leading.getPoint(0.86), 0.05),
      vein(trailing.getPoint(0.04), 0.08),
      vein(trailing.getPoint(0.2), 0.06),
      vein(trailing.getPoint(0.46), 0.02),
    ];
    const parts: THREE.BufferGeometry[] = [
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, k) => at(leading.getPoint(k / 11 * 0.97)))), 30, 0.009, 4),
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 14 }, (_, k) => at(trailing.getPoint(k / 13 * 0.9), 0.004))), 30, 0.0035, 4),
      ...longitudinal.map((curve, k) => new THREE.TubeGeometry(curve, 24, k < 2 ? 0.0065 : 0.0055, 4)),
      new THREE.TubeGeometry(new THREE.LineCurve3(longitudinal[2].getPoint(0.5), longitudinal[3].getPoint(0.52)), 2, 0.0045, 4),
      new THREE.TubeGeometry(new THREE.LineCurve3(longitudinal[3].getPoint(0.74), longitudinal[4].getPoint(0.7)), 2, 0.0045, 4),
    ];
    blade.add(new THREE.Mesh(mergeGeometries(parts), veinMat));
    if (variant.wing.stigma !== undefined) {
      const s = at(leading.getPoint(0.7), 0.007);
      ellipsoid(standard(variant.wing.stigma, 0.6), s, 0.06, 0.006, 0.025, unitSphere, blade).rotation.y = side * 0.9;
    }
  }

  // ---- Legs: coxa, femur, tibia with spurs, five tarsomeres ending in claws and pulvilli. -------------------------
  // Each segment is built at its rest length and divided back to a unit rod, so setRod's stretch leaves joints round.
  const legColor = variant.legs, jointColor = color(variant.legs).multiplyScalar(0.6).getHex();
  const padColor = 0xd9c79a;
  const legs: FlyLeg[] = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const hip = v3(side * 0.23, -0.07, 0.32 - i * 0.32),
        knee = v3(side * 0.66, -0.22, 0.55 - i * 0.55),
        toe = v3(side * 0.89, -0.62, 0.8 - i * 0.72),
        tip = toe.clone().add(v3(side * 0.13, -0.03, 0.1));
      const femurLength = hip.distanceTo(knee), tibiaLength = knee.distanceTo(toe), tarsusLength = toe.distanceTo(tip);
      const unit = (geometry: THREE.BufferGeometry, restLength: number) => geometry.scale(1, 1 / restLength, 1);
      // femur
      const femurParts = [
        part(new THREE.CylinderGeometry(0.022, 0.03, femurLength, 8), legColor),
        part(new THREE.SphereGeometry(0.027, 10, 8).translate(0, femurLength / 2, 0), jointColor),
      ];
      for (let k = 0; k < Math.round(4 * build.bristles); k++) {
        const y = -femurLength * 0.35 + (k * femurLength * 0.7) / Math.max(1, Math.round(4 * build.bristles) - 1);
        femurParts.push(part(new THREE.ConeGeometry(0.004, 0.05, 4).rotateZ(-0.9).translate(0.024, y + 0.015, 0), 0x1b1915));
      }
      // tibia, with a ring of spurs at its far end
      const tibiaParts = [
        part(new THREE.CylinderGeometry(0.014, 0.019, tibiaLength, 8), legColor),
        part(new THREE.SphereGeometry(0.017, 8, 6).translate(0, tibiaLength / 2, 0), jointColor),
      ];
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        tibiaParts.push(part(new THREE.ConeGeometry(0.004, 0.045, 4).translate(Math.cos(a) * 0.014, tibiaLength / 2 + 0.01, Math.sin(a) * 0.014), 0x1b1915));
      }
      for (let k = 0; k < Math.round(5 * build.bristles); k++) {
        const y = -tibiaLength * 0.4 + hash(k + i * 7) * tibiaLength * 0.75, a = hash(k * 3 + side) * Math.PI * 2;
        tibiaParts.push(part(new THREE.ConeGeometry(0.003, 0.04, 4).rotateZ(-0.7).rotateY(a).translate(Math.cos(a) * 0.015, y, -Math.sin(a) * 0.015), 0x1b1915));
      }
      // tarsus: five beads, then two claws hooked toward the ground and two pale pulvilli between them
      const tarsusParts: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 5; k++) {
        const y = -tarsusLength / 2 + ((k + 0.5) / 5) * tarsusLength, r = 0.011 - k * 0.0012;
        tarsusParts.push(part(new THREE.SphereGeometry(1, 8, 6).scale(r, tarsusLength / 9, r).translate(0, y, 0), jointColor));
      }
      const restDir = tip.clone().sub(toe).normalize();
      const toLocal = new THREE.Quaternion().setFromUnitVectors(axis, restDir).invert();
      const down = v3(0, -1, 0).applyQuaternion(toLocal).setY(0).normalize();
      const across = v3(0, 1, 0).cross(down).normalize();
      const end = v3(0, tarsusLength / 2, 0);
      for (const s of [-1, 1]) {
        const base = end.clone().addScaledVector(across, s * 0.009);
        const claw = new THREE.QuadraticBezierCurve3(base, base.clone().add(v3(0, 0.03, 0)).addScaledVector(across, s * 0.008),
          base.clone().add(v3(0, 0.022, 0)).addScaledVector(down, 0.03).addScaledVector(across, s * 0.012));
        tarsusParts.push(part(new THREE.TubeGeometry(claw, 6, 0.0035, 4), 0x141310));
        const pad = end.clone().add(v3(0, 0.008, 0)).addScaledVector(across, s * 0.007).addScaledVector(down, 0.01);
        tarsusParts.push(part(new THREE.SphereGeometry(1, 8, 6).scale(0.011, 0.014, 0.011).translate(pad.x, pad.y, pad.z), padColor));
      }
      const mesh = (parts: THREE.BufferGeometry[], restLength: number) => {
        const m = new THREE.Mesh(unit(mergeGeometries(parts), restLength), legMat);
        fly.add(m);
        return m;
      };
      const upper = mesh(femurParts, femurLength), lower = mesh(tibiaParts, tibiaLength), foot = mesh(tarsusParts, tarsusLength);
      setRod(upper, hip, knee);
      setRod(lower, knee, toe);
      setRod(foot, toe, tip);
      legs.push({ side, index: i, upper, lower, foot, hip, knee, toe, tip });
      ellipsoid(chitin, hip, 0.045, 0.05, 0.05);
      ellipsoid(standard(jointColor, 0.5), hip.clone().lerp(knee, 0.06), 0.032, 0.032, 0.032);
    }

  // ---- Bristles, as one instanced mesh. --------------------------------------------------------------------------
  const cone = new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0);
  const instanced = new THREE.InstancedMesh(cone, bristleMat, bristles.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  bristles.forEach((b, k) => {
    q.setFromUnitVectors(axis, b.dir);
    instanced.setMatrixAt(k, m.compose(b.at, q, s.set(b.radius, b.length, b.radius)));
  });
  fly.add(instanced);

  // ---- Headgear. ---------------------------------------------------------------------------------------------------
  const helmet = createHeadgear(kit);
  helmet.position.set(0, 0.34 + (eyeScale - 1) * 0.2, 0.5);
  helmet.scale.setScalar(1 + (eyeScale - 1) * 0.4); // wider eyes, wider helmet
  fly.add(helmet);

  fly.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = mesh.material !== wingMat;
    mesh.receiveShadow = true;
  });
  return { root: fly, wings, legs, helmet, variant };
}

/**
 * The tanker's headgear. The returned mesh is the crown; brims, earcups, microphones, goggles and decals are its
 * children, so the cockpit's helmet wobble moves them together. Its origin sits at the base of the crown.
 */
function createHeadgear(variant: FlyVariant): THREE.Mesh {
  const shell = standard(variant.helmet, variant.headgear === "padded" ? 0.55 : 0.7, variant.headgear === "padded" ? 0.05 : 0.12);
  const trim = standard(variant.trim, 0.6);
  const rubber = standard(0x1d1f1b, 0.75);
  const decal = standard(variant.decalColor, 0.45, 0.2);
  const a = 0.37, b = variant.headgear === "padded" ? 0.28 : variant.headgear === "beret" ? 0.16 : 0.26, c = 0.34; // crown radii
  const dome = new THREE.SphereGeometry(1, 44, 22, 0, Math.PI * 2, 0, Math.PI / 2).scale(a, b, c);
  const crown = new THREE.Mesh(dome, shell);
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    crown.add(mesh);
    return mesh;
  };
  /** A point on the crown at an azimuth (0 = forward, +x positive) and elevation, with its outward normal. */
  const onCrown = (azimuth: number, elevation: number, lift = 0.006) => {
    const p = v3(a * Math.cos(elevation) * Math.sin(azimuth), b * Math.sin(elevation), c * Math.cos(elevation) * Math.cos(azimuth));
    const n = v3(p.x / (a * a), p.y / (b * b), p.z / (c * c)).normalize();
    return { p: p.addScaledVector(n, lift), n };
  };
  const stick = (mesh: THREE.Mesh, azimuth: number, elevation: number, lift?: number) => {
    const { p, n } = onCrown(azimuth, elevation, lift);
    mesh.position.copy(p);
    mesh.quaternion.setFromUnitVectors(v3(0, 0, 1), n);
    crown.add(mesh);
    return mesh;
  };
  /** A meridian rib over the crown at lateral offset x: a padded roll (shlemofon) or a moulded ridge (CVC). */
  const rib = (x: number, radius: number, material: THREE.Material) => {
    const r = Math.sqrt(Math.max(0.01, 1 - (x / a) ** 2));
    const points = Array.from({ length: 25 }, (_, k) => {
      const t = (k / 24) * Math.PI;
      return v3(x, b * r * Math.sin(t), c * r * Math.cos(t));
    });
    return add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, radius, 8), material);
  };
  /** A ring around the crown at height y (on its surface, times grow). */
  const rim = (y: number, radius: number, material: THREE.Material, grow = 1) => {
    const r = Math.sqrt(Math.max(0, 1 - (y / b) ** 2)) * grow;
    const points = Array.from({ length: 48 }, (_, k) => {
      const t = (k / 48) * Math.PI * 2;
      return v3(a * r * Math.sin(t), y, c * r * Math.cos(t));
    });
    return add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 64, radius, 8, true), material);
  };
  const earcup = (side: number, material: THREE.Material, radius = 0.11) => {
    const cup = add(new THREE.CylinderGeometry(radius, radius * 1.06, 0.07, 24).rotateZ(Math.PI / 2), material, side * 0.355, -0.2, -0.02);
    add(new THREE.TorusGeometry(radius * 0.72, 0.012, 6, 24).rotateY(Math.PI / 2), trim, side * 0.392, -0.2, -0.02);
    return cup;
  };
  const microphone = (side: number) => {
    const from = v3(side * 0.37, -0.25, 0.02), to = v3(side * 0.12, -0.45, 0.38);
    const boom = new THREE.QuadraticBezierCurve3(from, v3(side * 0.38, -0.4, 0.3), to);
    add(new THREE.TubeGeometry(boom, 16, 0.011, 6), rubber);
    add(new THREE.SphereGeometry(1, 14, 10).scale(0.035, 0.028, 0.045), rubber, to.x, to.y, to.z + 0.01);
  };
  const goggles = (elevation: number, strap: boolean) => {
    for (const side of [-1, 1]) {
      const lens = stick(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.05, 24).rotateX(Math.PI / 2), trim), side * 0.42, elevation, 0.02);
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.07, 24),
        new THREE.MeshPhysicalMaterial({ color: 0x9fc2c8, roughness: 0.05, metalness: 0.1, clearcoat: 1, iridescence: 0.6, iridescenceIOR: 1.4 }));
      glass.position.z = 0.026;
      lens.add(glass);
    }
    stick(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.02), trim), 0, elevation, 0.012);
    if (strap) rim(0.07, 0.014, rubber, 1.02);
  };

  switch (variant.headgear) {
    case "cvc": {
      // Combat vehicle crewman helmet: moulded ribs, a padded rim, earcups and a boom microphone.
      for (const x of [-0.13, 0, 0.13]) rib(x, 0.018, shell);
      rim(0, 0.024, trim);
      earcup(-1, shell);
      earcup(1, shell);
      microphone(1);
      add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(v3(-0.34, -0.25, 0.02), v3(0, -0.52, 0.05), v3(0.34, -0.25, 0.02)), 16, 0.008, 5), rubber);
      break;
    }
    case "padded": {
      // Padded leather tanker's helmet: five rolls front to back, ear flaps, goggles on the brow.
      for (const x of [-0.24, -0.12, 0, 0.12, 0.24]) rib(x, 0.03, shell);
      rim(0, 0.03, shell, 1.02);
      for (const side of [-1, 1]) {
        add(new THREE.SphereGeometry(1, 20, 14).scale(0.06, 0.15, 0.13), shell, side * 0.35, -0.16, -0.02);
        add(new THREE.TubeGeometry(new THREE.LineCurve3(v3(side * 0.34, -0.29, 0.02), v3(side * 0.24, -0.4, 0.16)), 2, 0.01, 5), trim);
      }
      goggles(0.5, false);
      break;
    }
    case "goggles": {
      // Smooth crash helmet with a short peak and big goggles riding the brow.
      rim(0, 0.022, trim);
      const peakMat = shell.clone();
      peakMat.side = THREE.DoubleSide;
      const peak = add(new THREE.RingGeometry(1, 1.32, 32, 1, -Math.PI / 2 - 0.85, 1.7).rotateX(-Math.PI / 2).scale(a, 1, c), peakMat, 0, 0.01, 0);
      peak.rotation.x = 0.16;
      earcup(-1, trim, 0.095);
      earcup(1, trim, 0.095);
      goggles(0.38, true);
      break;
    }
    case "beret": {
      // A beret pulled over to the right, a leather band and a headset over it.
      crown.geometry = new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(a * 1.02, 0.16, c * 1.02);
      add(new THREE.SphereGeometry(1, 36, 18).scale(0.4, 0.13, 0.38), shell, 0.08, 0.13, -0.03).rotation.z = -0.32;
      add(new THREE.SphereGeometry(1, 10, 8).scale(0.025, 0.02, 0.025), shell, 0.15, 0.24, -0.03);
      rim(0.005, 0.032, trim, 1.02);
      add(new THREE.TorusGeometry(0.37, 0.014, 6, 40, Math.PI), rubber, 0, -0.02, -0.04);
      earcup(-1, rubber, 0.1);
      earcup(1, rubber, 0.1);
      microphone(-1);
      break;
    }
    case "commander": {
      // Commander's helmet: ribbed crown, a sun visor flipped up, earcups, microphone and a radio whip.
      for (const x of [-0.12, 0.12]) rib(x, 0.016, shell);
      rim(0, 0.026, trim);
      const visor = add(new THREE.SphereGeometry(1, 36, 6, Math.PI / 2 - 1.1, 2.2, 0.35, 0.55).scale(a * 1.06, b * 1.12, c * 1.12),
        new THREE.MeshPhysicalMaterial({ color: 0x3a3424, roughness: 0.08, metalness: 0.3, clearcoat: 1, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      visor.position.y = 0.01;
      earcup(-1, shell);
      earcup(1, shell);
      microphone(1);
      add(new THREE.CylinderGeometry(0.004, 0.009, 0.62, 5).rotateX(-0.35), rubber, -0.3, 0.12, -0.2);
      add(new THREE.SphereGeometry(0.014, 8, 6), rubber, -0.3, 0.41, -0.3);
      break;
    }
  }

  // Decals.
  switch (variant.decal) {
    case "badge": {
      const plate = stick(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.012), decal), 0, 0.42);
      const inset = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 0.012), trim);
      inset.position.z = 0.006;
      plate.add(inset);
      break;
    }
    case "star": {
      const star = new THREE.Shape();
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? 0.028 : 0.07, t = (k / 10) * Math.PI * 2 + Math.PI / 2;
        if (k) star.lineTo(Math.cos(t) * r, Math.sin(t) * r);
        else star.moveTo(Math.cos(t) * r, Math.sin(t) * r);
      }
      stick(new THREE.Mesh(new THREE.ShapeGeometry(star), decal), 0, 0.98, 0.034);
      break;
    }
    case "chevron": {
      for (const side of [-1, 1])
        for (let k = 0; k < 2; k++) {
          const chevron = new THREE.Shape();
          chevron.moveTo(-0.07, 0.03 - k * 0.045).lineTo(0, -0.01 - k * 0.045).lineTo(0.07, 0.03 - k * 0.045)
            .lineTo(0.07, 0.008 - k * 0.045).lineTo(0, -0.032 - k * 0.045).lineTo(-0.07, 0.008 - k * 0.045).closePath();
          stick(new THREE.Mesh(new THREE.ShapeGeometry(chevron), decal), side * 1.25, 0.45);
        }
      break;
    }
    case "roundel": {
      const roundel = stick(new THREE.Mesh(new THREE.CircleGeometry(0.075, 28), standard(0xece6d6, 0.5)), -0.42, 0.25, 0.04);
      [[0.05, standard(0x2c3f7a, 0.5)], [0.026, decal]].forEach(([radius, material], k) => {
        const ring = new THREE.Mesh(new THREE.CircleGeometry(radius as number, 28), material as THREE.Material);
        ring.position.z = 0.002 * (k + 1);
        roundel.add(ring);
      });
      break;
    }
    case "bars":
      for (const k of [0, 1]) stick(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.012), decal), 0, 0.5 + k * 0.13);
      break;
    case "band":
      for (let k = 0; k < 2; k++) rim(0.06 + k * 0.045, 0.02, k ? decal : standard(0xe8b43a, 0.5), 1.04);
      break;
  }
  return crown;
}
