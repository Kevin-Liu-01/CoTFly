/**
 * CoTFly share image (dev only; never built or deployed): composes public/og.jpg, 1200 x 630, from real renders.
 * The hero is the console's own specimen (src/fly/specimen.ts) posed mid-trial: the helmeted fruit fly walking the
 * air-supported ball with a foreleg on the trigger. An inset shows the neural-link scene (src/fly/brainScene.ts), the
 * 124-cell reduced circuit lit with an illustrative spike pattern. Copy is the CoTFly mark and name only.
 *
 *   npx vite --host 127.0.0.1 --port 5193, then open /tools/cotfly-card/og.html
 * window.__OG_READY turns true when the composite is drawn; window.__OG_JPEG() returns a JPEG data URL.
 */
import * as THREE from 'three';
import anatomy from '../../src/fly/data/anatomy.json' with { type: 'json' };
import { CELLS, CONNECTIONS } from '../../src/fly/connectome.ts';
import { createStation } from '../../src/fly/actuators.ts';
import { createSpecimen } from '../../src/fly/specimen.ts';
import type { SpecimenSignals } from '../../src/fly/specimen.ts';
import { createBrainScene } from '../../src/fly/brainScene.ts';
import { fontFaceCss } from '../../src/ui/typeFaces.ts';
import markUrl from '../../docs/brand/cotfly/mark.svg?url';

declare global {
  interface Window {
    __OG_READY?: boolean;
    __OG_JPEG?: () => string;
  }
}

const W = 1200, H = 630;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(r));

// ---- Hero: the specimen mid-trial ----------------------------------------------------------------------------------
const stage = document.getElementById('stage') as HTMLCanvasElement;
// Create the context first so the renderer keeps its pixels for capture.
stage.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
const arms = createStation();
arms.right = { key: 'fire', travel: 1, contact: true, pressed: false };
arms.left = { key: 'aim', travel: 0.7, contact: false, pressed: false };
const signals: SpecimenSignals = {
  active: true, paused: false, throttle: 0.62, steer: 0.18, fire: true, shotFlash: 0.35, sugar: false,
  bearing: 0.42, gaitLeft: 0.78, gaitRight: 0.55, arms, look: 0.2, speed: 38, hp: 0.82, range: 164, reload: 0,
};
createSpecimen(stage, signals, { variant: 'fruit', headgear: 'fruit' });
// Bring the camera in a little from the console's default orbit.
stage.dispatchEvent(new WheelEvent('wheel', { deltaY: -60, cancelable: true }));

// ---- Inset: the 124-cell circuit ------------------------------------------------------------------------------------
const center = new THREE.Vector3();
const transform = (p: number[]) =>
  new THREE.Vector3((p[0]! - 52000) / 18000, -(p[2]! - 26500) / 18000, (p[1]! - 28000) / 18000).sub(center);
