/**
 * CoTFly card scene (dev only; never built or deployed): the CoTFly fly in its tanker helmet perched on a modern Claude
 * of Tanks tank, with a ring of different tanks around it. Every model is the game's own: the tanks come from the fleet's
 * procedural builders (src/vehicles/tankFactory.ts createTank, the Gallery's and icon renderer's path) and the fly from
 * src/fly/flyModel.ts. No image-model output.
 *
 *   npx vite --host 127.0.0.1 --port 5193, then open /tools/cotfly-card/index.html?...
 *   hero=<tank id>           the tank the fly rides (default m1a2_abrams_sepv3)
 *   around=<id,id,...>       the tanks in the ring (default eight modern tanks from eight nations)
 *   radius=<m>               ring radius (default 13)
 *   fly=<variant>            the hero's fly (default fruit; src/fly/flyModel.ts FLY_VARIANT_IDS). A number here is the
 *                            old fly-width parameter and keeps the fruit fly.
 *   flyWidth=<m>             a fruit fly's body width in metres (default 1.1); other variants scale by their size
 *   flies=<variant,...>|none the ring tanks' flies, one per tank in order (default every other variant, cycling)
 *   mode=lineup              every variant side by side on the ground, at true relative size, with names
 *   mode=fly                 one fly (fly=<variant>) alone on the ground, for close-ups
 *   arc=<deg>                the ring's spread, centred behind the hero as the camera sees it (default 220; 360 = full)
 *   w=<px>&h=<px>            canvas size (default the window); dpr=<n> render scale (default 2)
 *   az=<deg>&el=<deg>&dist=<m>&fov=<deg>   camera orbit around the hero (defaults 35, 16, 15, 30)
 *   bg=transparent           transparent background (no ground); camo=<seed> camouflage seed (default 4100)
 * window.__CARD_READY turns true after the first full render; window.__CARD_PNG() returns a PNG data URL.
 */
import * as THREE from 'three';
import { createTank } from '../../src/vehicles/tankFactory.ts';
import { getSpec } from '../../src/vehicles/specs.ts';
import { createFlyModel, FLY_VARIANTS, getFlyVariant } from '../../src/fly/flyModel.ts';

const q = new URLSearchParams(location.search);
const num = (key: string, fallback: number) => (Number.isFinite(Number(q.get(key))) && q.get(key) !== null ? Number(q.get(key)) : fallback);
const heroId = q.get('hero') || 'm1a2_abrams_sepv3';
const aroundIds = (q.get('around') || 'leo2a7v,t90m,challenger3,k2_black_panther,merkava4_barak,leclerc_xlr,kf51_panther,t14_armata')
  .split(',').map((id) => id.trim()).filter(Boolean);
const transparent = q.get('bg') === 'transparent';
const lineup = q.get('mode') === 'lineup', single = q.get('mode') === 'fly';
const flyParam = q.get('fly');
const heroFly = flyParam && !Number.isFinite(Number(flyParam)) ? getFlyVariant(flyParam).id : 'fruit';
const flyWidth = num('flyWidth', flyParam && Number.isFinite(Number(flyParam)) ? Number(flyParam) : 1.1);
const others = FLY_VARIANTS.filter((v) => v.id !== heroFly).map((v) => v.id);
const ringFlies = q.get('flies') === 'none' ? [] : (q.get('flies')?.split(',').map((id) => id.trim()).filter(Boolean) ?? others)
  .map((id) => getFlyVariant(id).id);
