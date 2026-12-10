import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { CONTROL_POSITIONS } from "./actuators.ts";
import { createFlyModel, setRod } from "./flyModel.ts";
import { canvasTexture } from "./rigKit.ts";
import { BALL_CENTER, BALL_RADIUS, createRig } from "./specimenRig.ts";
import type { RigFrame } from "./specimenRig.ts";
import type { FlyStation } from "./actuators.ts";

export interface SpecimenSignals {
  look?: number;
  speed?: number;
  hp?: number;
  range?: number | null;
  reload?: number;
  active: boolean;
  paused: boolean;
  throttle: number;
  steer: number;
  fire: boolean;
  shotFlash?: number;
  sugar: boolean;
  bearing: number;
  gaitLeft: number;
  gaitRight: number;
  arms: FlyStation;
}
/** Which fly sits in the cockpit, and whose tanker kit it wears (both are variant ids from flyModel.ts). */
export interface FlyChoice {
  variant: string;
  headgear: string;
}
export function createSpecimen(
  canvas: HTMLCanvasElement,
  signals: SpecimenSignals,
  choice: FlyChoice,
  /** Called once, after the first frame reaches a visible canvas. */
  onShown?: () => void,
) {
  let surfaceVisible = true;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x0c1612);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  // Dark green-black room: a vertical gradient behind fog that swallows the far bench.
  scene.background = canvasTexture(4, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#060c09");
    g.addColorStop(0.55, "#13221b");
    g.addColorStop(1, "#0a130f");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  scene.fog = new THREE.Fog(0x0f1c16, 10, 26);
  // A neutral studio environment, generated in code, so metal, brass and the fly's chitin catch reflections.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environment = environment;
  scene.environmentIntensity = 0.42;
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  const side = new THREE.Vector3(2.72, 2.4, 4.57),
    top = new THREE.Vector3(0.01, 8.4, 0.2);
  const cameraTarget = side.clone();
  let dirtyFrames = 24,
    viewMode = "side",
    fovTarget = 34;
  // A landscape stage (desktop) frames the fly, ball and console tightly; square and portrait stages (phone) and the
  // top view keep the wider angle so the whole console stays in frame.
  const frameFov = () => (viewMode === "top" || camera.aspect < 1.45 ? 34 : 26);
  camera.position.copy(side);
  camera.lookAt(0, 0.55, 0.55);
  scene.add(new THREE.HemisphereLight(0xe6ecd2, 0x1a2418, 0.7));
  const sun = new THREE.DirectionalLight(0xffe8c4, 3.4);
  sun.position.set(-3.5, 7.5, 4.5);
  sun.target.position.set(0, -1, 0.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -4.4;
  sun.shadow.camera.right = 4.4;
  sun.shadow.camera.top = 4.4;
  sun.shadow.camera.bottom = -4.4;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 20;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xbfd6cc, 0.9);
  fill.position.set(5, 2.5, 3);
  scene.add(fill);
  // Warm rim from behind keeps the fly's silhouette off the panorama.
  const rim = new THREE.DirectionalLight(0xffc979, 2.4);
  rim.position.set(1.5, 3.5, -6);
  scene.add(rim);
  const rig = createRig(scene, signals);
  const { consoleGroup, wheelRotor, steeringWheel } = rig;
  let { root: fly, wings, legs, helmet } = createFlyModel(choice);
  fly.position.set(0, 0.72, 0);
  scene.add(fly);
  const disposeTree = (root: THREE.Object3D) =>
    root.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
        o.geometry.dispose();
        const materials = Array.isArray(o.material)
          ? o.material
          : [o.material];
        materials.forEach((m) => {
          for (const value of Object.values(m))
            if (value instanceof THREE.Texture) value.dispose();
          m.dispose();
        });
      }
    });
  const wheelGrip = new THREE.Vector3();
  let drag = false,
    px = 0,
    py = 0,
    azimuth = Math.atan2(side.x, side.z),
    elevation = 0.39,
    distance = side.length();
  const updateOrbit = () => {
    dirtyFrames = 24;
    cameraTarget.set(
      Math.sin(azimuth) * Math.cos(elevation) * distance,
      Math.sin(elevation) * distance,
      Math.cos(azimuth) * Math.cos(elevation) * distance,
    );
  };
  const down = (e: PointerEvent) => {
    drag = true;
    px = e.clientX;
    py = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    azimuth -= (e.clientX - px) * 0.009;
    elevation = THREE.MathUtils.clamp(
      elevation + (e.clientY - py) * 0.007,
      0.12,
      1.45,
    );
    px = e.clientX;
    py = e.clientY;
    updateOrbit();
  };
  const up = () => {
    drag = false;
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    distance = THREE.MathUtils.clamp(distance + e.deltaY * 0.005, 4.8, 11);
    updateOrbit();
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false });
  let resizeFrame = 0;
  const resize = new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      surfaceVisible = w > 0 && h > 0;
      if (!surfaceVisible) return;
      dirtyFrames = 24;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = fovTarget = frameFov();
      camera.updateProjectionMatrix();
    });
  });
  resize.observe(canvas);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let smoothThrottle = 0,
    smoothSteer = 0;
  const rigFrame: RigFrame = { now: 0, dt: 0, walking: false, throttle: 0, steer: 0, thorax: new THREE.Vector3(), overhead: 0 };
  const reach = new THREE.Vector3(),
    lookTarget = new THREE.Vector3(0, 0.55, 0.55);
  let last = 0,
    phase = 0,
    frame = 0,
    wasActive = false,
    wasPaused = false;
  function animate(now: number) {
    frame = requestAnimationFrame(animate);
    if (
      document.hidden ||
      !surfaceVisible ||
      now - last < (reduced ? 100 : 1000 / 30)
    )
      return;
    if (signals.active !== wasActive || signals.paused !== wasPaused)
      dirtyFrames = 24;
    wasActive = signals.active;
    wasPaused = signals.paused;
    if ((!signals.active || signals.paused) && dirtyFrames <= 0) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    dirtyFrames = Math.max(0, dirtyFrames - 1);
    const walking = signals.active && !signals.paused && !reduced;
    smoothThrottle +=
      (signals.throttle - smoothThrottle) * (1 - Math.exp(-dt * 24));
    smoothSteer += (signals.steer - smoothSteer) * (1 - Math.exp(-dt * 24));
    const pace = walking
      ? Math.max(Math.abs(smoothThrottle), Math.abs(smoothSteer) * 0.65)
      : 0;
    phase += dt * (pace * 19 + (walking ? 0.5 : 0));
    fly.position.y = 0.72 + (walking ? Math.sin(phase * 2) * 0.009 : 0);
    fly.rotation.y = smoothSteer * 0.14;
    helmet.rotation.z = walking ? Math.sin(phase) * pace * 0.025 : 0;
    wheelRotor.rotation.z = -smoothSteer * 1.15;
    steeringWheel.updateWorldMatrix(true, true);
    fly.updateWorldMatrix(true, false);
    for (const l of legs) {
      const step = phase + l.index * Math.PI + (l.side === 1 ? Math.PI : 0);
      const stride =
          Math.sin(step) * pace * 0.23 * (smoothThrottle < 0 ? -1 : 1),
        lift = Math.max(0, Math.cos(step)) * pace * 0.13;
      l.knee.set(
        l.side * (0.65 + lift * 0.2),
        -0.2 + lift * 0.3,
        0.55 - l.index * 0.55 + stride * 0.5,
      );
      l.toe.set(l.side * 0.87, -0.62 + lift, 0.8 - l.index * 0.72 + stride);
      l.toe.y =
        BALL_CENTER.y +
        Math.sqrt(Math.max(0.1, BALL_RADIUS ** 2 - l.toe.x ** 2 - l.toe.z ** 2)) -
        0.72 +
        lift;
      l.tip.copy(l.toe);
      l.tip.x += l.side * 0.12;
      l.tip.z += 0.09;
      l.tip.y -= 0.035;
      if (l.index === 0 && signals.active) {
        const arm = l.side < 0 ? signals.arms.left : signals.arms.right;
        if (arm.key !== "rest") {
          const p = CONTROL_POSITIONS[arm.key];
          const shotDip = arm.key === "fire" ? (signals.shotFlash ?? 0) * 0.025 : 0;
          // Match the actual button top, even while the fly bobs and steers.
          reach.set(p[0], p[1] + (arm.contact ? -0.02 : 0.24) - shotDip, p[2]);
          consoleGroup.localToWorld(reach);
          fly.worldToLocal(reach);
          l.tip.lerp(reach, Math.min(1, 0.5 + arm.travel * 0.5));
          l.toe.copy(l.tip);
          l.toe.z -= 0.07;
          l.toe.y += 0.04;
          l.knee.set(l.side * 0.48, arm.contact ? -0.05 : 0.1, 0.65);
        }
      }
      if (l.index === 1) {
        wheelGrip.set(l.side * 0.32, 0, 0);
        wheelRotor.localToWorld(wheelGrip);
        fly.worldToLocal(wheelGrip);
        l.tip.copy(wheelGrip);
        l.toe.copy(l.tip);
        l.toe.z -= 0.05;
        l.toe.y += 0.03;
        l.knee.set(l.side * 0.53, -0.02, 0.35);
      }
      setRod(l.upper, l.hip, l.knee);
      setRod(l.lower, l.knee, l.toe);
      setRod(l.foot, l.toe, l.tip);
    }
    wings.forEach((wing, i) => {
      wing.rotation.z =
        (i === 0 ? -1 : 1) *
        (walking && signals.sugar ? 0.11 + Math.sin(now * 0.09) * 0.1 : 0.025);
    });
    fly.localToWorld(rigFrame.thorax.set(0, 0.33, 0.02));
    rigFrame.now = now;
    rigFrame.dt = dt;
    rigFrame.walking = walking;
    rigFrame.throttle = smoothThrottle;
    rigFrame.steer = smoothSteer;
    rigFrame.overhead = Math.max(0, camera.position.y - 0.55) / camera.position.distanceTo(lookTarget);
    rig.update(rigFrame);
    camera.position.lerp(cameraTarget, 1 - Math.exp(-dt * 12));
    if (camera.fov !== fovTarget) {
      camera.fov = Math.abs(fovTarget - camera.fov) < 0.05 ? fovTarget : camera.fov + (fovTarget - camera.fov) * (1 - Math.exp(-dt * 12));
      camera.updateProjectionMatrix();
    }
    camera.lookAt(lookTarget);
    renderer.render(scene, camera);
    // A hidden panel (the phone layout shows one at a time) has a zero-width canvas; wait until it is on screen.
    if (onShown && canvas.clientWidth > 0) { onShown(); onShown = undefined; }
  }
  frame = requestAnimationFrame(animate);
  return {
    view(mode: string) {
      dirtyFrames = 24;
      viewMode = mode;
      fovTarget = frameFov();
      cameraTarget.copy(mode === "top" ? top : side);
    },
    /** Seat another fly, or the same fly in another kit; the next frames pose it like the last one. */
    setFly(next: FlyChoice) {
      const model = createFlyModel(next);
      model.root.position.copy(fly.position);
      model.root.rotation.copy(fly.rotation);
      scene.remove(fly);
      disposeTree(fly);
      ({ root: fly, wings, legs, helmet } = model);
      scene.add(fly);
      dirtyFrames = 24;
    },
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      cancelAnimationFrame(resizeFrame);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("wheel", wheel);
      disposeTree(scene);
      (scene.background as THREE.Texture).dispose();
      environment.dispose();
      renderer.dispose();
    },
  };
}
