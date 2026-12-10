import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { CONTROL_POSITIONS } from "./actuators.ts";
import type { FlyKey } from "./actuators.ts";
import { canvasTexture, createBatch, glowTexture, paintNoise, placeMatrix, roundRect, seeded } from "./rigKit.ts";
import type { Place, Placed } from "./rigKit.ts";
import type { SpecimenSignals } from "./specimen.ts";

/**
 * The tethered-fly rig around the specimen: an armoured tank console the fly operates, an air-supported trackball in
 * a machined cup, and the lab bench it stands on (optical breadboard, LED panorama, IR cameras, tether manipulator and
 * an instrument rack). Every fixed part is merged into one mesh per material; only parts that move or light up from
 * `SpecimenSignals` stay separate. All geometry and textures are authored here (src/fly/data/NOTICE.md).
 */
export const BALL_CENTER = new THREE.Vector3(0, -1.24, 0);
export const BALL_RADIUS = 1.55;
const BENCH_Y = -3.6;
const DECK_Y = 0.15;

type Button = { key: FlyKey; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; rest: number };

export interface RigFrame {
  now: number;
  dt: number;
  walking: boolean;
  throttle: number;
  steer: number;
  /** World position of the fly's thorax, where the tether wire attaches. */
  thorax: THREE.Vector3;
  /** Camera elevation, 0 level to 1 straight down; the tether rig hides from a plan view so the fly stays clear. */
  overhead: number;
}