const bounds = new THREE.Box3();
for (const cell of anatomy.neurites) for (const p of cell) bounds.expandByPoint(transform(p));
bounds.getCenter(center);
const degree = new Uint16Array(CELLS.length);
for (const e of CONNECTIONS) degree[e.from]++, degree[e.to]++;
const circuit = createBrainScene({
  somata: CELLS.map((n) => transform(n.position)),
  neurites: anatomy.neurites.slice(0, CELLS.length).map((cell) => cell.map(transform)),
  context: anatomy.context.map(transform),
  groups: Uint8Array.from(CELLS, (n) => (n.group === 'mAL' ? 0 : 1)),
  connections: CONNECTIONS,
  degree,
  breakDistance: 6000 / 18000,
});
const brainCanvas = document.createElement('canvas');
brainCanvas.width = 760;
brainCanvas.height = 600;
const brainRenderer = new THREE.WebGLRenderer({ canvas: brainCanvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
const brainScene = new THREE.Scene();
brainScene.add(circuit.group);
circuit.group.rotation.set(0.28, -0.5, 0);
const brainCamera = new THREE.PerspectiveCamera(38, 760 / 600, 0.1, 30);
brainCamera.position.set(0, 0.15, 4.3);
brainCamera.lookAt(0, -0.05, 0);
circuit.resize(600, 38);
// An illustrative moment: a band of mAL cells has just fired and P1-related cells sit near threshold.
for (let i = 0; i < CELLS.length; i++) {
  const mal = CELLS[i]!.group === 'mAL';
  const fired = mal ? (i * 7) % 5 === 0 : (i * 3) % 7 === 0;
  circuit.setCell(i, fired ? 0.9 : 0.05, mal ? 0.5 : 0.75, fired ? 0.18 : 1, i === 12);
}
circuit.commit();
circuit.select(12, true);
circuit.beforeRender(brainCamera);
brainRenderer.render(brainScene, brainCamera);

// ---- Compose ----------------------------------------------------------------------------------------------------------
const style = document.createElement('style');
style.textContent = fontFaceCss(['ui']);
document.head.append(style);
await document.fonts.load("700 120px 'Cot UI'");
const mark = new Image();
mark.src = markUrl;
await mark.decode();
await wait(2500);
await frame();
await frame();

const og = document.getElementById('og') as HTMLCanvasElement;
const c = og.getContext('2d')!;
c.imageSmoothingQuality = 'high';
// The stage renders 3000 x 1260; its left 2400 put the fly right of centre in the 1200 x 630 card.
c.drawImage(stage, 0, 0, 2400, 1260, 0, 0, W, H);
const shade = c.createLinearGradient(0, 0, W * 0.62, 0);
shade.addColorStop(0, 'rgba(8,13,10,.94)');
shade.addColorStop(0.55, 'rgba(8,13,10,.72)');
shade.addColorStop(1, 'rgba(8,13,10,0)');
c.fillStyle = shade;
c.fillRect(0, 0, W, H);
const vignette = c.createRadialGradient(W * 0.62, H * 0.45, H * 0.35, W * 0.62, H * 0.45, W * 0.75);
vignette.addColorStop(0, 'rgba(0,0,0,0)');
vignette.addColorStop(1, 'rgba(0,0,0,.45)');
c.fillStyle = vignette;
c.fillRect(0, 0, W, H);

// Circuit inset in an olive bezel, lower left.
const ix = 64, iy = 356, iw = 300, ih = 210;
c.fillStyle = '#2f311f';
c.beginPath();
c.roundRect(ix - 8, iy - 8, iw + 16, ih + 16, 10);
c.fill();
c.strokeStyle = '#6a6d48';
c.lineWidth = 2;
c.stroke();
c.fillStyle = '#070b08';
c.beginPath();
c.roundRect(ix, iy, iw, ih, 5);
c.fill();
c.save();
c.clip();
const glow = c.createRadialGradient(ix + iw / 2, iy + ih / 2, 10, ix + iw / 2, iy + ih / 2, iw * 0.7);
glow.addColorStop(0, 'rgba(30,58,46,.8)');
glow.addColorStop(1, 'rgba(0,0,0,0)');
c.fillStyle = glow;
c.fillRect(ix, iy, iw, ih);
c.drawImage(brainCanvas, 0, 0, 760, 600, ix - 18, iy - 14, iw + 36, (iw + 36) * (600 / 760));
c.restore();
for (const [bx, by] of [[ix - 2, iy - 2], [ix + iw + 2, iy - 2], [ix - 2, iy + ih + 2], [ix + iw + 2, iy + ih + 2]] as const) {
  c.fillStyle = '#c9c8a8';
  c.beginPath();
  c.arc(bx, by, 2.6, 0, Math.PI * 2);
  c.fill();
}

// Mark and name.
const markSize = 132;
c.shadowColor = 'rgba(0,0,0,.6)';
c.shadowBlur = 18;
c.drawImage(mark, 64, 70, markSize, markSize);
c.shadowBlur = 0;
c.font = "700 104px 'Cot UI'";
c.textBaseline = 'alphabetic';
c.fillStyle = '#ebe6cf';
c.fillText('CoTFly', 60, 316);
c.fillStyle = '#cfae68';
c.fillRect(64, 334, 120, 4);

window.__OG_JPEG = () => og.toDataURL('image/jpeg', 0.88);
window.__OG_READY = true;
