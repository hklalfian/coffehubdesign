import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Seating outdoor bergaya camping (mengikuti referensi foto): meja lipat
 * persegi panjang dengan papan aluminium hitam berjajar, rangka hitam tipis
 * dan rel abu-abu di tepinya, plus kursi lipat kain hijau berkaki X dan
 * sandaran tangan.
 *
 * Tiap "pair" = 1 meja + 4 kursi (2 di tiap sisi panjang). 4 pair di halaman
 * depan (sisi S6, keluar -x) dan 6 pair di belakang kios (sisi S5, z = -5,5).
 */

/** Satu "pair" muat dalam ±0,95 × ±0,7 m; jarak antar pair ≥ 2,7 m. */
const PAIRS = [
  // --- halaman depan: satu baris menghadap fasad S6
  { x: -4.9, z: 1.2, rot: 0.06 },
  { x: -4.9, z: -1.5, rot: -0.04 },
  { x: -4.9, z: -4.2, rot: 0.09 },
  { x: -4.9, z: -6.9, rot: -0.02 },
  // --- belakang kios: dua baris tiga kolom
  { x: -2.2, z: -7.6, rot: 0.12 },
  { x: 0.75, z: -7.6, rot: -0.08 },
  { x: 3.7, z: -7.6, rot: 0.05 },
  { x: -2.2, z: -10.4, rot: -0.1 },
  { x: 0.75, z: -10.4, rot: 0.07 },
  { x: 3.7, z: -10.4, rot: -0.05 },
];

const MATERIALS = {
  fabric: new THREE.MeshStandardMaterial({
    color: 0x141516, // kain hitam penuh
    roughness: 0.92,
    metalness: 0,
    side: THREE.DoubleSide,
  }),
  frame: new THREE.MeshStandardMaterial({ color: 0x1f2124, roughness: 0.5, metalness: 0.45 }),
  slat: new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.4, metalness: 0.55 }),
  silver: new THREE.MeshStandardMaterial({ color: 0xb6babd, roughness: 0.35, metalness: 0.7 }),
};

const UP = new THREE.Vector3(0, 1, 0);
const AXIS = new THREE.Vector3();
const START = new THREE.Vector3();
const END = new THREE.Vector3();
const EULER = new THREE.Euler();

/** Tabung silinder dari titik a ke b, didorong ke daftar geometri. */
function tube(list, ax, ay, az, bx, by, bz, r, seg = 8) {
  START.set(ax, ay, az);
  END.set(bx, by, bz);
  AXIS.subVectors(END, START);
  const len = AXIS.length();
  if (len < 0.01) return;
  const geo = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
  geo.translate(0, len / 2, 0);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, AXIS.normalize()));
  geo.translate(START.x, START.y, START.z);
  list.push(geo);
}

/** Balok dengan posisi & rotasi (radian) lokal. */
function box(list, w, h, d, px, py, pz, rx = 0, ry = 0, rz = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  EULER.set(rx, ry, rz);
  const m = new THREE.Matrix4().makeRotationFromEuler(EULER);
  m.setPosition(px, py, pz);
  geo.applyMatrix4(m);
  list.push(geo);
}

/** Kain (bidang dua sisi) dengan posisi/rotasi/ukuran langsung. */
function cloth(list, w, h, px, py, pz, rx) {
  const geo = new THREE.PlaneGeometry(w, h);
  geo.applyMatrix4(new THREE.Matrix4().makeRotationX(rx));
  geo.translate(px, py, pz);
  list.push(geo);
}

/* --------------------------------------------------------------- kursi */

/**
 * Kursi lipat camping (referensi): kaki X menyilang di tiap sisi, dudukan &
 * sandaran kain hijau, sandaran tangan, rangka hitam. Menghadap +z.
 */
