import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Tiang lampu tali + kabel lampu kuning di seluruh area duduk.
 *
 * Tujuh tiang besi hitam ramping setinggi 2,75 m menopang empat bentang kabel:
 * dua di area duduk depan, dua di area duduk belakang. Kabel melengkung 55 cm
 * dan digantungi bohlam kecil. Siang hari bohlam putih dan tidak menyala;
 * malam hari bohlam berpijar hangat dan lampu titik di sepanjang kabel
 * menerangi meja. Tiang dipatok di tempat (tidak bisa diseret).
 */

export const POST_SPOTS = [
  { x: -9.55, z: -2.9 }, // barat, depan
  { x: -3.45, z: -2.9 }, // timur, depan (dekat kios)
  { x: 3.3, z: -2.9 }, // barat, sayap timur
  { x: 13.0, z: -2.9 }, // timur, sayap timur
  { x: -9.9, z: -8.2 }, // barat, belakang
  { x: 0.35, z: -8.2 }, // tengah, belakang (dua bentang bertumpu di sini)
  { x: 13.2, z: -8.2 }, // timur, belakang
];

/** Bentang kabel: pasangan indeks POST_SPOTS. */
const CABLES = [
  [0, 1],
  [2, 3],
  [4, 5],
  [5, 6],
];

const POST_H = 2.75; // tinggi tiang
const SAG = 0.55; // lengkung kabel di tengah
const CABLE_MID = POST_H - 0.09; // tinggi titik gantung di ujung tiang
const BULB_DROP = 0.1; // panjang kawat gantung tiap bohlam
const BULB_GAP = 0.44; // jarak antar bohlam di kabel

/** Satu tiang: alas beton, batang meruncing, kerah, dan cincin gantung. */
function buildPost(mats, spot) {
  const g = new THREE.Group();
  g.name = 'light-post';
  g.position.set(spot.x, 0, spot.z);
  g.userData.kind = 'post';

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.06, 18), mats.plinth);
  base.position.y = 0.03;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.05, POST_H, 14), mats.holo);
  post.position.y = POST_H / 2;
  post.castShadow = true;
  post.receiveShadow = true;
  g.add(post);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.05, 14), mats.holo);
  collar.position.y = POST_H - 0.02;
  collar.castShadow = true;
  g.add(collar);

  // cincin tempat kabel lewat: lubang cincin mendatar
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.011, 8, 18), mats.holo);
  ring.position.y = CABLE_MID;
  ring.rotation.x = Math.PI / 2;
  ring.castShadow = true;
  g.add(ring);

  return g;
}

/**
 * Satu bentang kabel: kabel melengkung, bohlam gantung, dan lampu titik untuk
 * menerangi meja di bawahnya. Semua bentang memakai satu material bohlam,
 * jadi nyala/matinya diatur sekali untuk seluruh area.
 */
function buildCable({ a, b, cableMat, bulbMat, lights }) {
  const g = new THREE.Group();
  g.name = 'string-lights';

  const len = Math.hypot(b.x - a.x, b.z - a.z);

  const points = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push(
      new THREE.Vector3(
        a.x + (b.x - a.x) * t,
        CABLE_MID - SAG * 4 * t * (1 - t),
        a.z + (b.z - a.z) * t,
      ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);

  const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.011, 5, false), cableMat);
  cable.castShadow = true;
  g.add(cable);

  // bohlam digambar sebagai instanced mesh, satu draw call per bentang
  const count = Math.max(9, Math.round(len / BULB_GAP));
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 10, 8), bulbMat, count);
  bulbs.name = 'bulbs';
  bulbs.castShadow = false;

  const wires = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const p = curve.getPoint(t);

    const wire = new THREE.CylinderGeometry(0.005, 0.005, BULB_DROP, 5);
    wire.translate(p.x, p.y - BULB_DROP / 2, p.z);
    wires.push(wire);

    dummy.position.set(p.x, p.y - BULB_DROP - 0.02, p.z);
    dummy.scale.set(1, 1.25, 1);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
  }
  bulbs.instanceMatrix.needsUpdate = true;
  g.add(bulbs);

  const wireMesh = new THREE.Mesh(mergeGeometries(wires, false), cableMat);
  wires.forEach((w) => w.dispose());
  g.add(wireMesh);

  // lampu titik di sepanjang kabel: cukup untuk menerangi meja, bukan seluruh taman
  const lampCount = Math.max(1, Math.round(len / 7));
  for (let i = 0; i < lampCount; i++) {
    const t = (i + 0.5) / lampCount;
    const p = curve.getPoint(t);
    const light = new THREE.PointLight(0xffc37a, 0, 9, 2);
    light.position.set(p.x, p.y - 0.28, p.z);
    light.castShadow = false;
    g.add(light);
    lights.push(light);
  }

  return g;
}

/**
 * Tiang + kabel lampu siap pakai. `setNight(0..1)`: 0 = siang (bohlam putih,
 * tanpa cahaya), 1 = malam (bohlam kuning berpijar dan area duduk terang).
 */
export function createStringLights(mats) {
  const group = new THREE.Group();
  group.name = 'string-lights-poles';

  for (const spot of POST_SPOTS) group.add(buildPost(mats, spot));

  const cableMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1a, roughness: 0.72 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffb43c,
    emissiveIntensity: 0,
    roughness: 0.42,
    metalness: 0,
  });

  const lights = [];
  for (const [i, j] of CABLES) {
    group.add(
      buildCable({
        a: POST_SPOTS[i],
        b: POST_SPOTS[j],
        cableMat,
        bulbMat,
        lights,
      }),
    );
  }

  const dayColor = new THREE.Color(0xf4f2ec); // putih susu, tanpa pijar
  const nightColor = new THREE.Color(0xffcf72); // kuning hangat saat menyala
  const scratch = new THREE.Color();
  let last = -1;

  function setNight(night) {
    const n = Math.max(0, Math.min(1, night));
    // nilai berubah halus; lewati kerja material kalau hampir sama
    if (Math.abs(n - last) < 0.002) return;
    last = n;
    scratch.copy(dayColor).lerp(nightColor, n);
    bulbMat.color.copy(scratch);
    bulbMat.emissiveIntensity = 1.55 * n;
    for (const light of lights) light.intensity = 9 * n;
  }

  return { group, setNight };
}