const width = num('w', innerWidth), height = num('h', innerHeight), dpr = num('dpr', 2);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: transparent, preserveDrawingBuffer: true });
renderer.setPixelRatio(dpr);
renderer.setSize(width, height);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x0b1210, transparent ? 0 : 1);
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
if (!transparent) scene.fog = new THREE.Fog(0x0b1210, 32, 70);
scene.add(new THREE.HemisphereLight(0xf4f1e6, 0x4c5442, 1.6));
const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
sun.position.set(-14, 22, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 80 });
sun.shadow.bias = -0.0004;
const rim = new THREE.DirectionalLight(0xdfe8ff, 1.4);
rim.position.set(10, 8, -16);
scene.add(sun, rim);
if (!transparent) {
  const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 96), new THREE.MeshStandardMaterial({ color: 0x2d3326, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
}

const shadowed = (root: THREE.Object3D) => root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
const camoSeed = num('camo', 4100);
const build = (id: string) => {
  getSpec(id); // throws on an unknown id
  const visual = createTank(id, null, { camoSeed, quality: 'high' });
  shadowed(visual.root);
  scene.add(visual.root);
  return visual;
};

/** Where a fly stands on a tank: the turret top, dropped onto the first solid roof below it. */
function roofSeat(visual: ReturnType<typeof build>) {
  scene.updateMatrixWorld(true);
  const roof = visual.turretTopWorld(new THREE.Vector3());
  // turretTopWorld can sit above the roof (sights and masts); drop onto the first solid surface below it, ignoring thin
  // parts (antennas, wires) whose bounding boxes are narrower than 15 cm
  const caster = new THREE.Raycaster(new THREE.Vector3(roof.x, roof.y + 4, roof.z), new THREE.Vector3(0, -1, 0));
  const size = new THREE.Vector3();
  const hit = caster.intersectObject(visual.root, true).find((h) => {
    const mesh = h.object as THREE.Mesh;
    if (!mesh.geometry) return false;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.boundingBox!.getSize(size).multiply(mesh.getWorldScale(new THREE.Vector3()));
    return Math.min(size.x, size.z) > 0.15;
  });
  if (hit) roof.y = hit.point.y;
  return roof;
}
/** Stand a fly of this variant at a point (its toes rest at local y = -0.62), facing yaw. */
function placeFly(variant: string, at: THREE.Vector3, yaw: number) {
  const fly = createFlyModel({ variant });
  const width = flyWidth * fly.variant.size;
  fly.root.scale.setScalar(width);
  fly.root.position.set(at.x, at.y + 0.62 * width, at.z);
  fly.root.rotation.y = yaw;
  fly.wings.forEach((wing, i) => { wing.rotation.z = (i === 0 ? -1 : 1) * 0.05; });
  shadowed(fly.root);
  scene.add(fly.root);
  return fly;
}
/** Seat a fly on a tank's roof, turned a little off the tank's heading. */
const seatFly = (visual: ReturnType<typeof build>, variant: string, yawOffset: number) =>
  placeFly(variant, roofSeat(visual), visual.root.rotation.y + yawOffset);

const camera = new THREE.PerspectiveCamera(num('fov', lineup || single ? 24 : 30), width / height, 0.05, 200);
const azimuth = THREE.MathUtils.degToRad(num('az', lineup ? 12 : 35)), el = THREE.MathUtils.degToRad(num('el', lineup ? 10 : 16));
const labels: { name: string; species: string; at: THREE.Vector3 }[] = [];
let look: THREE.Vector3, dist: number, scenePlan: object;

if (lineup) {
  // Every variant in a row at true relative size, biggest in the middle, on the plain ground.
  const order = [...FLY_VARIANTS].sort((a, b) => a.size - b.size);
  const row = order.filter((_, i) => i % 2 === 0).concat(order.filter((_, i) => i % 2 === 1).reverse());
  const gap = flyWidth * 0.55;
  const spans = row.map((v) => v.size * flyWidth * 2.7); // side-on, a fly is about 2.7 body widths long
  const total = spans.reduce((s, w) => s + w, 0) + gap * (row.length - 1);
  let x = -total / 2;
  row.forEach((v, i) => {
    const centre = x + spans[i] / 2;
    placeFly(v.id, new THREE.Vector3(centre, 0, 0), THREE.MathUtils.degToRad(num('flyYaw', 118)));
    labels.push({ name: v.name, species: v.species, at: new THREE.Vector3(centre, 0, flyWidth * v.size * 0.9) });
    x += spans[i] + gap;
  });
  // the camera stands off to the right, so the near (right) end looms: fit with margin and aim a little right of centre
  look = new THREE.Vector3(total * 0.05, flyWidth * 0.55, 0);
  dist = num('dist', (total * 1.2 + flyWidth) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect));
  scenePlan = { mode: 'lineup', flies: row.map((v) => v.id), flyWidth };
} else if (single) {
  const fly = placeFly(heroFly, new THREE.Vector3(), THREE.MathUtils.degToRad(num('flyYaw', 0)));
  look = new THREE.Vector3(0, flyWidth * fly.variant.size * 0.5, -flyWidth * fly.variant.size * 0.2);
  dist = num('dist', flyWidth * fly.variant.size * 7);
  scenePlan = { mode: 'fly', fly: heroFly, flyWidth };
} else {
  const hero = build(heroId);
  hero.root.rotation.y = THREE.MathUtils.degToRad(num('heroYaw', -20));
  const radius = num('radius', 13);
  const arc = THREE.MathUtils.degToRad(Math.min(360, num('arc', 220)));
  const ring = aroundIds.map((id, i) => {
    const visual = build(id);
    // spread over the arc opposite the camera, so no ring tank stands between the camera and the hero
    const step = arc >= Math.PI * 2 ? arc / aroundIds.length : arc / Math.max(1, aroundIds.length - 1);
    const angle = azimuth + Math.PI - arc / 2 + i * step;
    visual.root.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
    // Each tank faces the hero with a little variety, guns slewed off-axis so the ring reads as a standoff.
    visual.root.rotation.y = angle + Math.PI + Math.sin(i * 2.1) * 0.35;
    return visual;
  });
  // The hero's fly, then one fly per ring tank, each on its own roof.
  const heroSeat = roofSeat(hero);
  seatFly(hero, heroFly, THREE.MathUtils.degToRad(num('flyYaw', 10)));
  const ringSeats = ringFlies.length ? ring.map((visual, i) => {
    const variant = ringFlies[i % ringFlies.length];
    seatFly(visual, variant, Math.sin(i * 1.7) * 0.6);
    return variant;
  }) : [];
  look = new THREE.Vector3(heroSeat.x, heroSeat.y * 0.55, heroSeat.z);
  dist = num('dist', 15);
  scenePlan = { hero: heroId, heroFly, around: aroundIds, ringFlies: ringSeats, roof: heroSeat.toArray(), flyWidth };
}
if ((lineup || single) && !transparent) scene.fog = new THREE.Fog(0x0b1210, dist * 1.3, dist * 3.5);

