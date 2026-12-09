/**
 * CoTFly card scene (dev only; never built or deployed): the CoTFly fly in its tanker helmet perched on a modern Claude
 * of Tanks tank, with a ring of different tanks around it. Every model is the game's own: the tanks come from the fleet's
 * procedural builders (src/vehicles/tankFactory.ts createTank, the Gallery's and icon renderer's path) and the fly from
 * src/fly/flyModel.ts. No image-model output.
 *
 *   npx vite --host 127.0.0.1 --port 5193, then open /tools/cotfly-card/index.html?...
 *   hero=<tank id>           the tank the fly rides (default m1a2_abrams_sepv3)
 *   around=<id,id,...>       the tanks in the ring (default eight modern tanks from eight nations)
 *   radius=<m>               ring radius (default 13)     fly=<m>     fly body width in metres (default 1.1)
 *   arc=<deg>                the ring's spread, centred behind the hero as the camera sees it (default 220; 360 = full)
 *   w=<px>&h=<px>            canvas size (default the window); dpr=<n> render scale (default 2)
 *   az=<deg>&el=<deg>&dist=<m>&fov=<deg>   camera orbit around the hero (defaults 35, 16, 15, 30)
 *   bg=transparent           transparent background (no ground); camo=<seed> camouflage seed (default 4100)
 * window.__CARD_READY turns true after the first full render; window.__CARD_PNG() returns a PNG data URL.
 */
import * as THREE from 'three';
import { createTank } from '../../src/vehicles/tankFactory.ts';
import { getSpec } from '../../src/vehicles/specs.ts';
import { createFlyModel } from '../../src/fly/flyModel.ts';

const q = new URLSearchParams(location.search);
const num = (key: string, fallback: number) => (Number.isFinite(Number(q.get(key))) && q.get(key) !== null ? Number(q.get(key)) : fallback);
const heroId = q.get('hero') || 'm1a2_abrams_sepv3';
const aroundIds = (q.get('around') || 'leo2a7v,t90m,challenger3,k2_black_panther,merkava4_barak,leclerc_xlr,kf51_panther,t14_armata')
  .split(',').map((id) => id.trim()).filter(Boolean);
const transparent = q.get('bg') === 'transparent';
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

const hero = build(heroId);
hero.root.rotation.y = THREE.MathUtils.degToRad(num('heroYaw', -20));
const radius = num('radius', 13);
const azimuth = THREE.MathUtils.degToRad(num('az', 35)), arc = THREE.MathUtils.degToRad(Math.min(360, num('arc', 220)));
aroundIds.forEach((id, i) => {
  const visual = build(id);
  // spread over the arc opposite the camera, so no ring tank stands between the camera and the hero
  const step = arc >= Math.PI * 2 ? arc / aroundIds.length : arc / Math.max(1, aroundIds.length - 1);
  const angle = azimuth + Math.PI - arc / 2 + i * step;
  visual.root.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
  // Each tank faces the hero with a little variety, guns slewed off-axis so the ring reads as a standoff.
  visual.root.rotation.y = angle + Math.PI + Math.sin(i * 2.1) * 0.35;
});

// The fly perches on the hero's turret roof in its rest pose (toes at local y = -0.62, the roof plane).
scene.updateMatrixWorld(true);
const roof = hero.turretTopWorld(new THREE.Vector3());
// turretTopWorld can sit above the roof (sights and masts); drop onto the first solid surface below it, ignoring thin
// parts (antennas, wires) whose bounding boxes are narrower than 15 cm
{
  const caster = new THREE.Raycaster(new THREE.Vector3(roof.x, roof.y + 4, roof.z), new THREE.Vector3(0, -1, 0));
  const size = new THREE.Vector3();
  const hit = caster.intersectObject(hero.root, true).find((h) => {
    const mesh = h.object as THREE.Mesh;
    if (!mesh.geometry) return false;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.boundingBox!.getSize(size).multiply(mesh.getWorldScale(new THREE.Vector3()));
    return Math.min(size.x, size.z) > 0.15;
  });
  if (hit) roof.y = hit.point.y;
}
const fly = createFlyModel();
const flyWidth = num('fly', 1.1);
fly.root.scale.setScalar(flyWidth);
fly.root.position.set(roof.x, roof.y + 0.62 * flyWidth, roof.z);
fly.root.rotation.y = hero.root.rotation.y + THREE.MathUtils.degToRad(num('flyYaw', 10));
fly.wings.forEach((wing, i) => { wing.rotation.z = (i === 0 ? -1 : 1) * 0.05; });
shadowed(fly.root);
scene.add(fly.root);

const camera = new THREE.PerspectiveCamera(num('fov', 30), width / height, 0.1, 200);
const az = azimuth, el = THREE.MathUtils.degToRad(num('el', 16)), dist = num('dist', 15);
const look = new THREE.Vector3(roof.x, roof.y * 0.55, roof.z);
camera.position.set(look.x + Math.sin(az) * Math.cos(el) * dist, look.y + Math.sin(el) * dist, look.z + Math.cos(az) * Math.cos(el) * dist);
camera.lookAt(look);

renderer.render(scene, camera);
requestAnimationFrame(() => {
  renderer.render(scene, camera);
  const w = window as Window & { __CARD_READY?: boolean; __CARD_PNG?: () => string; __CARD_SCENE?: object };
  w.__CARD_PNG = () => renderer.domElement.toDataURL('image/png');
  w.__CARD_SCENE = { hero: heroId, around: aroundIds, roof: roof.toArray(), flyWidth };
  w.__CARD_READY = true;
});
