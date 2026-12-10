import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The 3D models behind the neural-link view: the 124 simulated cells of the reduced circuit (measured MaleCNS
 * anatomy, authored dynamics), drawn as shaded cell bodies, line skeletons of their neurites and curved synapse paths
 * that carry a pulse from each spiking presynaptic cell, inside a glass neuropil volume over a lit stage. Every
 * live channel reads one small per-cell state texture, so an update writes 124 texels instead of thousands of vertex
 * colours. All geometry is authored here (src/fly/data/NOTICE.md).
 */
export interface BrainSceneInput {
  /** Cell body positions, one per simulated cell, already in view space. */
  somata: THREE.Vector3[];
  /** Per cell, its skeleton samples in order (view space). */
  neurites: THREE.Vector3[][];
  /** Surrounding anatomy samples (view space). */
  context: THREE.Vector3[];
  /** 0 for inhibitory mAL cells, 1 for P1-related pC1 cells. */
  groups: Uint8Array;
  connections: readonly { from: number; to: number }[];
  /** Connection count per cell, which sizes its body. */
  degree: Uint16Array;
  /** Gaps longer than this between consecutive skeleton samples are branch jumps, not fibres. */
  breakDistance: number;
}

const MAL = new THREE.Color("#93afe1"),
  PC1 = new THREE.Color("#e9bb6c");

const STATE_GLSL = /* glsl */ `
uniform sampler2D cellState;
uniform float cellCount;
uniform vec3 colorMAL;
uniform vec3 colorPC1;
uniform float flareGain;
vec4 cellAt(float i) { return texture2D(cellState, vec2((i + 0.5) / cellCount, 0.5)); }
`;

/**
 * Pure light: adds premultiplied colour and leaves alpha alone. Plain additive blending also accumulates alpha, which on
 * this transparent canvas turns dense fibre bundles dark against the panel behind.
 */
const glow = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
} as const;