function makeChairGeoms() {
  const metal = [];
  const fabric = [];
  const halfW = 0.23;
  const seatY = 0.42;

  for (const s of [-1, 1]) {
    const x = s * halfW;
    // kaki menyilang (X) kiri & kanan
    tube(metal, x * 0.88, 0.0, 0.27, x, seatY, -0.25, 0.013);
    tube(metal, x * 0.88, 0.0, -0.27, x, seatY, 0.25, 0.013);
    // rel dudukan
    tube(metal, x, seatY, 0.25, x, seatY, -0.25, 0.013);
    // penyangga sandaran
    tube(metal, x, seatY, -0.25, x, 0.86, -0.35, 0.013);
    // sandaran tangan + penopang depan
    tube(metal, x * 1.12, 0.6, 0.2, x * 1.12, 0.6, -0.26, 0.014);
    tube(metal, x * 1.12, 0.6, 0.2, x, seatY, 0.22, 0.012);
  }
  // palang atas sandaran + rel depan/belakang dudukan
  tube(metal, -halfW, 0.86, -0.35, halfW, 0.86, -0.35, 0.014);
  tube(metal, -halfW, seatY, 0.25, halfW, seatY, 0.25, 0.013);
  tube(metal, -halfW, seatY, -0.25, halfW, seatY, -0.25, 0.013);

  // dudukan kain
  cloth(fabric, 0.46, 0.48, 0, seatY, 0, -Math.PI / 2);
  // sandaran kain (miring ke belakang)
  cloth(fabric, 0.46, 0.44, 0, 0.63, -0.3, -0.18);

  return {
    metal: mergeGeometries(metal, false),
    fabric: mergeGeometries(fabric, false),
  };
}

/* ---------------------------------------------------------------- meja */

/**
 * Meja lipat persegi panjang: papan aluminium hitam berjajar di atas rangka
 * hitam tipis dengan rel tepi abu-abu. Panjang 1,10 m, lebar 0,60 m, tinggi 0,70 m.
 */
function makeTableGeoms() {
  const slats = [];
  const frame = [];
  const silver = [];
  const topY = 0.7;
  const halfL = 0.55; // arah z (panjang)
  const halfW = 0.3; // arah x (lebar)

  // papan aluminium: strip memanjang, celah tipis antar papan
  const slatCount = 12;
  const slatW = 0.045;
  const pitch = 0.05;
  for (let i = 0; i < slatCount; i++) {
    const x = -(slatCount - 1) / 2 * pitch + i * pitch;
    box(slats, slatW, 0.018, halfL * 2, x, topY, 0);
  }
  // rel tepi abu-abu di sisi panjang & ujung pendek
  for (const s of [-1, 1]) {
    box(silver, 0.018, 0.022, halfL * 2 + 0.02, s * (halfW + 0.006), topY, 0);
    box(silver, halfW * 2 + 0.04, 0.022, 0.028, 0, topY, s * halfL);
  }

  // rangka bawah meja
  for (const s of [-1, 1]) {
    tube(frame, s * 0.24, topY - 0.02, -halfL + 0.02, s * 0.24, topY - 0.02, halfL - 0.02, 0.014);
  }
  // kaki menyilang (X) di tiap ujung meja
  for (const s of [-1, 1]) {
    const z = s * (halfL - 0.04);
    tube(frame, -0.26, topY - 0.02, z, 0.34, 0.02, z, 0.015);
    tube(frame, 0.26, topY - 0.02, z, -0.34, 0.02, z, 0.015);
  }

  return {
    slats: mergeGeometries(slats, false),
    frame: mergeGeometries(frame, false),
    silver: mergeGeometries(silver, false),
  };
}

/* --------------------------------------------------------------- modul */

export function createCampingArea() {
  const group = new THREE.Group();
  group.name = 'camping';

  const chair = makeChairGeoms();
  const table = makeTableGeoms();

  PAIRS.forEach((pair) => {
    const seat = new THREE.Group();
    seat.position.set(pair.x, 0, pair.z);
    seat.rotation.y = pair.rot;

    const tableParts = [
      [table.frame, MATERIALS.frame],
      [table.slats, MATERIALS.slat],
      [table.silver, MATERIALS.silver],
    ];
    for (const [geo, mat] of tableParts) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      seat.add(mesh);
    }

    // 4 kursi: dua di tiap sisi panjang meja, menghadap meja
    const spots = [
      { x: 0.62, z: -0.3, rotY: -Math.PI / 2 },
      { x: 0.62, z: 0.3, rotY: -Math.PI / 2 },
      { x: -0.62, z: -0.3, rotY: Math.PI / 2 },
      { x: -0.62, z: 0.3, rotY: Math.PI / 2 },
    ];
    for (const spot of spots) {
      const chairGroup = new THREE.Group();
      chairGroup.position.set(spot.x, 0, spot.z);
      chairGroup.rotation.y = spot.rotY;

      const frameMesh = new THREE.Mesh(chair.metal, MATERIALS.frame);
      const fabricMesh = new THREE.Mesh(chair.fabric, MATERIALS.fabric);
      for (const m of [frameMesh, fabricMesh]) {
        m.castShadow = true;
        m.receiveShadow = true;
        chairGroup.add(m);
      }
      seat.add(chairGroup);
    }

    group.add(seat);
  });

  return group;
}
