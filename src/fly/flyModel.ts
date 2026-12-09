import * as THREE from "three";

/**
 * CoTFly's procedural fruit fly in its tanker helmet: body, compound eyes, wings, six legs and headset. The cockpit
 * specimen (specimen.ts) poses it on the trackball; the card scene (tools/cotfly-card) perches it on a tank. Original,
 * authored geometry; no upstream fly mesh is copied (src/fly/data/NOTICE.md). One unit is about one body width.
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
}
const axis = new THREE.Vector3(0, 1, 0), scratch = new THREE.Vector3();
/** Stretch a unit rod between two points (legs are re-posed each frame). */
export function setRod(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3): void {
  scratch.copy(b).sub(a);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.scale.y = scratch.length();
  mesh.quaternion.setFromUnitVectors(axis, scratch.normalize());
}
const mat = (color: number, roughness = 0.65, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
function ellipsoid(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number,
  sx: number, sy: number, sz: number, detail = 28) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, detail, 18), material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function rod(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, radius: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.65, radius, 1, 7), material);
  parent.add(mesh);
  setRod(mesh, a, b);
  mesh.castShadow = true;
  return mesh;
}

export function createFlyModel(): FlyModel {
  const chitin = mat(0x55412b, 0.44),
    abdomenMat = mat(0x917643, 0.58),
    stripe = mat(0x352d20),
    legMat = mat(0x6b522d, 0.5);
  const eyeMat = mat(0x9d271a, 0.38),
    black = mat(0x252b22, 0.6);
  const matrix = new THREE.Matrix4();
  const fly = new THREE.Group();
  ellipsoid(fly, chitin, 0, 0, 0, 0.32, 0.31, 0.49);
  const abdomen = ellipsoid(fly, abdomenMat, 0, -0.04, -0.65, 0.36, 0.29, 0.61);
  abdomen.rotation.x = 0.15;
  for (let i = 0; i < 5; i++) {
    const z = -0.34 - i * 0.19,
      w = 0.35 * Math.sqrt(Math.max(0.08, 1 - ((z + 0.63) / 0.64) ** 2));
    const band = ellipsoid(
      fly,
      stripe,
      0,
      -0.04,
      z,
      w,
      0.285 * (w / 0.36),
      0.052,
    );
    band.rotation.x = 0.15;
  }
  ellipsoid(fly, chitin, 0, 0.08, 0.52, 0.33, 0.26, 0.24);
  for (const sideSign of [-1, 1]) {
    ellipsoid(fly, eyeMat, sideSign * 0.243, 0.12, 0.59, 0.18, 0.235, 0.2);
    // Dense facets read as compound eyes, rather than smooth cartoon eyeballs.
    const facets = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.012, 5, 4),
      mat(0xb84528, 0.5),
      80,
    );
    for (let i = 0; i < 80; i++) {
      const y = 1 - (i / 79) * 2,
        r = Math.sqrt(1 - y * y),
        p = i * 2.399963;
      matrix.makeTranslation(
        sideSign * 0.243 + Math.cos(p) * r * 0.181,
        0.12 + y * 0.237,
        0.59 + Math.sin(p) * r * 0.202,
      );
      facets.setMatrixAt(i, matrix);
    }
    fly.add(facets);
    ellipsoid(fly, legMat, sideSign * 0.085, 0.11, 0.765, 0.045, 0.055, 0.09);
    rod(
      fly,
      new THREE.Vector3(sideSign * 0.085, 0.15, 0.77),
      new THREE.Vector3(sideSign * 0.19, 0.33, 0.89),
      0.007,
      black,
    );
    ellipsoid(fly, legMat, sideSign * 0.3, -0.02, -0.29, 0.045, 0.045, 0.06);
  }
  rod(
    fly,
    new THREE.Vector3(0, -0.02, 0.68),
    new THREE.Vector3(0, -0.18, 0.86),
    0.04,
    legMat,
  );
  // Fine thoracic bristles, authored deterministically.
  for (let i = 0; i < 58; i++) {
    const p = i * 2.3999,
      z = Math.sin(i * 1.9) * 0.37,
      x = Math.cos(p) * 0.27,
      y = Math.abs(Math.sin(p)) * 0.28;
    const a = new THREE.Vector3(x, y, z),
      b = new THREE.Vector3(x * 1.19, y + 0.09, z + 0.02);
    rod(fly, a, b, 0.0035, black);
  }
  const wings: THREE.Group[] = [];
  const wingMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9e5c7,
    transparent: true,
    opacity: 0.35,
    roughness: 0.25,
    metalness: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const veinMat = new THREE.LineBasicMaterial({
    color: 0x7a8065,
    transparent: true,
    opacity: 0.55,
  });
  for (const sign of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(sign * 0.21, 0.2, -0.06);
    wing.rotation.y = sign * 0.25;
    fly.add(wing);
    wings.push(wing);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(
      sign * 0.36,
      -0.12,
      sign * 0.92,
      -0.89,
      sign * 0.74,
      -1.43,
    );
    shape.bezierCurveTo(sign * 0.58, -1.74, sign * 0.19, -1.22, 0, 0);
    const surface = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), wingMat);
    surface.rotation.x = Math.PI / 2;
    wing.add(surface);
    const points = shape
      .getPoints(38)
      .map((p) => new THREE.Vector3(p.x, 0.004, p.y));
    wing.add(
      new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), veinMat),
    );
    for (let v = 1; v <= 4; v++) {
      const pts = [
        new THREE.Vector3(0, 0.007, 0),
        new THREE.Vector3(sign * (0.12 + v * 0.08), 0.009, -0.6),
        new THREE.Vector3(sign * (0.28 + v * 0.1), 0.007, -1.34 + v * 0.075),
      ];
      wing.add(
        new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), veinMat),
      );
    }
    for (let v = 0; v < 3; v++) {
      const z = -0.55 - v * 0.24;
      wing.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(sign * 0.15, 0.009, z),
            new THREE.Vector3(sign * 0.6, 0.009, z - 0.11),
          ]),
          veinMat,
        ),
      );
    }
  }
  const legs: FlyLeg[] = [];
  for (const sign of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const hip = new THREE.Vector3(sign * 0.23, -0.07, 0.32 - i * 0.32),
        knee = new THREE.Vector3(sign * 0.66, -0.22, 0.55 - i * 0.55),
        toe = new THREE.Vector3(sign * 0.89, -0.62, 0.8 - i * 0.72),
        tip = toe.clone().add(new THREE.Vector3(sign * 0.13, -0.03, 0.1));
      legs.push({
        side: sign,
        index: i,
        upper: rod(fly, hip, knee, 0.025, legMat),
        lower: rod(fly, knee, toe, 0.016, legMat),
        foot: rod(fly, toe, tip, 0.009, black),
        hip,
        knee,
        toe,
        tip,
      });
      ellipsoid(fly, chitin, hip.x, hip.y, hip.z, 0.04, 0.04, 0.04);
    }
  // A miniature tanker's helmet with headset, rim and microphone.
  const helmetMat = mat(0x3d4b32, 0.73);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.37, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    helmetMat,
  );
  helmet.position.set(0, 0.34, 0.5);
  helmet.scale.set(1, 0.7, 0.92);
  helmet.castShadow = true;
  fly.add(helmet);
  const brim = new THREE.Mesh(
    new THREE.TorusGeometry(0.367, 0.022, 8, 40),
    helmetMat,
  );
  brim.rotation.x = Math.PI / 2;
  brim.position.set(0, 0.34, 0.5);
  brim.scale.y = 0.92;
  fly.add(brim);
  for (const sign of [-1, 1])
    ellipsoid(fly, black, sign * 0.345, 0.12, 0.47, 0.055, 0.115, 0.11);
  rod(
    fly,
    new THREE.Vector3(0.35, 0.06, 0.47),
    new THREE.Vector3(0.24, -0.09, 0.83),
    0.012,
    black,
  );
  ellipsoid(fly, black, 0.24, -0.09, 0.83, 0.033, 0.025, 0.04);
  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.055, 0.012),
    mat(0xd4ab57),
  );
  badge.position.set(0, 0.45, 0.79);
  fly.add(badge);
  return { root: fly, wings, legs, helmet };
}