camera.position.set(look.x + Math.sin(azimuth) * Math.cos(el) * dist, look.y + Math.sin(el) * dist, look.z + Math.cos(azimuth) * Math.cos(el) * dist);
camera.lookAt(look);

/** The WebGL frame, with the lineup's names drawn under each fly. */
function composite(): HTMLCanvasElement {
  if (!labels.length) return renderer.domElement;
  const out = document.createElement('canvas');
  out.width = renderer.domElement.width;
  out.height = renderer.domElement.height;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(renderer.domElement, 0, 0);
  ctx.textAlign = 'center';
  const scale = out.height / 900;
  for (const label of labels) {
    const p = label.at.clone().project(camera);
    const x = (p.x * 0.5 + 0.5) * out.width, y = (-p.y * 0.5 + 0.5) * out.height + 40 * scale;
    ctx.fillStyle = '#e9e6da';
    ctx.font = `600 ${Math.round(26 * scale)}px Inter, Helvetica, Arial, sans-serif`;
    ctx.fillText(label.name, x, y);
    ctx.fillStyle = '#9aa491';
    ctx.font = `italic ${Math.round(19 * scale)}px Inter, Helvetica, Arial, sans-serif`;
    ctx.fillText(label.species, x, y + 28 * scale);
  }
  return out;
}

renderer.render(scene, camera);
requestAnimationFrame(() => {
  renderer.render(scene, camera);
  const frame = composite();
  if (frame !== renderer.domElement) {
    Object.assign(frame.style, { width: `${width}px`, height: `${height}px` });
    renderer.domElement.replaceWith(frame);
  }
  const w = window as Window & { __CARD_READY?: boolean; __CARD_PNG?: () => string; __CARD_SCENE?: object };
  w.__CARD_PNG = () => frame.toDataURL('image/png');
  w.__CARD_SCENE = scenePlan;
  w.__CARD_READY = true;
});