export function createRig(scene: THREE.Scene, signals: SpecimenSignals) {
  const batch = createBatch();
  const add = batch.add;
  const rand = seeded(281);

  // ---- Materials -------------------------------------------------------------------------------------------------
  const paintTex = canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = "#f4f4f0";
    c.fillRect(0, 0, w, h);
    paintNoise(c, w, h, 17, 2.4);
  }, { repeat: [2, 2] });
  const std = (color: number, roughness: number, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const olive = std(0x56613f, 0.6, 0.25, { map: paintTex });
  const oliveDark = std(0x343c29, 0.68, 0.25, { map: paintTex });
  const gunmetal = std(0x474c45, 0.36, 0.78);
  const steel = std(0xa4a89c, 0.28, 0.92);
  const brass = std(0xc9a15a, 0.3, 0.92);
  const rubber = std(0x121614, 0.86, 0.05);
  const anodized = std(0x1c201d, 0.42, 0.65);
  const cupMetal = std(0x3e4733, 0.3, 0.75);
  const redPaint = std(0x9a2b1c, 0.48, 0.2, { map: paintTex });
  const glassMat = std(0xbfd0c4, 0.12, 0.1, { transparent: true, opacity: 0.38, depthWrite: false });
  const foodMat = std(0xc28c3f, 0.8);
  const plugMat = std(0xe8e0c8, 0.95);
  const irMat = new THREE.MeshBasicMaterial({ color: 0x9a2416 });
  const lensMat = std(0x0b1416, 0.05, 0.6);
  const haloTex = glowTexture(64, 2.4);
  const haloMat = (color: number, opacity: number) =>
    new THREE.MeshBasicMaterial({
      color, map: haloTex, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
  const irHalo = haloMat(0xff3b1f, 0.32);

  // Shared primitives (consumed by the batch, so one copy each).
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const rbox = (w: number, h: number, d: number, r = 0.02, s = 2) => new RoundedBoxGeometry(w, h, d, s, r);
  const cyl = (rt: number, rb: number, h: number, seg = 24) => new THREE.CylinderGeometry(rt, rb, h, seg);
  const dome = new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  const hex = new THREE.CylinderGeometry(1, 1, 1, 6);

  // Rivets: one instanced dome for every fastener on the rig.
  const rivets: THREE.Matrix4[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const rivet = (x: number, y: number, z: number, n: THREE.Vector3, r = 0.017) => {
    const q = new THREE.Quaternion().setFromUnitVectors(up, n.clone().normalize());
    rivets.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(r, r * 0.55, r)));
  };
  const nx = new THREE.Vector3(1, 0, 0), nxn = new THREE.Vector3(-1, 0, 0), ny = new THREE.Vector3(0, 1, 0), nz = new THREE.Vector3(0, 0, 1);

  /** A matrix whose +z points from `from` to `to`, for aiming cameras and lights. */
  const aim = (from: THREE.Vector3, to: THREE.Vector3) => {
    const m = new THREE.Matrix4().lookAt(to, from, up);
    return m.setPosition(from);
  };
  const local = (frame: THREE.Matrix4, p: Place): Placed => ({ matrix: frame.clone().multiply(placeMatrix(p)), shadow: p.shadow });
  const pointIn = (frame: THREE.Matrix4, p: Place) => new THREE.Vector3().setFromMatrixPosition(local(frame, p).matrix);

  // A cable: a draped tube through the given points.
  const cable = (points: THREE.Vector3[], radius: number, material: THREE.Material = rubber, shadow = false) =>
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), Math.max(24, points.length * 14), radius, 6), material, { shadow });
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // ---- Lab: optical breadboard, its frame and isolation legs, the floor -------------------------------------------
  const holes = canvasTexture(128, 128, (c, w) => {
    c.fillStyle = "#3a403b";
    c.fillRect(0, 0, w, w);
    paintNoise(c, w, w, 5, 0.6);
    for (const [x, y] of [[32, 32], [96, 32], [32, 96], [96, 96]]) {
      c.fillStyle = "#525a53";
      c.beginPath();
      c.arc(x!, y! + 1.5, 10, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#0b0d0c";
      c.beginPath();
      c.arc(x!, y!, 9, 0, Math.PI * 2);
      c.fill();
    }
  }, { repeat: [24, 18], anisotropy: 8 });
  const benchSide = std(0x202522, 0.5, 0.6);
  const benchTop = std(0xffffff, 0.48, 0.55, { map: holes });
  const bench = new THREE.Mesh(new THREE.BoxGeometry(11, 0.3, 8.2), [benchSide, benchSide, benchTop, benchSide, benchSide, benchSide]);
  bench.position.set(0, BENCH_Y - 0.15, -0.45);
  bench.receiveShadow = true;
  scene.add(bench);
  add(rbox(10.6, 0.5, 7.6, 0.04), gunmetal, { y: BENCH_Y - 0.56, z: -0.45, shadow: false });
  for (const x of [-4.6, 4.6])
    for (const z of [-3.6, 2.7]) {
      add(cyl(0.38, 0.42, 3.2, 28), gunmetal, { x, y: BENCH_Y - 2.4, z, shadow: false });
      add(cyl(0.46, 0.46, 0.34, 28), rubber, { x, y: BENCH_Y - 1.0, z, shadow: false });
    }
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2), std(0x0b120f, 0.95));
  floor.position.y = BENCH_Y - 4;
  floor.receiveShadow = false;
  scene.add(floor);

  // ---- Air-supported trackball: foam ball, machined cup, plenum and the air line -----------------------------------
  const ballTex = canvasTexture(1024, 512, (c, w, h) => {
    c.fillStyle = "#a39c84";
    c.fillRect(0, 0, w, h);
    paintNoise(c, w, h, 41, 1.2);
    const r = seeded(9);
    // Irregular dark blotches, widened toward the poles so they stay round on the sphere.
    for (let i = 0; i < 900; i++) {
      const lat = Math.asin(r() * 2 - 1), x = r() * w, y = (0.5 - lat / Math.PI) * h;
      const size = 2.5 + r() * r() * 11, stretch = 1 / Math.max(0.2, Math.cos(lat));
      const radii = Array.from({ length: 9 }, () => size * (0.65 + r() * 0.5));
      c.fillStyle = `rgba(${38 + r() * 14},${42 + r() * 12},${32 + r() * 10},${0.55 + r() * 0.3})`;
      // Draw again one width over so blotches cross the texture seam whole.
      for (const shift of [0, x < w / 2 ? w : -w]) {
        c.beginPath();
        radii.forEach((rr, k) => {
          const a = (k / 9) * Math.PI * 2, px = x + shift + Math.cos(a) * rr * stretch, py = y + Math.sin(a) * rr;
          if (k) c.lineTo(px, py);
          else c.moveTo(px, py);
        });
        c.closePath();
        c.fill();
      }
    }
  });
  const foamBump = canvasTexture(256, 256, (c, w) => {
    c.fillStyle = "#808080";
    c.fillRect(0, 0, w, w);
    const r = seeded(77);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = r() > 0.5 ? "#6a6a6a" : "#999999";
      c.fillRect(r() * w, r() * w, 1 + r() * 2, 1 + r() * 2);
    }
  }, { srgb: false, repeat: [6, 3] });
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 72, 48),
    std(0xffffff, 0.92, 0, { map: ballTex, bumpMap: foamBump, bumpScale: 0.6 }),
  );
  ball.position.copy(BALL_CENTER);
  ball.castShadow = true;
  ball.receiveShadow = true;
  scene.add(ball);

  const cupR = BALL_RADIUS + 0.05, rimDrop = 0.62, rimY = BALL_CENTER.y - rimDrop;
  const rimInner = Math.sqrt(cupR * cupR - rimDrop * rimDrop);
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const phi = 0.13 + (Math.acos(rimDrop / cupR) - 0.13) * (i / 14);
    profile.push(new THREE.Vector2(Math.sin(phi) * cupR, BALL_CENTER.y - Math.cos(phi) * cupR));
  }
  profile.push(
    new THREE.Vector2(rimInner + 0.03, rimY + 0.03),
    new THREE.Vector2(rimInner + 0.08, rimY + 0.04),
    new THREE.Vector2(1.74, rimY + 0.04),
    new THREE.Vector2(1.79, rimY),
    new THREE.Vector2(1.8, rimY - 0.08),
    new THREE.Vector2(1.76, rimY - 0.42),
    new THREE.Vector2(1.6, BENCH_Y + 0.82),
    new THREE.Vector2(1.3, BENCH_Y + 0.62),
    new THREE.Vector2(1.04, BENCH_Y + 0.6),
  );
  add(new THREE.LatheGeometry(profile, 72), cupMetal);
  add(new THREE.TorusGeometry(rimInner + 0.16, 0.035, 10, 72).rotateX(Math.PI / 2), brass, { y: rimY + 0.045 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.2, r = 1.77;
    rivet(Math.sin(a) * r, rimY - 0.2, Math.cos(a) * r, v(Math.sin(a), 0.05, Math.cos(a)), 0.022);
  }
  // Plenum below the bowl, bolted to the breadboard; the air jet rises through the bowl's central bore.
  add(cyl(1.04, 1.08, 0.48, 48), anodized, { y: BENCH_Y + 0.36 });
  add(cyl(1.38, 1.4, 0.12, 48), gunmetal, { y: BENCH_Y + 0.06 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    add(hex, steel, { x: Math.sin(a) * 1.25, y: BENCH_Y + 0.14, z: Math.cos(a) * 1.25, sx: 0.045, sy: 0.05, sz: 0.045, shadow: false });
  }
  add(cyl(0.11, 0.11, 0.3, 16).rotateZ(Math.PI / 2), brass, { x: 1.12, y: BENCH_Y + 0.36, z: 0.3 });
  cable([v(1.26, BENCH_Y + 0.36, 0.3), v(1.7, BENCH_Y + 0.3, 0.7), v(2.2, BENCH_Y + 0.12, 1.3), v(2.55, BENCH_Y + 0.12, 1.75)], 0.055, oliveDark, true);
  // Regulator with its own pressure gauge.
  const regulator = v(2.75, BENCH_Y, 1.95);
  add(rbox(0.42, 0.36, 0.32, 0.04), gunmetal, { x: regulator.x, y: BENCH_Y + 0.18, z: regulator.z });
  add(cyl(0.09, 0.09, 0.16, 20), brass, { x: regulator.x, y: BENCH_Y + 0.44, z: regulator.z });
  add(cyl(0.12, 0.12, 0.05, 24).rotateX(Math.PI / 2), brass, { x: regulator.x, y: BENCH_Y + 0.22, z: regulator.z + 0.18 });
  cable([v(2.95, BENCH_Y + 0.15, 1.95), v(3.6, BENCH_Y + 0.04, 1.6), v(4.4, BENCH_Y + 0.04, -0.5), v(4.6, BENCH_Y + 0.04, -3.0)], 0.04, oliveDark);
  // Faint air film where the jet escapes around the ball.
  const airGlow = new THREE.Mesh(
    new THREE.TorusGeometry(rimInner - 0.01, 0.025, 6, 96).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xcfe6c4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  );
  airGlow.position.y = rimY + 0.03;
  scene.add(airGlow);

  // ---- LED panorama behind the fly: only its inner face renders, so it vanishes when the view swings behind it ------
  const LED_COLS = 192, LED_ROWS = 44, PX = 8;
  const arenaR = 2.95, arenaLow = -0.55, arenaHigh = 1.6;
  const arenaStart = Math.PI * 0.56, arenaLength = Math.PI * 0.88;
  const ledGrid = (lit: (col: number, row: number) => number, base: string) =>
    canvasTexture(LED_COLS * PX, LED_ROWS * PX, (c) => {
      c.fillStyle = base;
      c.fillRect(0, 0, LED_COLS * PX, LED_ROWS * PX);
      for (let col = 0; col < LED_COLS; col++)
        for (let row = 0; row < LED_ROWS; row++) {
          const level = lit(col, row);
          if (level <= 0) continue;
          c.fillStyle = `rgba(255,255,255,${level})`;
          c.beginPath();
          c.arc(col * PX + PX / 2, row * PX + PX / 2, PX * 0.32, 0, Math.PI * 2);
          c.fill();
        }
    });
  const arenaPanel = canvasTexture(LED_COLS * PX, LED_ROWS * PX, (c, w, h) => {
    c.fillStyle = "#0b100b";
    c.fillRect(0, 0, w, h);
    for (let col = 0; col < LED_COLS; col++)
      for (let row = 0; row < LED_ROWS; row++) {
        c.fillStyle = "#18200f";
        c.beginPath();
        c.arc(col * PX + PX / 2, row * PX + PX / 2, PX * 0.3, 0, Math.PI * 2);
        c.fill();
      }
    c.fillStyle = "#050806";
    for (let col = 0; col <= LED_COLS; col += 8) c.fillRect(col * PX - 1, 0, 2, h);
    for (let row = 0; row <= LED_ROWS; row += 11) c.fillRect(0, row * PX - 1, w, 2);
  });
  // A square-wave grating, 12 columns on and 12 off; it scrolls in whole-LED steps like a real panel display.
  const grating = ledGrid((col) => (col % 24 < 12 ? 0.9 : 0.06), "#000000");
  grating.wrapS = THREE.RepeatWrapping;
  grating.colorSpace = THREE.NoColorSpace;
  const arenaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: arenaPanel, emissive: 0x7fcf6c, emissiveMap: grating, emissiveIntensity: 0.12,
    roughness: 0.55, metalness: 0.1, side: THREE.BackSide,
  });
  const arena = new THREE.Mesh(
    new THREE.CylinderGeometry(arenaR, arenaR, arenaHigh - arenaLow, 96, 1, true, arenaStart, arenaLength),
    arenaMat,
  );
  arena.position.y = (arenaHigh + arenaLow) / 2;
  arena.receiveShadow = true;
  scene.add(arena);
  for (const y of [arenaLow - 0.03, arenaHigh + 0.03])
    add(new THREE.TorusGeometry(arenaR + 0.03, 0.035, 8, 96, arenaLength).rotateX(-Math.PI / 2).rotateY(arenaStart - Math.PI / 2), gunmetal, { y });
  for (let k = 0; k <= 4; k++) {
    const a = arenaStart + (arenaLength * k) / 4, sx = Math.sin(a) * (arenaR + 0.05), sz = Math.cos(a) * (arenaR + 0.05);
    add(unitBox, gunmetal, { x: sx, y: (arenaHigh + arenaLow) / 2, z: sz, ry: a, sx: 0.07, sy: arenaHigh - arenaLow + 0.1, sz: 0.07 });
    add(unitBox, gunmetal, { x: sx * 1.02, y: (arenaLow + BENCH_Y) / 2, z: sz * 1.02, ry: a, sx: 0.06, sy: arenaLow - BENCH_Y, sz: 0.06 });
  }
  const arenaLight = new THREE.PointLight(0x9fe08a, 0, 7, 1.6);
  arenaLight.position.set(0, 0.6, -2.3);
  scene.add(arenaLight);

  // ---- Cameras and IR illumination ---------------------------------------------------------------------------------
  const irDots: THREE.Matrix4[] = [];
  /** A machine-vision camera on a post, aimed with +z at `target`; `ring` puts IR LEDs round the lens. */
  function visionCamera(at: THREE.Vector3, target: THREE.Vector3, postFrom: number, ring: boolean) {
    const frame = aim(at, target);
    add(rbox(0.3, 0.27, 0.4, 0.03), anodized, frame);
    add(rbox(0.31, 0.08, 0.28, 0.02), olive, local(frame, { y: 0.16, z: -0.02 }));
    for (let k = 0; k < 5; k++) add(unitBox, gunmetal, local(frame, { x: -0.1 + k * 0.05, z: -0.23, sx: 0.02, sy: 0.22, sz: 0.06, shadow: false }));
    add(cyl(0.1, 0.1, 0.18, 24).rotateX(Math.PI / 2), anodized, local(frame, { z: 0.28 }));
    add(cyl(0.115, 0.115, 0.07, 32).rotateX(Math.PI / 2), gunmetal, local(frame, { z: 0.24 }));
    add(cyl(0.12, 0.1, 0.06, 32).rotateX(Math.PI / 2), brass, local(frame, { z: 0.39 }));
    add(new THREE.CircleGeometry(0.085, 24), lensMat, local(frame, { z: 0.422, shadow: false }));
    if (ring) {
      add(new THREE.TorusGeometry(0.19, 0.025, 8, 36), anodized, local(frame, { z: 0.37 }));
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        irDots.push(local(frame, { x: Math.cos(a) * 0.19, y: Math.sin(a) * 0.19, z: 0.4 }).matrix);
      }
    }
    // Post, right-angle clamp and base.
    const clampY = at.y - 0.22;
    add(rbox(0.12, 0.12, 0.12, 0.02), anodized, { x: at.x, y: clampY, z: at.z });
    add(cyl(0.035, 0.035, 0.12, 12), steel, { x: at.x, y: (clampY + at.y - 0.13) / 2 + 0.02, z: at.z });
    add(cyl(0.045, 0.045, clampY - postFrom, 18), steel, { x: at.x, y: (clampY + postFrom) / 2, z: at.z });
    add(cyl(0.16, 0.18, 0.06, 28), anodized, { x: at.x, y: postFrom + 0.03, z: at.z });
    rivet(at.x + 0.06, clampY, at.z, nx, 0.012);
    cable([pointIn(frame, { z: -0.2 }), v(at.x - 0.08, clampY - 0.4, at.z - 0.05), v(at.x - 0.1, BENCH_Y + 0.5, at.z - 0.12), v(at.x - 0.2, BENCH_Y + 0.04, at.z - 0.5)], 0.022);
    return frame;
  }
  const flyCam = visionCamera(v(-2.55, 1.05, 0.75), v(0, 0.85, 0.05), BENCH_Y, true);
  const trackCam = visionCamera(v(2.3, -1.35, -1.05), v(0.9, -1.05, -0.45), BENCH_Y, false);
  void flyCam;
  void trackCam;
  // IR illuminator panel aimed at the ball's front.
  const irPanel = aim(v(1.95, -1.9, 1.85), v(0, -1.1, 0));
  add(rbox(0.56, 0.56, 0.1, 0.03), anodized, irPanel);
  add(rbox(0.6, 0.06, 0.18, 0.02), gunmetal, local(irPanel, { y: -0.3, z: -0.03 }));
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) irDots.push(local(irPanel, { x: -0.18 + i * 0.12, y: -0.18 + j * 0.12, z: 0.055 }).matrix);
  add(cyl(0.04, 0.04, -1.9 - 0.3 - BENCH_Y, 14), steel, { x: 1.95, y: (-2.2 + BENCH_Y) / 2, z: 1.85 });
  add(cyl(0.15, 0.17, 0.05, 24), anodized, { x: 1.95, y: BENCH_Y + 0.025, z: 1.85 });
  const irGeo = new THREE.SphereGeometry(0.03, 10, 6);
  const haloGeo = new THREE.PlaneGeometry(0.2, 0.2);
  for (const m of irDots) {
    add(irGeo, irMat, local(m, { shadow: false }));
    add(haloGeo, irHalo, local(m, { z: 0.02, shadow: false }));
  }

  // ---- Tether: micromanipulator on a post, an arm over the fly and the wire down to its thorax ----------------------
  const tether = new THREE.Group();
  scene.add(tether);
  const tetherBatch = createBatch();
  const mx = -1.7, mz = -3.45;
  tetherBatch.add(cyl(0.06, 0.06, 2.0 - BENCH_Y, 18), steel, { x: mx, y: (2.0 + BENCH_Y) / 2, z: mz });
  tetherBatch.add(cyl(0.2, 0.22, 0.06, 28), anodized, { x: mx, y: BENCH_Y + 0.03, z: mz });
  for (let k = 0; k < 3; k++) {
    tetherBatch.add(rbox(0.34, 0.12, 0.34, 0.02), k === 1 ? olive : anodized, { x: mx, y: 1.75 + k * 0.13, z: mz + 0.08 });
    tetherBatch.add(cyl(0.05, 0.05, 0.08, 18).rotateZ(Math.PI / 2), brass, { x: mx + 0.22, y: 1.75 + k * 0.13, z: mz + 0.08 + (k - 1) * 0.08 });
  }
  const armFrom = v(mx + 0.05, 2.08, mz + 0.25), armTo = v(0, 2.08, -0.06);
  const armMid = armFrom.clone().add(armTo).multiplyScalar(0.5);
  tetherBatch.add(rbox(0.07, 0.07, armFrom.distanceTo(armTo), 0.015), anodized, {
    x: armMid.x, y: armMid.y, z: armMid.z, ry: Math.atan2(armTo.x - armFrom.x, armTo.z - armFrom.z),
  });
  tetherBatch.add(rbox(0.1, 0.12, 0.1, 0.015), brass, { x: armTo.x, y: armTo.y, z: armTo.z });
  const holderTip = v(0, 1.66, -0.06);
  tetherBatch.add(cyl(0.012, 0.016, armTo.y - holderTip.y, 10), steel, { x: 0, y: (armTo.y + holderTip.y) / 2, z: armTo.z });
  tetherBatch.build(tether);
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1, 6), std(0xe2e4da, 0.2, 0.95));
  tether.add(wire);
  const glue = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), std(0xd9c486, 0.2, 0.1, { transparent: true, opacity: 0.85 }));
  tether.add(glue);

  // ---- Instrument rack: scope with live gait traces, amplifier meters, supply readouts, patch panel ------------------
  const rackCanvas = document.createElement("canvas");
  rackCanvas.width = 512;
  rackCanvas.height = 256;
  const rackCtx = rackCanvas.getContext("2d")!;
  const rackTex = new THREE.CanvasTexture(rackCanvas);
  rackTex.colorSpace = THREE.SRGBColorSpace;
  const rackScreen = new THREE.MeshBasicMaterial({ map: rackTex, toneMapped: false });
  /** A plane showing the sub-rectangle (u0, v0)-(u1, v1) of the rack canvas. */
  const screenPlane = (w: number, h: number, u0: number, v0: number, u1: number, v1: number) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv!;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    return g;
  };
  const rack = new THREE.Matrix4().compose(v(-3.75, BENCH_Y, -3.0), new THREE.Quaternion().setFromAxisAngle(up, 0.62), new THREE.Vector3(1, 1, 1));
  const rackH = 5.6, rackW = 1.5;
  for (const sx of [-1, 1]) add(rbox(0.1, rackH, 0.8, 0.02), anodized, local(rack, { x: (sx * rackW) / 2, y: rackH / 2 }));
  add(rbox(rackW + 0.1, 0.1, 0.8, 0.02), anodized, local(rack, { y: rackH }));
  add(rbox(rackW, rackH, 0.05, 0.01), std(0x0d110f, 0.8), local(rack, { y: rackH / 2, z: -0.38 }));
  const unit = (y: number, h: number, material: THREE.Material) => add(rbox(rackW - 0.06, h - 0.03, 0.06, 0.012), material, local(rack, { y, z: 0.37 }));
  unit(4.95, 0.9, anodized); // scope
  unit(4.15, 0.6, olive); // amplifier
  unit(3.55, 0.5, anodized); // supply
  unit(3.0, 0.5, oliveDark); // patch panel
  unit(1.2, 2.2, oliveDark); // storage door
  add(screenPlane(0.84, 0.6, 0, 0.25, 0.625, 1), rackScreen, local(rack, { x: -0.22, y: 4.95, z: 0.405, shadow: false }));
  add(screenPlane(0.5, 0.46, 0.625, 0.25, 1, 1), rackScreen, local(rack, { x: -0.2, y: 4.15, z: 0.405, shadow: false }));
  add(screenPlane(0.72, 0.2, 0, 0, 0.625, 0.25), rackScreen, local(rack, { x: -0.18, y: 3.55, z: 0.405, shadow: false }));
  for (let k = 0; k < 6; k++)
    add(cyl(0.045, 0.05, 0.05, 18).rotateX(Math.PI / 2), k % 3 === 0 ? brass : gunmetal, local(rack, { x: 0.36 + (k % 2) * 0.18, y: 5.2 - Math.floor(k / 2) * 0.2, z: 0.42, shadow: false }));
  for (let k = 0; k < 3; k++)
    add(cyl(0.05, 0.05, 0.05, 18).rotateX(Math.PI / 2), brass, local(rack, { x: 0.25 + k * 0.17, y: 4.15, z: 0.42, shadow: false }));
  for (let k = 0; k < 12; k++)
    add(cyl(0.025, 0.025, 0.04, 10).rotateX(Math.PI / 2), brass, local(rack, { x: -0.6 + k * 0.11, y: 3.0, z: 0.42, shadow: false }));
  for (let k = 0; k < 4; k++) {
    const a = pointIn(rack, { x: -0.6 + k * 0.22, y: 3.0, z: 0.44 });
    const b = pointIn(rack, { x: -0.49 + ((k * 5) % 12) * 0.11, y: 3.0, z: 0.44 });
    const sag = pointIn(rack, { x: (-0.6 + k * 0.22 + -0.49 + ((k * 5) % 12) * 0.11) / 2, y: 2.72 - k * 0.05, z: 0.5 });
    cable([a, sag, b], 0.014, k % 2 ? redPaint : brass);
  }
  for (const [x, y] of [[-0.66, 5.32], [0.66, 5.32], [-0.66, 2.8], [0.66, 2.8], [-0.66, 0.2], [0.66, 0.2]] as const) {
    const p = pointIn(rack, { x, y, z: 0.41 });
    rivet(p.x, p.y, p.z, v(Math.sin(0.62), 0, Math.cos(0.62)), 0.02);
  }
  // Rig cables gathered to the rack along the bench.
  cable([v(-2.5, BENCH_Y + 0.04, 1.1), v(-3.0, BENCH_Y + 0.04, 0.2), v(-3.3, BENCH_Y + 0.05, -1.6), v(-3.5, BENCH_Y + 0.3, -2.6), v(-3.6, BENCH_Y + 1.2, -2.9)], 0.03);
  cable([v(2.1, BENCH_Y + 0.04, -1.6), v(0.5, BENCH_Y + 0.04, -2.6), v(-2.0, BENCH_Y + 0.04, -2.9), v(-3.2, BENCH_Y + 0.4, -2.95), v(-3.45, BENCH_Y + 1.25, -3.0)], 0.03);

  // Drosophila vials on the bench: food at the bottom, a cotton plug at the top.
  for (let k = 0; k < 6; k++) {
    const x = 2.74 + (k % 3) * 0.26, z = 0.17 + Math.floor(k / 3) * 0.26;
    add(cyl(0.1, 0.1, 0.56, 20), glassMat, { x, y: BENCH_Y + 0.33, z, shadow: false });
    add(cyl(0.092, 0.092, 0.14, 18), foodMat, { x, y: BENCH_Y + 0.12, z, shadow: false });
    add(cyl(0.094, 0.094, 0.1, 18), plugMat, { x, y: BENCH_Y + 0.6, z });
  }
  add(rbox(0.9, 0.12, 0.6, 0.03), olive, { x: 3.0, y: BENCH_Y + 0.06, z: 0.3 });

  // ---- The console ---------------------------------------------------------------------------------------------------
  const consoleGroup = new THREE.Group();
  scene.add(consoleGroup);
  const consoleBatch = createBatch();
  const cadd = consoleBatch.add;

  // Deck: a crescent plate that wraps the ball, with real bevels; its top carries the painted panel artwork.
  const DECK = { x0: -1.5, x1: 1.5, z0: 0.4, z1: 1.9 }, DW = 1536, DH = 768;
  const deckX = (x: number) => ((x - DECK.x0) / (DECK.x1 - DECK.x0)) * DW;
  const deckZ = (z: number) => ((z - DECK.z0) / (DECK.z1 - DECK.z0)) * DH;
  const deckTex = canvasTexture(DW, DH, (c) => {
    c.fillStyle = "#4f5a3a";
    c.fillRect(0, 0, DW, DH);
    paintNoise(c, DW, DH, 3, 1.6);
    const seam = (x0: number, z0: number, x1: number, z1: number) => {
      c.lineWidth = 4;
      c.strokeStyle = "rgba(10,14,8,.75)";
      roundRect(c, deckX(x0), deckZ(z0), deckX(x1) - deckX(x0), deckZ(z1) - deckZ(z0), 14);
      c.stroke();
      c.lineWidth = 2;
      c.strokeStyle = "rgba(225,220,170,.12)";
      roundRect(c, deckX(x0) + 3, deckZ(z0) + 3, deckX(x1) - deckX(x0), deckZ(z1) - deckZ(z0), 14);
      c.stroke();
      for (const [sx, sz] of [[x0 + 0.05, z0 + 0.05], [x1 - 0.05, z0 + 0.05], [x0 + 0.05, z1 - 0.05], [x1 - 0.05, z1 - 0.05]]) {
        c.fillStyle = "#2a2f22";
        c.beginPath();
        c.arc(deckX(sx!), deckZ(sz!), 9, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = "rgba(220,210,160,.35)";
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(deckX(sx!) - 6, deckZ(sz!));
        c.lineTo(deckX(sx!) + 6, deckZ(sz!));
        c.stroke();
      }
    };
    seam(-1.4, 0.5, -0.34, 1.5);
    seam(0.34, 0.5, 1.4, 1.5);
    seam(-0.3, 1.32, 0.3, 1.5);
    // Recessed wells under every key.
    const well = (x: number, z: number, w: number, d: number) => {
      c.fillStyle = "#1a1f15";
      roundRect(c, deckX(x - w / 2), deckZ(z - d / 2), (w / 3) * DW, (d / 1.5) * DH, 12);
      c.fill();
      c.strokeStyle = "rgba(230,220,170,.18)";
      c.lineWidth = 3;
      c.stroke();
    };
    well(0.65, 1.3, 0.4, 0.36);
    well(1.1, 1.05, 0.29, 0.26);
    well(0.95, 0.6, 0.29, 0.26);
    well(-0.62, 1.2, 0.54, 0.39);
    // Hazard frame round the trigger.
    c.save();
    roundRect(c, deckX(0.42), deckZ(1.1), deckX(0.88) - deckX(0.42), deckZ(1.5) - deckZ(1.1), 10);
    roundRect(c, deckX(0.46), deckZ(1.13), deckX(0.84) - deckX(0.46), deckZ(1.47) - deckZ(1.13), 8);
    c.clip("evenodd");
    c.fillStyle = "#d6a83a";
    c.fillRect(deckX(0.4), deckZ(1.08), 160 * 3, 160 * 3);
    c.fillStyle = "#141810";
    for (let k = -20; k < 30; k++) {
      c.beginPath();
      c.moveTo(deckX(0.4) + k * 22, deckZ(1.08));
      c.lineTo(deckX(0.4) + k * 22 + 11, deckZ(1.08));
      c.lineTo(deckX(0.4) + k * 22 + 11 - 300, deckZ(1.08) + 300);
      c.lineTo(deckX(0.4) + k * 22 - 300, deckZ(1.08) + 300);
      c.fill();
    }
    c.restore();
    // Stencilled legends, read from the viewer's side.
    c.textAlign = "center";
    c.textBaseline = "middle";
    const legend = (text: string, x: number, z: number, size = 34, color = "#dcd3a2") => {
      c.font = `700 ${size}px 'Cot UI', Arial, sans-serif`;
      c.fillStyle = color;
      c.fillText(text, deckX(x), deckZ(z));
    };
    legend("FIRE", 0.65, 1.04, 36, "#e6c368");
    legend("MSL", 1.1, 1.24);
    legend("REPAIR", 0.95, 0.79);
    legend("AIM", -0.62, 1.44);
    legend("LOOK", -1.0, 0.88);
    legend("THR", -1.24, 1.44, 28);
    legend("FLY-01", -0.9, 0.56, 30, "rgba(220,211,162,.55)");
    // Look-stick travel arc and throttle scale.
    c.strokeStyle = "rgba(220,211,162,.55)";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(deckX(-1.0), deckZ(0.68), 70, Math.PI * 0.15, Math.PI * 0.85, true);
    c.stroke();
    for (let k = 0; k <= 8; k++) {
      const z = 1.06 + k * 0.035;
      c.fillRect(deckX(-1.34), deckZ(z) - 1.5, k % 4 === 0 ? 26 : 14, 3);
    }
    // Wear along the edges.
    const edge = c.createLinearGradient(0, 0, 0, DH);
    edge.addColorStop(0, "rgba(0,0,0,.3)");
    edge.addColorStop(0.08, "rgba(0,0,0,0)");
    edge.addColorStop(0.92, "rgba(0,0,0,0)");
    edge.addColorStop(1, "rgba(220,210,170,.1)");
    c.fillStyle = edge;
    c.fillRect(0, 0, DW, DH);
  }, { anisotropy: 8 });
  deckTex.flipY = false;
  deckTex.repeat.set(1 / (DECK.x1 - DECK.x0), 1 / (DECK.z1 - DECK.z0));
  deckTex.offset.set(-DECK.x0 / (DECK.x1 - DECK.x0), -DECK.z0 / (DECK.z1 - DECK.z0));
  const deckMat = std(0xffffff, 0.58, 0.22, { map: deckTex });
  const cut = 0.98, deckBack = 0.45, deckFront = 1.88, deckHalf = 1.43, bevel = 0.022;
  const deckShape = new THREE.Shape();
  const cutX = Math.sqrt(cut * cut - deckBack * deckBack);
  deckShape.moveTo(-deckHalf, deckBack);
  deckShape.lineTo(-cutX, deckBack);
  deckShape.absarc(0, 0, cut, Math.atan2(deckBack, -cutX), Math.atan2(deckBack, cutX), true);
  deckShape.lineTo(deckHalf, deckBack);
  deckShape.lineTo(deckHalf, deckFront - 0.08);
  deckShape.quadraticCurveTo(deckHalf, deckFront, deckHalf - 0.08, deckFront);
  deckShape.lineTo(-deckHalf + 0.08, deckFront);
  deckShape.quadraticCurveTo(-deckHalf, deckFront, -deckHalf, deckFront - 0.08);
  deckShape.closePath();
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: DECK_Y - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 28,
  });
  deckGeo.rotateX(Math.PI / 2).translate(0, DECK_Y - bevel, 0);
  const deck = new THREE.Mesh(deckGeo, [deckMat, olive]);
  deck.castShadow = true;
  deck.receiveShadow = true;
  consoleGroup.add(deck);

  // Front apron, instrument binnacle and armoured cheeks.
  cadd(rbox(2.9, 0.46, 0.42, 0.035), olive, { y: -0.2, z: 1.69 });
  const binShape = new THREE.Shape();
  binShape.moveTo(1.5, DECK_Y - 0.02);
  binShape.lineTo(1.565, 0.4);
  binShape.lineTo(1.9, 0.4);
  binShape.lineTo(1.9, DECK_Y - 0.02);
  binShape.closePath();
  const binGeo = new THREE.ExtrudeGeometry(binShape, { depth: 2.56, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  binGeo.rotateY(-Math.PI / 2).translate(1.28, 0, 0);
  cadd(binGeo, oliveDark);
  for (const s of [-1, 1]) {
    cadd(rbox(0.11, 0.64, 1.52, 0.03), oliveDark, { x: s * 1.5, y: 0.04, z: 1.16, rz: s * -0.08 });
    cadd(rbox(0.17, 0.05, 1.5, 0.02), rubber, { x: s * 1.505, y: 0.38, z: 1.16 });
    for (let k = 0; k < 8; k++) {
      const z = 0.5 + k * 0.19;
      rivet(s * 1.565, 0.24, z, s > 0 ? nx : nxn);
      rivet(s * 1.535, -0.18, z, s > 0 ? nx : nxn);
    }
    // Grab handle on each cheek.
    cadd(new THREE.TorusGeometry(0.12, 0.018, 8, 20, Math.PI).rotateZ((-s * Math.PI) / 2), steel, { x: s * 1.56, y: 0.04, z: 1.16 });
  }
  for (let k = 0; k < 9; k++) rivet(-1.2 + k * 0.3, 0.41, 1.89, ny, 0.015);
  for (let k = 0; k < 10; k++) {
    rivet(-1.35 + k * 0.3, 0.0, 1.905, nz, 0.014);
    rivet(-1.35 + k * 0.3, -0.4, 1.905, nz, 0.014);
  }
  // Mount: two posts from the breadboard, a crossbar and diagonal braces.
  for (const s of [-1, 1]) {
    cadd(rbox(0.12, -0.42 - BENCH_Y, 0.12, 0.02), gunmetal, { x: s * 1.18, y: (-0.42 + BENCH_Y) / 2, z: 1.78 });
    cadd(rbox(0.36, 0.06, 0.36, 0.02), gunmetal, { x: s * 1.18, y: BENCH_Y + 0.03, z: 1.78 });
    for (const dx of [-0.12, 0.12]) for (const dz of [-0.12, 0.12]) cadd(hex, steel, { x: s * 1.18 + dx, y: BENCH_Y + 0.08, z: 1.78 + dz, sx: 0.03, sy: 0.04, sz: 0.03, shadow: false });
  }
  for (const y of [-2.6, -1.0]) cadd(rbox(2.3, 0.1, 0.1, 0.02), gunmetal, { y, z: 1.8 });
  // Console loom down to the bench.
  const loom = (x: number, r: number) =>
    cadd(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(x, -0.4, 1.75), v(x * 1.1, -1.4, 2.05), v(x * 1.2, -2.8, 2.15), v(x * 1.3, BENCH_Y + 0.04, 2.5), v(x * 1.6, BENCH_Y + 0.04, 3.1)]), 48, r, 6), rubber, { shadow: false });
  loom(0.42, 0.035);
  loom(0.52, 0.025);
  loom(-0.5, 0.03);

  // Keys. Labels live in the deck artwork; each cap keeps its own material so it can light alone.
  const buttons: Button[] = [];
  const keyStyle: Partial<Record<FlyKey, { color: number; w: number; d: number }>> = {
    fire: { color: 0xc4402c, w: 0.32, d: 0.28 },
    missile: { color: 0xc8922f, w: 0.23, d: 0.2 },
    repair: { color: 0x5b9a72, w: 0.23, d: 0.2 },
    aim: { color: 0x4f7690, w: 0.48, d: 0.33 },
  };
  for (const key of ["fire", "missile", "repair", "aim"] as const) {
    const p = CONTROL_POSITIONS[key], s = keyStyle[key]!;
    const mesh = new THREE.Mesh(rbox(s.w, 0.07, s.d, 0.024, 3), std(s.color, 0.42, 0.2));
    mesh.position.set(p[0], p[1] - 0.02, p[2]);
    mesh.castShadow = true;
    consoleGroup.add(mesh);
    buttons.push({ key, mesh, rest: p[1] - 0.02 });
    cadd(rbox(s.w + 0.06, 0.03, s.d + 0.06, 0.012), anodized, { x: p[0], y: DECK_Y + 0.012, z: p[2] });
  }
  // Look: a lit collar round the stick, which pivots on a rubber boot.
  const lookP = CONTROL_POSITIONS.look;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.05, 28), std(0x4f7690, 0.42, 0.2));
  collar.position.set(lookP[0], lookP[1] - 0.02, lookP[2]);
  consoleGroup.add(collar);
  buttons.push({ key: "look", mesh: collar, rest: lookP[1] - 0.02 });
  cadd(new THREE.LatheGeometry([new THREE.Vector2(0.13, 0), new THREE.Vector2(0.12, 0.02), new THREE.Vector2(0.09, 0.035), new THREE.Vector2(0.1, 0.05), new THREE.Vector2(0.07, 0.065)], 24), rubber, { x: lookP[0], y: DECK_Y, z: lookP[2] });
  const stick = new THREE.Group();
  stick.position.set(lookP[0], lookP[1] - 0.01, lookP[2]);
  consoleGroup.add(stick);
  const stickBatch = createBatch();
  stickBatch.add(cyl(0.018, 0.024, 0.13, 12), steel, { y: 0.065 });
  stickBatch.add(new THREE.CapsuleGeometry(0.042, 0.05, 6, 14), rubber, { y: 0.15, rx: 0.15 });
  stickBatch.add(cyl(0.016, 0.016, 0.02, 12), redPaint, { y: 0.2, z: 0.012 });
  stickBatch.build(stick);

  // Throttle quadrant whose lever follows the walking ball.
  const quadrant = v(-1.24, DECK_Y, 1.2);
  cadd(rbox(0.15, 0.08, 0.36, 0.02), anodized, { x: quadrant.x, y: DECK_Y + 0.03, z: quadrant.z });
  cadd(new THREE.TorusGeometry(0.15, 0.012, 6, 20, Math.PI).rotateY(Math.PI / 2), brass, { x: quadrant.x - 0.08, y: DECK_Y + 0.06, z: quadrant.z });
  const lever = new THREE.Group();
  lever.position.set(quadrant.x, DECK_Y + 0.07, quadrant.z);
  consoleGroup.add(lever);
  const leverBatch = createBatch();
  leverBatch.add(cyl(0.014, 0.018, 0.2, 10), steel, { y: 0.1 });
  leverBatch.add(cyl(0.032, 0.032, 0.11, 14).rotateZ(Math.PI / 2), brass, { y: 0.21 });
  leverBatch.build(lever);

  // Steering yoke: grip-wrapped rim, three spokes and a brass horn boss; the middle legs grip its rim.
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, 0.39, 1.13);
  steeringWheel.rotation.x = -0.6;
  consoleGroup.add(steeringWheel);
  const wheelRotor = new THREE.Group();
  steeringWheel.add(wheelRotor);
  const rotorBatch = createBatch();
  rotorBatch.add(new THREE.TorusGeometry(0.34, 0.036, 12, 64), rubber);
  const grip = new THREE.TorusGeometry(0.039, 0.008, 6, 14).rotateX(Math.PI / 2);
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    rotorBatch.add(grip, rubber, { x: Math.cos(a) * 0.34, y: Math.sin(a) * 0.34, rz: a });
  }
  for (let k = 0; k < 3; k++) {
    const a = Math.PI / 2 + (k * Math.PI * 2) / 3 + Math.PI / 3;
    rotorBatch.add(rbox(0.3, 0.05, 0.022, 0.01), steel, { x: Math.cos(a) * 0.17, y: Math.sin(a) * 0.17, rz: a });
  }
  rotorBatch.add(cyl(0.085, 0.09, 0.06, 28).rotateX(Math.PI / 2), gunmetal, { z: 0.01 });
  rotorBatch.add(cyl(0.06, 0.07, 0.04, 28).rotateX(Math.PI / 2), brass, { z: 0.045 });
  rotorBatch.add(rbox(0.045, 0.07, 0.075, 0.012), brass, { y: 0.34 });
  rotorBatch.build(wheelRotor);
  const column = v(0, 0.1, 1.36);
  const colLen = column.distanceTo(steeringWheel.position);
  const colDir = steeringWheel.position.clone().sub(column).normalize();
  const colMid = column.clone().add(steeringWheel.position).multiplyScalar(0.5);
  const colQ = new THREE.Quaternion().setFromUnitVectors(up, colDir);
  cadd(cyl(0.045, 0.06, colLen, 18), steel, new THREE.Matrix4().compose(colMid, colQ, new THREE.Vector3(1, 1, 1)));
  cadd(cyl(0.09, 0.11, 0.1, 22), rubber, { x: column.x, y: DECK_Y + 0.05, z: column.z });

  // Main CRT in a rubber bezel; two backlit analog gauges; annunciator lamps and toggles on the apron.
  const displayCanvas = document.createElement("canvas");
  displayCanvas.width = 768;
  displayCanvas.height = 256;
  const displayCtx = displayCanvas.getContext("2d")!;
  const displayTexture = new THREE.CanvasTexture(displayCanvas);
  displayTexture.colorSpace = THREE.SRGBColorSpace;
  displayTexture.anisotropy = 4;
  cadd(rbox(1.62, 0.04, 0.36, 0.015), rubber, { y: 0.41, z: 1.725 });
  const display = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.29), new THREE.MeshBasicMaterial({ map: displayTexture, toneMapped: false }));
  display.rotation.x = -Math.PI / 2;
  display.position.set(0, 0.4325, 1.725);
  consoleGroup.add(display);

  const dialFaces = canvasTexture(512, 256, (c) => {
    for (const [k, label] of [[0, "THR"], [1, "TURN"]] as const) {
      const cx = 128 + k * 256, cy = 128;
      c.fillStyle = "#0b100c";
      c.fillRect(k * 256, 0, 256, 256);
      c.strokeStyle = "#e3dcb4";
      c.fillStyle = "#e3dcb4";
      for (let i = 0; i <= 20; i++) {
        const a = -Math.PI / 2 + (-0.75 + (i / 20) * 1.5) * Math.PI, major = i % 5 === 0;
        c.lineWidth = major ? 6 : 3;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * (major ? 84 : 94), cy + Math.sin(a) * (major ? 84 : 94));
        c.lineTo(cx + Math.cos(a) * 108, cy + Math.sin(a) * 108);
        c.stroke();
      }
      c.strokeStyle = "#c4402c";
      c.lineWidth = 7;
      c.beginPath();
      c.arc(cx, cy, 101, -Math.PI / 2 + 0.5 * Math.PI, -Math.PI / 2 + 0.75 * Math.PI);
      c.stroke();
      c.font = "700 34px 'Cot UI', Arial, sans-serif";
      c.textAlign = "center";
      c.fillText(label, cx, cy + 62);
      c.font = "600 22px 'Cot UI', Arial, sans-serif";
      c.fillText("0", cx, cy - 58);
    }
  });
  const dialMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: dialFaces, emissive: 0xc9e0a8, emissiveMap: dialFaces, emissiveIntensity: 0.15, roughness: 0.3 });
  const needles: THREE.Group[] = [];
  for (const [k, s] of [[0, -1], [1, 1]] as const) {
    const at = v(s * 1.05, 0.405, 1.725);
    const face = new THREE.CircleGeometry(0.145, 40).rotateX(-Math.PI / 2);
    const uv = face.attributes.uv!;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + k * 0.5);
    cadd(face, dialMat, { x: at.x, y: at.y + 0.012, z: at.z, shadow: false });
    cadd(cyl(0.175, 0.18, 0.05, 40), rubber, { x: at.x, y: at.y - 0.012, z: at.z });
    cadd(new THREE.TorusGeometry(0.16, 0.018, 10, 48).rotateX(Math.PI / 2), brass, { x: at.x, y: at.y + 0.016, z: at.z });
    const needle = new THREE.Group();
    needle.position.set(at.x, at.y + 0.022, at.z);
    consoleGroup.add(needle);
    const needleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 0.12).translate(0, 0, -0.05), new THREE.MeshBasicMaterial({ color: 0xff6a3a, toneMapped: false }));
    needle.add(needleMesh);
    cadd(cyl(0.018, 0.018, 0.016, 14), brass, { x: at.x, y: at.y + 0.024, z: at.z, shadow: false });
    needles.push(needle);
  }

  const LAMPS = ["ARM", "HOLD", "FIRE", "LOAD", "SUGAR", "ARMOR", "GAIT L", "GAIT R", "LOCK"] as const;
  const lampX = (i: number) => -1.2 + i * 0.3;
  const lampGeo = new THREE.SphereGeometry(0.036, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
  const lamps = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), LAMPS.length);
  const lampHalos = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.26, 0.26), haloMat(0xffffff, 0.75), LAMPS.length);
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < LAMPS.length; i++) {
    lamps.setMatrixAt(i, mtx.makeTranslation(lampX(i), -0.08, 1.905));
    lampHalos.setMatrixAt(i, mtx.makeTranslation(lampX(i), -0.08, 1.93));
    cadd(new THREE.TorusGeometry(0.045, 0.012, 8, 20), brass, { x: lampX(i), y: -0.08, z: 1.905, shadow: false });
  }
  consoleGroup.add(lamps, lampHalos);
  const labelStrip = canvasTexture(1024, 48, (c, w, h) => {
    c.fillStyle = "#1a1f16";
    c.fillRect(0, 0, w, h);
    c.font = "700 24px 'Cot UI', Arial, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#dcd3a2";
    LAMPS.forEach((label, i) => c.fillText(label, ((lampX(i) + 1.38) / 2.76) * w, h / 2 + 1));
  });
  cadd(new THREE.PlaneGeometry(2.76, 0.07), std(0xffffff, 0.7, 0, { map: labelStrip }), { y: -0.175, z: 1.91, shadow: false });
  const TOGGLES = 4;
  const toggleX = (i: number) => -0.75 + i * 0.5;
  const bats = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.018, 0.12, 10).translate(0, 0.06, 0), steel, TOGGLES);
  for (let i = 0; i < TOGGLES; i++) {
    cadd(hex, steel, { x: toggleX(i), y: -0.32, z: 1.91, rx: Math.PI / 2, sx: 0.035, sy: 0.03, sz: 0.035, shadow: false });
    cadd(rbox(0.12, 0.16, 0.02, 0.008), anodized, { x: toggleX(i), y: -0.32, z: 1.9, shadow: false });
  }
  consoleGroup.add(bats);
  const toggleState = new Float32Array(TOGGLES).fill(NaN);
  const batQ = new THREE.Quaternion(), batE = new THREE.Euler(), batP = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const nextToggles = new Float32Array(TOGGLES);
  /** Each toggle is 1 (up) or -1 (down); only flipped bats rewrite their matrix. */
  function setToggles(a: number, b: number, c: number, d: number) {
    nextToggles[0] = a;
    nextToggles[1] = b;
    nextToggles[2] = c;
    nextToggles[3] = d;
    let changed = false;
    for (let i = 0; i < TOGGLES; i++) {
      if (toggleState[i] === nextToggles[i]) continue;
      toggleState[i] = nextToggles[i]!;
      batE.set(Math.PI / 2 - nextToggles[i]! * 0.55, 0, 0);
      batQ.setFromEuler(batE);
      bats.setMatrixAt(i, mtx.compose(batP.set(toggleX(i), -0.32, 1.92), batQ, one));
      changed = true;
    }
    if (changed) bats.instanceMatrix.needsUpdate = true;
  }

  // Trigger guard: a translucent red flip cover on a side hinge; it swings clear while the trial is live.
  const guardHinge = CONTROL_POSITIONS.fire[0] + 0.21;
  const guard = new THREE.Group();
  guard.position.set(guardHinge, DECK_Y + 0.1, 1.3);
  consoleGroup.add(guard);
  const guardBatch = createBatch();
  const guardMat = std(0xc0301c, 0.25, 0.05, { transparent: true, opacity: 0.6, depthWrite: false });
  guardBatch.add(rbox(0.4, 0.014, 0.36, 0.006), guardMat, { x: -0.2, shadow: false });
  for (const s of [-1, 1]) guardBatch.add(rbox(0.4, 0.08, 0.014, 0.005), guardMat, { x: -0.2, y: -0.04, z: s * 0.173, shadow: false });
  guardBatch.add(cyl(0.016, 0.016, 0.4, 12).rotateX(Math.PI / 2), steel, {});
  guardBatch.build(guard);
  for (const s of [-1, 1]) cadd(rbox(0.05, 0.1, 0.04, 0.01), steel, { x: guardHinge, y: DECK_Y + 0.06, z: 1.3 + s * 0.2 });

  // ---- Finish the static batches and the rivets ----------------------------------------------------------------------
  consoleBatch.build(consoleGroup);
  batch.build(scene);
  const rivetMesh = new THREE.InstancedMesh(dome, brass, rivets.length);
  rivets.forEach((m, i) => rivetMesh.setMatrixAt(i, m));
  scene.add(rivetMesh);
  unitBox.dispose();
  hex.dispose();
  irGeo.dispose();
  haloGeo.dispose();

  // ---- Live instruments --------------------------------------------------------------------------------------------
  const SCAN = document.createElement("canvas");
  SCAN.width = 4;
  SCAN.height = 4;
  const scanCtx = SCAN.getContext("2d")!;
  scanCtx.fillStyle = "rgba(0,0,0,.28)";
  scanCtx.fillRect(0, 2, 4, 2);
  const scanPattern = displayCtx.createPattern(SCAN, "repeat")!;
  const screenBg = displayCtx.createRadialGradient(384, 128, 40, 384, 128, 420);
  screenBg.addColorStop(0, "#0b2216");
  screenBg.addColorStop(1, "#020805");
  const screenGlare = displayCtx.createLinearGradient(0, 0, 768, 256);
  screenGlare.addColorStop(0.3, "rgba(255,255,255,0)");
  screenGlare.addColorStop(0.42, "rgba(255,255,255,.06)");
  screenGlare.addColorStop(0.5, "rgba(255,255,255,0)");
  const history = { left: new Float32Array(96), right: new Float32Array(96), throttle: new Float32Array(96), head: 0 };
  let lastDisplay = -1, reloadPeak = 0, sweep = 0;
  const glowStroke = (c: CanvasRenderingContext2D, color: string, width: number, draw: () => void) => {
    c.strokeStyle = color;
    c.globalAlpha = 0.25;
    c.lineWidth = width * 3;
    draw();
    c.globalAlpha = 1;
    c.lineWidth = width;
    draw();
  };
  function drawDisplay(now: number) {
    const c = displayCtx, live = signals.active && !signals.paused;
    const green = "#9fe39a", dim = "#2f5a3b", amber = "#f2c46a", red = "#ff6a4a";
    c.fillStyle = screenBg;
    c.fillRect(0, 0, 768, 256);
    c.strokeStyle = "#173825";
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 16; x < 768; x += 32) c.moveTo(x, 34), c.lineTo(x, 256);
    for (let y = 48; y < 256; y += 32) c.moveTo(0, y), c.lineTo(768, y);
    c.stroke();
    c.font = "700 21px 'Cot UI', Arial, sans-serif";
    c.textAlign = "left";
    c.fillStyle = green;
    c.fillText("FLY-01 / COMMANDER", 18, 26);
    c.textAlign = "right";
    const blink = Math.floor(now / 450) % 2 === 0;
    c.fillStyle = signals.paused ? amber : live ? green : dim;
    c.fillText(signals.paused ? (blink ? "HOLD" : "") : live ? "TRACK" : "STBY", 750, 26);
    c.fillStyle = dim;
    c.fillRect(0, 34, 768, 2);
    // Speed and armour dials.
    for (const [x, value, caption, warn] of [
      [96, Math.min(1, Math.abs(signals.speed ?? 0) / 60), `${Math.round(Math.abs(signals.speed ?? 0))} KM/H`, false],
      [262, signals.hp ?? 1, `ARMOR ${Math.round((signals.hp ?? 1) * 100)}`, (signals.hp ?? 1) < 0.3],
    ] as const) {
      const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, cy = 142;
      c.lineCap = "round";
      glowStroke(c, dim, 6, () => { c.beginPath(); c.arc(x, cy, 62, a0, a1); c.stroke(); });
      glowStroke(c, warn && blink ? red : green, 6, () => { c.beginPath(); c.arc(x, cy, 62, a0, a0 + (a1 - a0) * value); c.stroke(); });
      const a = a0 + (a1 - a0) * value;
      glowStroke(c, amber, 3, () => { c.beginPath(); c.moveTo(x, cy); c.lineTo(x + Math.cos(a) * 50, cy + Math.sin(a) * 50); c.stroke(); });
      c.lineCap = "butt";
      c.fillStyle = green;
      c.textAlign = "center";
      c.font = "700 17px 'Cot UI', Arial, sans-serif";
      c.fillText(caption, x, 236);
    }
    // Radar with sweep, rings and the target blip.
    const rx = 470, ry = 140, rr = 92;
    c.save();
    c.beginPath();
    c.arc(rx, ry, rr, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = "#04140b";
    c.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
    if (live) sweep = now * 0.0025;
    const fan = c.createConicGradient(sweep, rx, ry);
    fan.addColorStop(0, "rgba(159,227,154,.45)");
    fan.addColorStop(0.12, "rgba(159,227,154,0)");
    fan.addColorStop(1, "rgba(159,227,154,0)");
    c.fillStyle = fan;
    c.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
    c.restore();
    c.strokeStyle = dim;
    c.lineWidth = 2;
    for (const r of [30, 61, 92]) {
      c.beginPath();
      c.arc(rx, ry, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(rx - rr, ry);
    c.lineTo(rx + rr, ry);
    c.moveTo(rx, ry - rr);
    c.lineTo(rx, ry + rr);
    c.stroke();
    if (signals.range != null) {
      const r = Math.min(86, signals.range * 0.27), bx = rx + Math.sin(signals.bearing) * r, by = ry - Math.cos(signals.bearing) * r;
      c.fillStyle = "rgba(242,196,106,.3)";
      c.beginPath();
      c.arc(bx, by, 11 + (blink ? 3 : 0), 0, Math.PI * 2);
      c.fill();
      c.fillStyle = amber;
      c.fillRect(bx - 4, by - 4, 8, 8);
      c.font = "700 16px 'Cot UI', Arial, sans-serif";
      c.textAlign = "left";
      c.fillText(`${Math.round(signals.range)} M`, rx + 54, ry + 86);
    }
    c.fillStyle = amber;
    c.beginPath();
    c.moveTo(rx, ry - 7);
    c.lineTo(rx - 5, ry + 5);
    c.lineTo(rx + 5, ry + 5);
    c.fill();
    // Right column: throttle and steering bars, gait channels, reload.
    const bar = (y: number, label: string, value: number, bipolar: boolean, color: string) => {
      c.font = "700 15px 'Cot UI', Arial, sans-serif";
      c.textAlign = "left";
      c.fillStyle = green;
      c.fillText(label, 590, y + 12);
      c.fillStyle = "#0e2618";
      c.fillRect(652, y, 100, 14);
      c.fillStyle = color;
      const v = Math.max(-1, Math.min(1, value));
      if (bipolar) c.fillRect(702 + Math.min(0, v) * 50, y, Math.abs(v) * 50, 14);
      else c.fillRect(652, y, Math.max(0, v) * 100, 14);
      c.fillStyle = dim;
      if (bipolar) c.fillRect(701, y - 2, 2, 18);
    };
    bar(56, "THR", signals.throttle, true, green);
    bar(82, "STR", signals.steer, true, green);
    bar(108, "GAIT L", signals.gaitLeft, false, "#7fc4a0");
    bar(134, "GAIT R", signals.gaitRight, false, "#7fc4a0");
    const reload = signals.reload ?? 0;
    reloadPeak = reload > 0 ? Math.max(reloadPeak, reload) : 0;
    bar(160, reload > 0 ? "LOAD" : "READY", reload > 0 ? 1 - reload / Math.max(reloadPeak, 1e-3) : 1, false, reload > 0 ? amber : green);
    c.font = "700 17px 'Cot UI', Arial, sans-serif";
    c.textAlign = "left";
    c.fillStyle = signals.sugar ? amber : dim;
    c.fillText(signals.sugar ? "SUGAR ▲" : "SUGAR", 590, 210);
    c.fillStyle = signals.fire && live ? red : dim;
    c.fillText("FIRE", 690, 210);
    // Phosphor scanlines, a flash on each shot and the glass glare.
    c.fillStyle = scanPattern;
    c.fillRect(0, 0, 768, 256);
    const flash = signals.shotFlash ?? 0;
    if (flash > 0.02) {
      c.fillStyle = `rgba(255,214,150,${(flash * 0.35).toFixed(3)})`;
      c.fillRect(0, 0, 768, 256);
    }
    c.fillStyle = screenGlare;
    c.fillRect(0, 0, 768, 256);
    displayTexture.needsUpdate = true;
  }
  function drawRack(now: number) {
    const c = rackCtx, live = signals.active && !signals.paused;
    const h = history;
    if (live) {
      h.left[h.head] = signals.gaitLeft;
      h.right[h.head] = signals.gaitRight;
      h.throttle[h.head] = signals.throttle;
      h.head = (h.head + 1) % h.left.length;
    }
    // Scope (u 0..0.625, v 0.25..1 → canvas x 0..320, y 0..192).
    c.fillStyle = "#03100a";
    c.fillRect(0, 0, 320, 192);
    c.strokeStyle = "#163a26";
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x <= 320; x += 32) c.moveTo(x, 0), c.lineTo(x, 192);
    for (let y = 0; y <= 192; y += 32) c.moveTo(0, y), c.lineTo(320, y);
    c.stroke();
    const trace = (data: Float32Array, base: number, scale: number, color: string) => {
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.beginPath();
      for (let i = 0; i < data.length; i++) {
        const val = data[(h.head + i) % data.length]!;
        const x = (i / (data.length - 1)) * 320, y = base - val * scale;
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.stroke();
    };
    trace(h.left, 60, 44, "#9fe39a");
    trace(h.right, 124, 44, "#f2c46a");
    trace(h.throttle, 168, 20, "#7fb6d9");
    c.font = "700 13px 'Cot UI', Arial, sans-serif";
    c.fillStyle = "#6fa57a";
    c.textAlign = "left";
    c.fillText("CH1 GAIT L", 6, 14);
    c.fillText("CH2 GAIT R", 6, 78);
    c.fillText("CH3 THR", 6, 142);
    // Amplifier meters (canvas x 320..512, y 0..192).
    c.fillStyle = "#151a12";
    c.fillRect(320, 0, 192, 192);
    for (const [k, value] of [[0, signals.gaitLeft], [1, signals.gaitRight]] as const) {
      const lit = live ? Math.round(value * 12) : 0;
      for (let s = 0; s < 12; s++) {
        c.fillStyle = s < lit ? (s > 9 ? "#ff6a4a" : s > 7 ? "#f2c46a" : "#9fe39a") : "#24301f";
        c.fillRect(352 + k * 72, 170 - s * 13, 48, 9);
      }
    }
    // Supply readout (canvas x 0..320, y 192..256).
    c.fillStyle = "#0a0d0a";
    c.fillRect(0, 192, 320, 64);
    c.font = "700 34px 'Cot UI', Arial, sans-serif";
    c.fillStyle = "#ff8a4a";
    c.fillText("12.0V", 14, 238);
    c.fillStyle = "#9fe39a";
    const amps = 0.42 + (live ? Math.abs(signals.throttle) * 0.5 + (now % 997) / 9970 : 0);
    c.fillText(`${amps.toFixed(2)}A`, 168, 238);
    rackTex.needsUpdate = true;
  }

  // ---- Per-frame update ---------------------------------------------------------------------------------------------
  const lampColor = new THREE.Color(), off = new THREE.Color(0x26301f);
  const lampHues = [0x8ee07a, 0xf2c46a, 0xff5a36, 0xf2c46a, 0xf7d35a, 0xff5a36, 0x9fe39a, 0x9fe39a, 0x7fc9e6].map((h) => new THREE.Color(h));
  const lampLevels = new Float32Array(LAMPS.length);
  let guardAngle = 0, gratingShift = 0, needleThr = 0, needleTurn = 0, pressure = 0.62;
  const scratch = new THREE.Vector3(), wireUp = new THREE.Vector3(0, 1, 0);
  function update(f: RigFrame) {
    const live = signals.active && !signals.paused;
    const blink = Math.floor(f.now / 420) % 2 === 0;
    // Ball roll.
    if (f.walking) {
      ball.rotation.x -= signals.throttle * f.dt * 0.8;
      ball.rotation.z += signals.steer * f.dt * 0.45;
    }
    // Keys.
    for (const { key, mesh, rest } of buttons) {
      const arm = key === "aim" || key === "look" ? signals.arms.left : signals.arms.right;
      const pressed = live && arm.key === key && arm.contact;
      const flash = key === "fire" && pressed ? signals.shotFlash ?? 0 : 0;
      mesh.position.y = rest - (pressed ? 0.035 : 0) - flash * 0.025;
      mesh.material.emissive.copy(mesh.material.color);
      mesh.material.emissiveIntensity = pressed ? 0.8 + flash * 2.4 : signals.active ? 0.08 : 0;
    }
    stick.rotation.z = (signals.look ?? 0) * 0.4;
    lever.rotation.x = f.throttle * 0.55;
    // Guard, gauges and the air regulator.
    guardAngle += ((signals.active ? 2.2 : 0) - guardAngle) * (1 - Math.exp(-f.dt * 6));
    guard.rotation.z = -guardAngle;
    needleThr += (f.throttle - needleThr) * (1 - Math.exp(-f.dt * 9));
    needleTurn += (f.steer - needleTurn) * (1 - Math.exp(-f.dt * 9));
    needles[0]!.rotation.y = -needleThr * Math.PI * 0.75;
    needles[1]!.rotation.y = -needleTurn * Math.PI * 0.75;
    dialMat.emissiveIntensity = signals.active ? 0.55 : 0.15;
    pressure = 0.62 + (live ? Math.sin(f.now * 0.013) * 0.01 + Math.abs(f.throttle) * 0.04 : 0);
    (airGlow.material as THREE.MeshBasicMaterial).opacity = signals.active ? 0.16 + pressure * 0.1 : 0.05;
    // Annunciator lamps.
    const hp = signals.hp ?? 1;
    lampLevels[0] = signals.active ? 1 : 0;
    lampLevels[1] = signals.paused ? (blink ? 1 : 0.2) : 0;
    lampLevels[2] = live ? Math.max(signals.fire ? 0.55 : 0, Math.min(1, (signals.shotFlash ?? 0) * 1.5)) : 0;
    lampLevels[3] = live && (signals.reload ?? 0) > 0 ? 1 : 0;
    lampLevels[4] = signals.sugar ? 1 : 0;
    lampLevels[5] = signals.active && hp < 0.3 ? (blink ? 1 : 0.25) : 0;
    lampLevels[6] = live ? signals.gaitLeft : 0;
    lampLevels[7] = live ? signals.gaitRight : 0;
    lampLevels[8] = signals.active && signals.range != null ? 1 : 0;
    for (let i = 0; i < LAMPS.length; i++) {
      lampColor.copy(off).lerp(lampHues[i]!, lampLevels[i]!);
      lamps.setColorAt(i, lampColor);
      lampColor.copy(lampHues[i]!).multiplyScalar(lampLevels[i]! * 0.9);
      lampHalos.setColorAt(i, lampColor);
    }
    lamps.instanceColor!.needsUpdate = true;
    lampHalos.instanceColor!.needsUpdate = true;
    setToggles(1, signals.active ? 1 : -1, 1, signals.paused ? 1 : -1);
    // LED panorama: closed-loop optic flow from steering, stepped in whole LEDs.
    if (f.walking) gratingShift += (f.steer * 0.35 + f.throttle * 0.04) * f.dt;
    grating.offset.x = Math.round(gratingShift * LED_COLS) / LED_COLS;
    arenaMat.emissiveIntensity = signals.active ? (signals.paused ? 0.14 : 0.3) : 0.09;
    arenaLight.intensity = arenaMat.emissiveIntensity * 6;
    // Tether wire from the holder down to the thorax; the whole tether hides from a plan view.
    tether.visible = f.overhead < 0.9;
    scratch.copy(f.thorax).sub(holderTip);
    wire.position.copy(holderTip).add(f.thorax).multiplyScalar(0.5);
    wire.scale.y = scratch.length();
    wire.quaternion.setFromUnitVectors(wireUp, scratch.normalize());
    glue.position.copy(f.thorax);
    // Canvases at 10 Hz.
    if (f.now - lastDisplay >= 100) {
      lastDisplay = f.now;
      drawDisplay(f.now);
      drawRack(f.now);
    }
  }
  setToggles(1, -1, 1, -1);
  for (let i = 0; i < LAMPS.length; i++) {
    lamps.setColorAt(i, off);
    lampHalos.setColorAt(i, new THREE.Color(0));
  }

  return { ball, consoleGroup, steeringWheel, wheelRotor, update };
}