export function createBrainScene(input: BrainSceneInput) {
  const count = input.somata.length;
  const group = new THREE.Group();
  // R burst, G membrane voltage (rest..threshold), B spike age (0 just fired .. 1 long ago), A selected.
  const state = new Uint8Array(count * 4);
  const stateTexture = new THREE.DataTexture(state, count, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  stateTexture.magFilter = stateTexture.minFilter = THREE.NearestFilter;
  stateTexture.needsUpdate = true;
  const shared = {
    cellState: { value: stateTexture },
    cellCount: { value: count },
    colorMAL: { value: MAL },
    colorPC1: { value: PC1 },
    pointScale: { value: 400 },
    // How much one spike may add: 1 with a few cells firing, falling as more fire so the sum never saturates.
    flareGain: { value: 1 },
  };
  const disposables: { dispose(): void }[] = [stateTexture];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  const bounds = new THREE.Box3().setFromPoints(input.neurites.flat());
  const size = bounds.getSize(new THREE.Vector3()), mid = bounds.getCenter(new THREE.Vector3());
  const floorY = bounds.min.y - 0.32;
  const stageRadius = Math.max(size.x, size.z) * 0.78;

  // ---- Stage: a lit turntable under the circuit, with light pooling under firing cells ---------------------------------
  const stage = new THREE.Mesh(
    keep(new THREE.CircleGeometry(stageRadius, 96).rotateX(-Math.PI / 2)),
    keep(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { radius: { value: stageRadius } },
      vertexShader: /* glsl */ `
        varying vec2 vPos;
        void main() { vPos = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float radius;
        varying vec2 vPos;
        void main() {
          float r = length(vPos) / radius;
          float a = atan(vPos.y, vPos.x);
          float ringW = fwidth(r * 9.0);
          float rings = 1.0 - smoothstep(0.0, ringW * 1.4, abs(fract(r * 9.0 + 0.5) - 0.5));
          float spokeW = fwidth(a * 12.0 / 3.14159);
          float spokes = (1.0 - smoothstep(0.0, spokeW * 1.4, abs(fract(a * 12.0 / 3.14159 + 0.5) - 0.5))) * step(0.22, r);
          float rim = smoothstep(0.93, 0.95, r) * (1.0 - smoothstep(0.97, 1.0, r));
          float fade = 1.0 - smoothstep(0.55, 1.0, r);
          float disc = 0.16 * (1.0 - smoothstep(0.0, 1.0, r));
          float alpha = disc + (rings * 0.28 + spokes * 0.14) * fade + rim * 0.5;
          vec3 color = mix(vec3(0.07, 0.16, 0.11), vec3(0.53, 0.91, 0.63), clamp(rings * fade + rim, 0.0, 1.0));
          gl_FragColor = vec4(color, alpha * 0.55);
        }`,
    })),
  );
  stage.position.set(mid.x, floorY, mid.z);
  stage.renderOrder = -2;
  group.add(stage);

  const soft = /* glsl */ `
    float softDisc() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = dot(p, p); return d > 1.0 ? 0.0 : exp(-d * 3.2); }`;
  const pools = new THREE.Points(
    keep(new THREE.BufferGeometry()
      .setFromPoints(input.somata.map((p) => new THREE.Vector3(p.x, floorY + 0.004, p.z)))
      .setAttribute("cell", new THREE.Float32BufferAttribute(Float32Array.from({ length: count }, (_, i) => i), 1))
      .setAttribute("kind", new THREE.Float32BufferAttribute(Float32Array.from(input.groups), 1))),
    keep(new THREE.ShaderMaterial({
      ...glow,
      uniforms: shared,
      vertexShader: /* glsl */ `${STATE_GLSL}
        uniform float pointScale;
        attribute float cell; attribute float kind;
        varying vec3 vColor;
        void main() {
          vec4 s = cellAt(cell);
          vColor = mix(colorMAL, colorPC1, kind) * (0.025 + s.r * flareGain * 0.16 + s.a * 0.12);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = (0.2 + s.r * flareGain * 0.12) * pointScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `${soft}
        varying vec3 vColor;
        void main() { float a = softDisc(); if (a < 0.01) discard; gl_FragColor = vec4(vColor * a, 0.0); }`,
    })),
  );
  pools.renderOrder = -1;
  group.add(pools);

  // ---- Neuropil volume: a fresnel glass shell round the anatomy, filled with soft context dust ------------------------
  const contextBox = new THREE.Box3().setFromPoints(input.context);
  const contextSize = contextBox.getSize(new THREE.Vector3()), contextMid = contextBox.getCenter(new THREE.Vector3());
  const shell = new THREE.Mesh(
    keep(new THREE.SphereGeometry(1, 64, 40)),
    keep(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vNormal; varying vec3 vView; varying float vY;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          vY = position.y;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vNormal; varying vec3 vView; varying float vY;
        void main() {
          float f = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 3.0);
          float floorFade = smoothstep(-1.0, -0.2, vY);
          float alpha = (f * 0.2 + 0.01) * floorFade;
          gl_FragColor = vec4(mix(vec3(0.42, 0.66, 0.56), vec3(0.85, 0.95, 0.8), f), alpha);
        }`,
    })),
  );
  shell.scale.copy(contextSize).multiplyScalar(0.54);
  shell.position.copy(contextMid);
  shell.renderOrder = 1;
  group.add(shell);

  const dust = new THREE.Points(
    keep(new THREE.BufferGeometry().setFromPoints(input.context)),
    keep(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: shared,
      vertexShader: /* glsl */ `
        uniform float pointScale;
        varying float vFade;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = max(1.0, 0.016 * pointScale / -mv.z);
          vFade = clamp(1.6 - (-mv.z) * 0.18, 0.35, 1.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `${soft}
        varying float vFade;
        void main() { float a = softDisc() * 0.34 * vFade; if (a < 0.01) discard; gl_FragColor = vec4(0.47, 0.62, 0.6, a); }`,
    })),
  );
  dust.renderOrder = 2;
  group.add(dust);

  // ---- Synapse paths: arcs from each presynaptic cell; a pulse runs along every arc when its cell fires --------------
  const SEG = 10;
  const arcPositions = new Float32Array(input.connections.length * SEG * 2 * 3);
  const arcCell = new Float32Array(input.connections.length * SEG * 2);
  const arcT = new Float32Array(input.connections.length * SEG * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), ctrl = new THREE.Vector3(), p = new THREE.Vector3();
  const curve = new THREE.QuadraticBezierCurve3(a, ctrl, b);
  let w = 0;
  input.connections.forEach((e, k) => {
    a.copy(input.somata[e.from]!);
    b.copy(input.somata[e.to]!);
    // Lift each arc above the chord, leaning by edge so parallel paths fan apart.
    const len = a.distanceTo(b);
    ctrl.copy(a).add(b).multiplyScalar(0.5);
    ctrl.y += 0.12 + len * 0.35;
    ctrl.x += Math.sin(k * 2.399) * len * 0.12;
    ctrl.z += Math.cos(k * 2.399) * len * 0.12;
    for (let s = 0; s < SEG; s++)
      for (const t of [s / SEG, (s + 1) / SEG]) {
        curve.getPoint(t, p);
        p.toArray(arcPositions, w * 3);
        arcCell[w] = e.from;
        arcT[w] = t;
        w++;
      }
  });
  const arcs = new THREE.LineSegments(
    keep(new THREE.BufferGeometry()
      .setAttribute("position", new THREE.BufferAttribute(arcPositions, 3))
      .setAttribute("cell", new THREE.BufferAttribute(arcCell, 1))
      .setAttribute("along", new THREE.BufferAttribute(arcT, 1))),
    keep(new THREE.ShaderMaterial({
      ...glow,
      uniforms: shared,
      vertexShader: /* glsl */ `${STATE_GLSL}
        attribute float cell; attribute float along;
        varying float vAlong; varying vec4 vState;
        void main() {
          vState = cellAt(cell);
          vAlong = along;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `${STATE_GLSL}
        varying float vAlong; varying vec4 vState;
        void main() {
          // The pulse front travels 0..1 along the arc over the first part of the spike age.
          float front = vState.b * 2.2;
          float pulse = exp(-pow((vAlong - front) * 9.0, 2.0)) * step(vState.b, 0.55) * flareGain;
          float glow = 0.005 + pulse * 0.14 + vState.a * (0.1 + pulse * 0.2);
          gl_FragColor = vec4(mix(colorMAL, vec3(1.0), pulse * 0.3) * glow, 0.0);
        }`,
    })),
  );
  arcs.renderOrder = 3;
  group.add(arcs);

  // ---- Neurites: line skeletons coloured by their cell's live state ---------------------------------------------------
  let segments = 0;
  for (const cell of input.neurites)
    for (let i = 0; i + 1 < cell.length; i++) if (cell[i]!.distanceTo(cell[i + 1]!) <= input.breakDistance) segments++;
  const fiberPos = new Float32Array(segments * 6), fiberCell = new Float32Array(segments * 2), fiberKind = new Float32Array(segments * 2);
  let f = 0;
  input.neurites.forEach((cell, c) => {
    for (let i = 0; i + 1 < cell.length; i++) {
      if (cell[i]!.distanceTo(cell[i + 1]!) > input.breakDistance) continue;
      cell[i]!.toArray(fiberPos, f * 3);
      cell[i + 1]!.toArray(fiberPos, f * 3 + 3);
      fiberCell[f] = fiberCell[f + 1] = c;
      fiberKind[f] = fiberKind[f + 1] = input.groups[c]!;
      f += 2;
    }
  });
  const fibers = new THREE.LineSegments(
    keep(new THREE.BufferGeometry()
      .setAttribute("position", new THREE.BufferAttribute(fiberPos, 3))
      .setAttribute("cell", new THREE.BufferAttribute(fiberCell, 1))
      .setAttribute("kind", new THREE.BufferAttribute(fiberKind, 1))),
    keep(new THREE.ShaderMaterial({
      ...glow,
      uniforms: shared,
      vertexShader: /* glsl */ `${STATE_GLSL}
        attribute float cell; attribute float kind;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vec4 s = cellAt(cell);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float depth = clamp(1.25 - (-mv.z) * 0.07, 0.55, 1.0);
          // Linear in activity: resting fibres stay a faint skeleton, a spike adds a bounded flare and the
          // followed cell keeps a steady lift of its own, so dense bundles cannot sum to white.
          float level = 0.022 + s.g * 0.008 + s.r * flareGain * 0.05 + s.a * 0.16;
          vColor = mix(colorMAL, colorPC1, kind) * level * depth;
          vAlpha = 1.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor; varying float vAlpha;
        void main() { gl_FragColor = vec4(vColor * vAlpha, 0.0); }`,
    })),
  );
  fibers.renderOrder = 4;
  group.add(fibers);

  // ---- Cell bodies: shaded, sized by degree, swelling and glowing on each spike -------------------------------------
  const bodyGeo = keep(new THREE.IcosahedronGeometry(1, 2));
  const bodies = new THREE.InstancedMesh(
    bodyGeo,
    keep(new THREE.ShaderMaterial({
      uniforms: shared,
      vertexShader: /* glsl */ `${STATE_GLSL}
        attribute float cell; attribute float kind;
        varying vec3 vNormal; varying vec3 vView; varying vec3 vColor; varying vec4 vState;
        void main() {
          vState = cellAt(cell);
          vColor = mix(colorMAL, colorPC1, kind);
          vec3 pos = position * (1.0 + vState.r * 0.4 + vState.a * 0.25);
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
          vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float flareGain;
        varying vec3 vNormal; varying vec3 vView; varying vec3 vColor; varying vec4 vState;
        void main() {
          vec3 n = normalize(vNormal);
          float key = max(dot(n, normalize(vec3(-0.4, 0.8, 0.6))), 0.0);
          float rim = pow(1.0 - max(dot(n, normalize(vView)), 0.0), 2.2);
          float voltage = vState.g, burst = vState.r;
          float flare = burst * mix(0.35, 1.0, flareGain);
          vec3 base = vColor * (0.12 + key * 0.3 + voltage * 0.06);
          vec3 color = base + vColor * rim * 0.22 + mix(vColor, vec3(1.0), 0.2) * flare * 0.75;
          color += vec3(0.95, 0.86, 0.55) * vState.a * (0.25 + rim * 0.9);
          gl_FragColor = vec4(color, 1.0);
        }`,
    })),
    count,
  );
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const r = 0.02 + Math.min(1, input.degree[i]! / 40) * 0.022;
    matrix.makeScale(r, r, r).setPosition(input.somata[i]!);
    bodies.setMatrixAt(i, matrix);
  }
  bodyGeo.setAttribute("cell", new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => i), 1));
  bodyGeo.setAttribute("kind", new THREE.InstancedBufferAttribute(Float32Array.from(input.groups), 1));
  bodies.computeBoundingSphere();
  group.add(bodies);
  // Picking proxy: the same positions as points, never drawn.
  const pick = new THREE.Points(keep(new THREE.BufferGeometry().setFromPoints(input.somata)), keep(new THREE.PointsMaterial()));
  pick.visible = false;
  group.add(pick);

  // ---- Selection: a camera-facing brass reticle, a drop line and a ring where it meets the stage ----------------------
  const reticleMat = keep(new THREE.MeshBasicMaterial({ color: "#e9d69d", transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
  const reticleParts: THREE.BufferGeometry[] = [new THREE.RingGeometry(0.07, 0.078, 48)];
  for (let k = 0; k < 4; k++) {
    const ang = (k * Math.PI) / 2;
    reticleParts.push(new THREE.PlaneGeometry(0.006, 0.032).rotateZ(ang + Math.PI / 2).translate(Math.cos(ang) * 0.094, Math.sin(ang) * 0.094, 0));
  }
  const reticleGeo = keep(mergeGeometries(reticleParts.map((g) => g.toNonIndexed()))!);
  reticleParts.forEach((g) => g.dispose());
  const reticle = new THREE.Mesh(reticleGeo, reticleMat);
  reticle.renderOrder = 10;
  group.add(reticle);
  const dropGeo = keep(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]));
  const drop = new THREE.Line(dropGeo, keep(new THREE.LineDashedMaterial({ color: "#e9d69d", dashSize: 0.025, gapSize: 0.02, transparent: true, opacity: 0.55, depthWrite: false })));
  group.add(drop);
  const foot = new THREE.Mesh(keep(new THREE.RingGeometry(0.05, 0.062, 40).rotateX(-Math.PI / 2)), reticleMat);
  group.add(foot);

  const invGroup = new THREE.Quaternion();
  return {
    group,
    pick,
    stage,
    /** Write one cell's live channels (each 0..1); call `commit` once after all cells. */
    setCell(i: number, burst: number, voltage: number, age: number, selected: boolean) {
      state[i * 4] = Math.round(Math.max(0, Math.min(1, burst)) * 255);
      state[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, voltage)) * 255);
      state[i * 4 + 2] = Math.round(Math.max(0, Math.min(1, age)) * 255);
      state[i * 4 + 3] = selected ? 255 : 0;
    },
    commit() {
      stateTexture.needsUpdate = true;
    },
    /** Scale every spike's flare (0..1); the view lowers it as more of the population fires at once. */
    setFlareGain(gain: number) {
      shared.flareGain.value = gain;
    },
    select(i: number, visible: boolean) {
      const at = input.somata[i]!;
      reticle.visible = drop.visible = foot.visible = visible;
      reticle.position.copy(at);
      foot.position.set(at.x, floorY + 0.006, at.z);
      const pos = dropGeo.attributes.position as THREE.BufferAttribute;
      pos.setXYZ(0, at.x, at.y, at.z);
      pos.setXYZ(1, at.x, floorY, at.z);
      pos.needsUpdate = true;
      dropGeo.computeBoundingSphere();
      drop.computeLineDistances();
    },
    setContextVisible(visible: boolean) {
      dust.visible = shell.visible = visible;
    },
    /** Points are sized in world units; this converts them for the drawing buffer's height. */
    resize(bufferHeight: number, fov: number) {
      shared.pointScale.value = bufferHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
    },
    /** Keep the reticle facing the camera whatever the circuit's rotation. */
    beforeRender(camera: THREE.Camera) {
      invGroup.copy(group.quaternion).invert();
      reticle.quaternion.copy(invGroup).multiply(camera.quaternion);
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
