import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Tiang lampu tali di halaman depan.
 *
 * Dua tiang besi hitam ramping setinggi 2,75 m berdiri di sisi barat dan sisi
 * timur area duduk, lalu kabel lampu kuning melengkung (sag 55 cm) melintang
 * di atas meja. Di kabel digantung 13 bohlam kecil yang menyala hangat dan
 * lebih terang saat malam. Tiang dipatok di tempat (tidak bisa diseret).
 */

export const POST_SPOTS = [
  { x: -9.55, z: -3.0 }, // sisi barat area duduk
  { x: -3.45, z: -3.0 }, // sisi timur, dekat kios
];

const POST_H = 2.75; // tinggi tiang
const SAG = 0.55; // lengkung kabel di tengah
const BULB_COUNT = 13;
const BULB_DROP = 0.1; // panjang kawat gantung tiap bohlam
const CABLE_MID = POST_H - 0.09; // tinggi titik gantung di ujung tiang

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

/** Kabel lampu kuning + bohlam gantung di antara kedua tiang. */
function buildCable(mats) {
  const g = new THREE.Group();
  g.name = 'string-lights';

  const [a, b] = POST_SPOTS;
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

  const cableMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1a, roughness: 0.72 });
  const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.011, 5, false), cableMat);
  cable.castShadow = true;
  g.add(cable);

  // bohlam kuning: satu material berpendar, digambar sebagai instanced mesh
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffcf72,
    emissive: 0xffb43c,
    emissiveIntensity: 0.9,
    roughness: 0.42,
    metalness: 0,
  });
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.038, 10, 8), bulbMat, BULB_COUNT);
  bulbs.name = 'bulbs';
  bulbs.castShadow = false;

  const wires = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < BULB_COUNT; i++) {
    const t = (i + 0.5) / BULB_COUNT;
    const p = curve.getPoint(t);

    const wire = new THREE.CylinderGeometry(0.005, 0.005, BULB_DROP, 5);
    wire.translate(p.x, p.y - BULB_DROP / 2, p.z);
    wires.push(wire);

    dummy.position.set(p.x, p.y - BULB_DROP - 0.02, p.z);
    dummy.scale.set(1, 1.25, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
  }
  bulbs.instanceMatrix.needsUpdate = true;
  g.add(bulbs);

  const wireMesh = new THREE.Mesh(mergeGeometries(wires, false), cableMat);
  wires.forEach((w) => w.dispose());
  g.add(wireMesh);

  g.userData.bulbMat = bulbMat;
  return g;
}

/**
 * Tiang + kabel lampu siap pakai. `setNight(0..1)` menaikkan nyala bohlam
 * saat senja dan malam.
 */
export function createStringLights(mats) {
  const group = new THREE.Group();
  group.name = 'string-lights-poles';

  for (const spot of POST_SPOTS) group.add(buildPost(mats, spot));
  const cable = buildCable(mats);
  group.add(cable);

  const bulbMat = cable.userData.bulbMat;
  function setNight(night) {
    bulbMat.emissiveIntensity = 0.55 + 1.3 * Math.max(0, Math.min(1, night));
  }

  return { group, setNight };
}
