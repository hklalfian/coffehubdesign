import * as THREE from 'three';
import { buildChannelSign } from './sign.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeTreeGroup, makeBushGroup } from './tree.js';
import { POST_SPOTS } from './stringlights.js';

/**
 * Lanskap: rumput, pohon bercabang dengan kartu daun instanced, semak, dan
 * rumpun rumput liar. Penempatan pohon memakai TREE_LAYOUT (susunan hasil
 * penataan di preview, dirapikan per baris); semak & rumput liar memakai RNG
 * deterministik.
 */

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const CENTER = { x: 2.2, z: -2.6 };
const CAMERA_AZ = Math.atan2(0.9, -1.0); // arah kamera perspektif default (x, z): depan S6

/**
 * Jalan raya melintang di depan sisi S1 (dinding berjendela bulat, z = 0).
 * Sumbu jalan sejajar S1 (arah x); tepi aspal 5 m dari dinding S1.
 */
const ROAD = {
  x0: -70,
  x1: 70,
  near: 5.0, // tepi aspal dekat kios, 5 m dari S1
  width: 7.0, // dua lajur + bahu
  median: 1.0, // pembatas jalan (pulau median) di tengah
  curb: 0.16,
  walk: 1.7,
};

const ROAD_CLEAR = {
  z0: ROAD.near - ROAD.walk - ROAD.curb - 0.2,
  z1: ROAD.near + ROAD.width + ROAD.walk + ROAD.curb + 0.2,
};

/**
 * Zona sibuk yang tidak boleh ditanami semak: bangunan + halaman depan (deck,
 * gravel, parkir, wastafel) dan jalur pejalan dari trotoar ke pintu.
 */
const BUSH_BUSY = [
  { x0: -3.6, x1: 4.0, z0: -6.8, z1: 1.4 },
  { x0: -2.9, x1: 1.2, z0: 1.2, z1: 3.4 },
];

/** Titik (x,z) berada di zona sibuk, dengan tambahan radius tajuk semak. */
function inBushBusy(x, z, pad = 0.85) {
  for (const r of BUSH_BUSY) {
    if (x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad) return true;
  }
  return false;
}

/**
 * Garis kedua pohon halaman depan yang diapit dinding beton rendah. Keduanya
 * diletakkan pada z yang sama supaya dinding sejajar jalan raya (sumbu x).
 */
const GARDEN_WALL_Z = 1.245;

/**
 * Susunan pohon tetap (hasil penataan terakhir di preview). Pohon tidak bisa
 * digeser lagi, jadi daftar ini satu-satunya sumber posisinya.
 * `s` = skala, `r` = rotasi Y (radian).
 */
const TREE_LAYOUT = [
  // deret seberang jalan (z = 18,6), jarak antar pohon 4,2 m
  { x: -14.7, z: 18.6, s: 1.01, r: 5.62 },
  { x: -10.5, z: 18.6, s: 1.19, r: 3.05 },
  { x: -6.3, z: 18.6, s: 1.06, r: 3.72 },
  { x: -2.1, z: 18.6, s: 1.17, r: 1.73 },
  { x: 2.1, z: 18.6, s: 1.19, r: 4.02 },
  { x: 6.3, z: 18.6, s: 1.16, r: 4.0 },
  { x: 10.5, z: 18.6, s: 0.99, r: 2.04 },
  { x: 14.7, z: 18.6, s: 1.01, r: 1.19 },
  // rumpun belakang kios (z = -13,5), jarak antar pohon 4,2 m
  { x: -10.516, z: -13.546, s: 1.0, r: 4.78 },
  { x: -5.781, z: -12.8, s: 1.22, r: 1.25 },
  { x: -2.406, z: -13.385, s: 1.24, r: 0.1 },
  { x: 2.1, z: -13.5, s: 0.86, r: 4.04 },
  { x: 6.3, z: -13.5, s: 0.96, r: 2.12 },
  { x: 10.403, z: -13.685, s: 1.21, r: 1.01 },
  // deret sisi timur dan halaman depan
  { x: 7.953, z: 2.071, s: 0.95, r: 0.73 },
  { x: 16.367, z: -13.961, s: 1.21, r: 2.2 },
  { x: 21.13, z: 1.813, s: 1.05, r: 1.86 },
  { x: 15.6, z: 1.8, s: 1.23, r: 2.9 },
  // sepasang pohon di halaman depan, antara kios dan jalan: sejajar jalan
  // (z sama) supaya dinding beton di antaranya lurus mengikuti jalan
  { x: -8.133, z: GARDEN_WALL_Z, s: 1.27, r: 0.31 },
  { x: -0.528, z: GARDEN_WALL_Z, s: 1.25, r: 3.76 },
];

/**
 * Dinding beton rendah (65 cm) di halaman depan: dari pohon yang tepat di
 * samping kios ke pohon di sebelah kirinya, dilihat dari sisi jalan. Ujung
 * dinding berhenti 1 m sebelum tiap batang pohon, jadi tidak menempel.
 */
const GARDEN_WALL = {
  a: { x: -0.528, z: GARDEN_WALL_Z }, // pohon di samping kios (kanan, dari sisi jalan)
  b: { x: -8.133, z: GARDEN_WALL_Z }, // pohon sebelah kirinya
  gapToTree: 1.0, // jarak ujung dinding ke batang pohon
  height: 0.65, // tinggi total termasuk tutup atas
  thickness: 0.16,
  capThickness: 0.06,
  capOverhang: 0.03, // tutup atas sedikit lebih lebar dari badan dinding
};

/**
 * Badan dinding yang sudah dipotong `gapToTree` di kedua ujungnya. Dipakai
 * pembangun dinding sekaligus pengecekan jarak semak dan rumput liar.
 */
function gardenWallSpan() {
  const { a, b, gapToTree } = GARDEN_WALL;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  return {
    x0: a.x + ux * gapToTree,
    z0: a.z + uz * gapToTree,
    x1: b.x - ux * gapToTree,
    z1: b.z - uz * gapToTree,
    length: Math.max(0.2, len - gapToTree * 2),
    cx: (a.x + b.x) / 2,
    cz: (a.z + b.z) / 2,
    rotY: Math.atan2(-uz, ux),
  };
}

/** Jarak titik (x,z) ke badan dinding beton, dipakai semak & rumput liar. */
function distanceToGardenWall(x, z) {
  const { x0, z0, x1, z1 } = gardenWallSpan();
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / len2)) : 0;
  return Math.hypot(x - (x0 + t * dx), z - (z0 + t * dz));
}

function angleDelta(a, b) {
  const d = Math.abs(a - b) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
}

/** Apakah titik (x, z) ada di dalam poligon denah. */
function pointInFootprint(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Jarak terdekat titik ke tepi poligon denah. */
function distanceToFootprint(poly, x, z) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x1, z1] = poly[j];
    const [x2, z2] = poly[i];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / len2)) : 0;
    const px = x1 + t * dx;
    const pz = z1 + t * dz;
    best = Math.min(best, Math.hypot(x - px, z - pz));
  }
  return best;
}

/** Titik berada di dalam tapak, atau terlalu dekat dindingnya. */
function nearFootprint(poly, x, z, margin) {
  if (pointInFootprint(poly, x, z)) return true;
  return distanceToFootprint(poly, x, z) < margin;
}

const dummy = new THREE.Object3D();
const tint = new THREE.Color();

/* --------------------------------------------------------------- modul */

/** Skala UV metrik supaya tile tekstur tidak melar mengikuti panjang jalan. */
function stretchUv(geo, su, sv) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return geo;
}

/**
 * Pulau median di tengah jalan: badan beton berkerb, hamparan tanah,
 * semak rendah, dan tiang lampu jalan berkepala ganda.
 * z0..z1 = lebar median (meter).
 */
function buildMedian(mats, { len, cx, z0, z1 }) {
  const g = new THREE.Group();
  g.name = 'median';
  const w = z1 - z0;
  const cz = (z0 + z1) / 2;
  const soilTop = 0.185;

  // badan beton
  const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.17, w), mats.curb);
  base.position.set(cx, 0.085, cz);
  base.receiveShadow = true;
  base.castShadow = true;
  g.add(base);

  // bibir kerb sedikit lebih tinggi di kedua sisi
  for (const z of [z0 + 0.08, z1 - 0.08]) {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(len, 0.19, 0.16), mats.curb);
    lip.position.set(cx, 0.095, z);
    lip.receiveShadow = true;
    g.add(lip);
  }

  // tanah tanam
  const soil = new THREE.Mesh(new THREE.BoxGeometry(len - 0.2, 0.03, w - 0.36), mats.bark);
  soil.position.set(cx, soilTop - 0.015, cz);
  soil.receiveShadow = true;
  g.add(soil);

  // --- tiang lampu berkepala ganda tiap 15 m
  const lampX = [];
  for (let x = ROAD.x0 + 6; x <= ROAD.x1 - 6; x += 15) lampX.push(x);

  const metalGeos = [];
  const headGeos = [];
  for (const x of lampX) {
    const footing = new THREE.BoxGeometry(0.34, 0.3, 0.34);
    footing.translate(x, 0.32, cz);
    metalGeos.push(footing);

    const pole = new THREE.CylinderGeometry(0.062, 0.09, 4.5, 10);
    pole.translate(x, 2.55, cz);
    metalGeos.push(pole);

    for (const side of [-1, 1]) {
      const arm = new THREE.BoxGeometry(0.085, 0.085, 1.15);
      arm.translate(x, 4.74, cz + side * 0.575);
      metalGeos.push(arm);

      const head = new THREE.BoxGeometry(0.62, 0.13, 0.3);
      head.translate(x, 4.62, cz + side * 1.02);
      headGeos.push(head);
    }
  }

  const poleMesh = new THREE.Mesh(mergeGeometries(metalGeos, false), mats.trim);
  metalGeos.forEach((geo) => geo.dispose());
  poleMesh.castShadow = true;
  g.add(poleMesh);

  const headMesh = new THREE.Mesh(mergeGeometries(headGeos, false), mats.streetLamp);
  headGeos.forEach((geo) => geo.dispose());
  g.add(headMesh);

  // --- semak rendah di sepanjang median
  const rnd = seeded(9317);
  const spots = [];
  for (let x = ROAD.x0 + 1.2; x < ROAD.x1 - 1.2; x += 1.7) {
    if (lampX.some((lx) => Math.abs(lx - x) < 1.0)) continue;
    spots.push(x);
  }

  const perClump = 7;
  const leaves = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    mats.leafCard,
    spots.length * perClump,
  );
  const tint = new THREE.Color();
  let k = 0;
  for (const x of spots) {
    for (let i = 0; i < perClump; i++) {
      dummy.position.set(
        x + (rnd() - 0.5) * 1.2,
        soilTop + 0.08 + rnd() * 0.3,
        cz + (rnd() - 0.5) * 0.4,
      );
      dummy.rotation.set(rnd() * 0.5 - 0.25, rnd() * Math.PI, rnd() * 0.5 - 0.25);
      const s = 0.24 + rnd() * 0.22;
      dummy.scale.set(s, s * 1.25, s);
      dummy.updateMatrix();
      leaves.setMatrixAt(k, dummy.matrix);
      const v = 0.7 + rnd() * 0.4;
      tint.setRGB(v * (0.85 + rnd() * 0.15), v, v * (0.72 + rnd() * 0.16));
      leaves.setColorAt(k, tint);
      k++;
    }
  }
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  leaves.receiveShadow = true;
  g.add(leaves);

  return g;
}

function buildRoad(mats) {
  const road = new THREE.Group();
  road.name = 'road';

  const len = ROAD.x1 - ROAD.x0;
  const cx = (ROAD.x0 + ROAD.x1) / 2;
  const z0 = ROAD.near;
  const z1 = ROAD.near + ROAD.width;
  const cz = (z0 + z1) / 2;

  // --- badan aspal
  // --- badan aspal: dua jalur terpisah, dipisah pulau median di tengah
  const medW = ROAD.median;
  const m0 = cz - medW / 2;
  const m1 = cz + medW / 2;
  for (const [za, zb] of [
    [z0, m0],
    [m1, z1],
  ]) {
    const asphaltGeo = stretchUv(new THREE.PlaneGeometry(len, zb - za), len / 4, (zb - za) / 4);
    asphaltGeo.rotateX(-Math.PI / 2);
    const asphalt = new THREE.Mesh(asphaltGeo, mats.asphalt);
    asphalt.position.set(cx, 0.012, (za + zb) / 2);
    asphalt.receiveShadow = true;
    road.add(asphalt);
  }

  // --- pulau median: kerb, tanah, semak, lampu jalan
  road.add(buildMedian(mats, { len, cx, z0: m0, z1: m1 }));

  // --- trotoar (kiri & kanan jalan) + kanstin
  const walkTop = 0.12;
  for (const side of [-1, 1]) {
    const curbZ = side < 0 ? z0 - ROAD.curb / 2 : z1 + ROAD.curb / 2;
    const walkZ = side < 0 ? z0 - ROAD.curb - ROAD.walk / 2 : z1 + ROAD.curb + ROAD.walk / 2;

    const curb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.15, ROAD.curb), mats.curb);
    curb.position.set(cx, 0.075, curbZ);
    curb.receiveShadow = true;
    road.add(curb);

    const walkGeo = stretchUv(
      new THREE.PlaneGeometry(len, ROAD.walk),
      len / 1.2,
      ROAD.walk / 1.2,
    );
    walkGeo.rotateX(-Math.PI / 2);
    const walk = new THREE.Mesh(walkGeo, mats.pavement);
    walk.position.set(cx, walkTop, walkZ);
    walk.receiveShadow = true;
    road.add(walk);
  }

  // --- marka: garis tepi luar + garis tepi median (tanpa marka tengah)
  const line = (w, l, x, z) => {
    const g = new THREE.PlaneGeometry(l, w);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mats.roadLine);
    m.position.set(x, 0.021, z);
    road.add(m);
  };
  line(0.14, len, cx, z0 + 0.42);
  line(0.14, len, cx, z1 - 0.42);
  line(0.12, len, cx, m0 - 0.14);
  line(0.12, len, cx, m1 + 0.14);

  return road;
}

/**
 * Parit beton pinggir jalan: saluran terbuka 42 cm, dalam 55 cm, sejajar
 * trotoar. Dindingnya naik 6 cm di atas tanah sebagai bibir beton, dan dasar
 * saluran berisi genangan air supaya terbaca sebagai parit sungguhan. Di jalur
 * pejalan dari trotoar ke kios dipasang tutup beton berslot supaya tetap bisa
 * dilalui.
 */
const DRAIN = {
  x0: -26,
  x1: 26,
  z0: 2.54,
  z1: 2.96,
  wall: 0.07,
  depth: 0.55,
  lip: 0.06, // bibir beton di atas tanah
  water: 0.18, // tebal genangan dari dasar saluran
  cover: { x0: -2.75, x1: 1.15 }, // tutup di jalur pejalan
};

function buildDrain(mats) {
  const g = new THREE.Group();
  g.name = ' roadside-drain';

  const len = DRAIN.x1 - DRAIN.x0;
  const cx = (DRAIN.x0 + DRAIN.x1) / 2;
  const cz = (DRAIN.z0 + DRAIN.z1) / 2;
  const w = DRAIN.z1 - DRAIN.z0;
  const lip = DRAIN.lip;
  const bottom = -DRAIN.depth;
  const wallH = lip - bottom;
  const innerW = w - DRAIN.wall * 2;

  // dasar saluran: beton cor, sedikit lebih gelap karena selalu basah
  const floorTop = bottom + 0.1;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, w), mats.curb);
  floor.position.set(cx, bottom + 0.05, cz);
  floor.receiveShadow = true;
  g.add(floor);

  // dua dinding saluran, beton rapi sampai 6 cm di atas tanah
  const wallGeos = [];
  for (const z of [DRAIN.z0 + DRAIN.wall / 2, DRAIN.z1 - DRAIN.wall / 2]) {
    const geo = new THREE.BoxGeometry(len, wallH, DRAIN.wall);
    geo.translate(cx, bottom + wallH / 2, z);
    wallGeos.push(geo);
  }
  const walls = new THREE.Mesh(mergeGeometries(wallGeos, false), mats.curb);
  wallGeos.forEach((geo) => geo.dispose());
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  // endapan lumpur tipis di dasar
  const silt = new THREE.Mesh(
    new THREE.BoxGeometry(len, 0.02, innerW - 0.02),
    new THREE.MeshStandardMaterial({ color: 0x3a3730, roughness: 0.9, metalness: 0 }),
  );
  silt.position.set(cx, floorTop + 0.01, cz);
  silt.receiveShadow = true;
  g.add(silt);

  // genangan air: memantulkan langit, jadi parit terlihat berisi
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2c3b35,
    roughness: 0.1,
    metalness: 0.2,
    envMapIntensity: 1.2,
  });
  const waterY = floorTop + DRAIN.water;
  const waterGeo = new THREE.PlaneGeometry(len, innerW - 0.01);
  waterGeo.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.set(cx, waterY, cz);
  water.receiveShadow = true;
  g.add(water);

  // tutup beton berslot di jalur pejalan, rata dengan bibir parit
  const coverLen = DRAIN.cover.x1 - DRAIN.cover.x0;
  const slots = 5;
  const gap = 0.05;
  const lidW = (coverLen - gap * (slots - 1)) / slots;
  for (let i = 0; i < slots; i++) {
    const x = DRAIN.cover.x0 + lidW / 2 + i * (lidW + gap);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(lidW, 0.06, w + 0.03), mats.plinth);
    lid.position.set(x, lip + 0.03, cz);
    lid.castShadow = true;
    lid.receiveShadow = true;
    g.add(lid);
  }

  return g;
}

/** Batang silinder dari titik a ke b (dipakai untuk pipa PVC). */
function addPipe(parent, material, a, b, radius, seg = 14) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length() || 0.001;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, seg), material);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Perpipaan buangan dari kontainer ke parit pinggir jalan. Pipa tidak
 * menembus dinding di atas lantai lagi: keduanya keluar dari bawah kontainer,
 * berjalan di atas tanah, lalu tertutup pijakan beton rendah yang menyambung
 * ke deck bukaan bar. Yang terlihat hanya ujung turunnya di dalam parit.
 */
const DRAIN_PIPES = [
  { x: 2.08, r: 0.055, y: 0.048 }, // limbah dapur, 110 mm
  { x: 2.42, r: 0.027, y: 0.045 }, // bak cuci, 50 mm
];

// pijakan beton penutup pipa: dari dinding depan kios sampai bibir parit,
// setinggi 12 cm supaya enak dipijak dan seluruh pipa tersembunyi di bawahnya
const DRAIN_STEP = {
  x0: 1.76, // selebar bukaan bar (1,76–2,74 m)
  x1: 2.74,
  z0: 0.02, // menempel muka dinding depan
  z1: 2.7, // menonjol sedikit menutup bibir parit
  h: 0.12,
};

function buildDrainPipes(mats) {
  const g = new THREE.Group();
  g.name = 'drain-pipes';

  const pvc = new THREE.MeshStandardMaterial({
    color: 0x9ea4a6,
    roughness: 0.46,
    metalness: 0.04,
  });

  const zIn = -0.2; // mulai di bawah lantai kontainer, jadi tidak terlihat
  const zOut = DRAIN_STEP.z1 - 0.02; // turun di dalam saluran, di bawah bibir pijakan
  const waterY = -DRAIN.depth + 0.1 + DRAIN.water - 0.06; // ujung tercelup air

  // pijakan beton: menutup kedua pipa, jadi permukaannya bersih
  const stepW = DRAIN_STEP.x1 - DRAIN_STEP.x0;
  const stepD = DRAIN_STEP.z1 - DRAIN_STEP.z0;
  const step = new THREE.Mesh(
    new THREE.BoxGeometry(stepW, DRAIN_STEP.h, stepD),
    mats.plinth,
  );
  step.name = 'drain-step';
  step.position.set(
    (DRAIN_STEP.x0 + DRAIN_STEP.x1) / 2,
    DRAIN_STEP.h / 2,
    (DRAIN_STEP.z0 + DRAIN_STEP.z1) / 2,
  );
  step.castShadow = true;
  step.receiveShadow = true;
  g.add(step);

  // papan kayu di atas beton, sama seperti deck di depan bukaan bar
  const plank = new THREE.Mesh(
    new THREE.BoxGeometry(stepW - 0.06, 0.022, stepD - 0.06),
    mats.deck,
  );
  plank.position.set(step.position.x, DRAIN_STEP.h + 0.011, step.position.z);
  plank.receiveShadow = true;
  g.add(plank);

  // garis nat tipis di papan supaya terbaca sebagai papan sambung
  for (const f of [0.3, 0.62]) {
    const groove = new THREE.Mesh(new THREE.BoxGeometry(stepW - 0.08, 0.012, 0.012), mats.holo);
    groove.position.set(step.position.x, DRAIN_STEP.h + 0.02, DRAIN_STEP.z0 + stepD * f);
    g.add(groove);
  }

  for (const pipe of DRAIN_PIPES) {
    const V = (y, z) => new THREE.Vector3(pipe.x, y, z);

    // jalur datar di atas tanah, seluruhnya di bawah pijakan
    addPipe(g, pvc, V(pipe.y, zIn), V(pipe.y, zOut), pipe.r);
    // ujung turun masuk ke genangan parit; siku di atasnya tertutup pijakan
    addPipe(g, pvc, V(pipe.y, zOut), V(waterY, zOut), pipe.r);
  }

  return g;
}

/**
 * Dinding beton rendah 65 cm: badan beton + tutup atas yang sedikit menonjol.
 * Panjangnya diambil dari jarak kedua pohon, jadi ujung dinding masuk ke
 * batang pohon kiri dan kanan. Di muka jalan dipasang wordmark CoffeeHub.
 * (huruf diambil dari berkas logo, jadi fontnya sama dengan papan nama kios)
 * dan dua lampu dinding.
 */
function buildGardenWall(mats) {
  const { height, thickness, capThickness, capOverhang } = GARDEN_WALL;
  const { cx, cz, rotY, length } = gardenWallSpan();
  const g = new THREE.Group();
  g.name = 'garden-wall';
  const bodyH = height - capThickness;
  const faceZ = cz + thickness / 2; // muka dinding ke arah jalan

  const body = new THREE.Mesh(new THREE.BoxGeometry(length, bodyH, thickness), mats.curb);
  body.position.set(cx, bodyH / 2, cz);
  body.rotation.y = rotY;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(length, capThickness, thickness + capOverhang * 2),
    mats.plinth,
  );
  cap.position.set(cx, bodyH + capThickness / 2, cz);
  cap.rotation.y = rotY;
  cap.castShadow = true;
  cap.receiveShadow = true;
  g.add(cap);

  // --- wordmark huruf timbul, font sama dengan papan nama fasad kios
  const signW = Math.min(2.1, length * 0.42);
  const signage = buildChannelSign({
    width: signW,
    height: 0.38,
    depth: 0.05,
    faceMat: mats.signFace,
    frameMat: mats.signFrame,
    backMat: mats.signBack,
  });
  signage.name = 'garden-wall-sign';
  signage.position.set(cx, 0.11, faceZ + 0.026);
  signage.rotation.y = 0; // huruf menghadap jalan (+z), bukan ke kios
  g.add(signage);

  // --- dua lampu dinding di kiri-kanan tulisan, menghadap jalan
  const lights = [];
  const shadeMat = mats.holo.clone();
  shadeMat.side = THREE.DoubleSide;
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff2da,
    emissive: 0xffcd8a,
    emissiveIntensity: 0.15,
    roughness: 0.5,
    metalness: 0,
  });

  // jarak lampu: di luar ujung tulisan, tetapi masih di dalam dinding
  const lampDx = signW / 2 + 0.24;
  for (const dx of [-lampDx, lampDx]) {
    const lamp = new THREE.Group();
    lamp.name = 'garden-wall-lamp';
    lamp.position.set(cx + dx, 0.46, faceZ);
    lamp.rotation.y = 0; // kap lampu menjulur ke arah jalan
    g.add(lamp);

    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.018), mats.holo);
    plate.position.z = 0.009;
    plate.castShadow = true;
    lamp.add(plate);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.13), mats.holo);
    arm.position.set(0, 0.03, 0.075);
    arm.castShadow = true;
    lamp.add(arm);

    // kap lampu: kerucut pembuka ke bawah, dengan bohlam hangat di dalamnya
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.075, 0.075, 18, 1, true),
      shadeMat,
    );
    shade.position.set(0, 0.005, 0.14);
    shade.castShadow = true;
    lamp.add(shade);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), bulbMat);
    bulb.position.set(0, -0.03, 0.14);
    lamp.add(bulb);

    const light = new THREE.PointLight(0xffc489, 0, 3.4, 2);
    light.position.set(0, -0.05, 0.16);
    lamp.add(light);
    lights.push(light);
  }

  const setNight = (night) => {
    bulbMat.emissiveIntensity = 0.15 + 2.0 * night;
    for (const light of lights) light.intensity = 2.6 * night;
  };
  setNight(0);

  return { group: g, setNight };
}

/* --------------------------------------------------------------- modul */

export function createLandscape(mats, { seed = 88117 } = {}) {
  const rnd = seeded(seed);
  const group = new THREE.Group();
  group.name = 'landscape';

  // Hamparan rumput: lebih luas supaya horizon tidak terlihat sebagai cakram.
  // Jalur parit dilubangi, jadi paritnya benar-benar terpotong ke dalam tanah.
  const groundR = 120;
  const groundShape = new THREE.Shape();
  groundShape.absarc(0, 0, groundR, 0, Math.PI * 2, false);
  const drainHole = new THREE.Path();
  drainHole.moveTo(DRAIN.x0, -DRAIN.z0);
  drainHole.lineTo(DRAIN.x1, -DRAIN.z0);
  drainHole.lineTo(DRAIN.x1, -DRAIN.z1);
  drainHole.lineTo(DRAIN.x0, -DRAIN.z1);
  drainHole.closePath();
  groundShape.holes.push(drainHole);
  const groundGeo = new THREE.ShapeGeometry(groundShape, 96);
  groundGeo.rotateX(-Math.PI / 2);

  const tile = 6.5;
  if (mats.grass.map) {
    mats.grass.map.repeat.set(1 / tile, 1 / tile);
    if (mats.grass.normalMap) mats.grass.normalMap.repeat.set(1 / tile, 1 / tile);
  }
  const ground = new THREE.Mesh(groundGeo, mats.grass);
  ground.receiveShadow = true;
  group.add(ground);

  // variasi makro: bercak besar supaya tile rumput tidak terlihat berulang
  const macro = document.createElement('canvas');
  macro.width = 512;
  macro.height = 512;
  const mctx = macro.getContext('2d');
  mctx.fillStyle = '#ffffff';
  mctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const r = 26 + rnd() * 90;
    const tone = 168 + Math.floor(rnd() * 70);
    const g = mctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${tone},${tone + 4},${tone - 8},0.5)`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    mctx.fillStyle = g;
    mctx.fillRect(0, 0, 512, 512);
  }
  const macroTex = new THREE.CanvasTexture(macro);
  macroTex.colorSpace = THREE.SRGBColorSpace;
  macroTex.wrapS = THREE.RepeatWrapping;
  macroTex.wrapT = THREE.RepeatWrapping;
  macroTex.repeat.set(9 / (groundR * 2), 9 / (groundR * 2));
  const macroMat = new THREE.MeshBasicMaterial({
    map: macroTex,
    transparent: true,
    premultipliedAlpha: true,
    blending: THREE.MultiplyBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const macroLayer = new THREE.Mesh(groundGeo, macroMat);
  macroLayer.position.y = 0.004;
  macroLayer.renderOrder = 1;
  group.add(macroLayer);

  // jalan raya melintang 5 m di depan sisi S1
  group.add(buildRoad(mats));

  // dinding beton rendah di halaman depan, dari pohon samping kios ke kiri
  const gardenWall = buildGardenWall(mats);
  group.add(gardenWall.group);

  // parit pinggir jalan + perpipaan buangan dari kios ke parit
  group.add(buildDrain(mats));
  group.add(buildDrainPipes(mats));

  const items = [];
  const trees = []; // pohon tetap (dipakai LOD, angin, dan uplight)
  const bushes = []; // semak hias yang bisa digeser pemakai

  // --- pepohonan EZ-Tree: susunan hasil penataan di preview tetap sama
  for (const spot of TREE_LAYOUT) {
    const tree = makeTreeGroup(mats, spot, rnd);
    group.add(tree);
    items.push(tree);
    trees.push(tree);
  }

  // --- semak dekat bangunan
  // --- semak hias
  // Ditempatkan hanya di luar area sibuk: kios + halaman depan (deck, gravel,
  // parkir, wastafel), jalur pejalan dari trotoar, dan badan jalan. Dengan
  // begitu tidak ada semak yang menutupi deck, papan menu, bak cuci, atau
  // menghalangi orang berjalan masuk.
  const BUSY = [
    { x0: -3.6, x1: 4.0, z0: -6.8, z1: 1.4 }, // kios, halaman, parkir, wastafel
    { x0: -2.9, x1: 1.2, z0: 1.2, z1: 3.4 }, // jalur pejalan dari trotoar
  ];
  const bushSpots = [];
  const bushBlocked = (x, z) => {
    // beri jarak 0,95 m dari kanstin/trotoar supaya dahan tidak menjorok ke jalan
    if (z > ROAD_CLEAR.z0 - 0.95 && z < ROAD_CLEAR.z1 + 0.95) return true;
    // jangan tanam semak menembus dinding beton rendah
    if (distanceToGardenWall(x, z) < 1.15) return true;
    // beri ruang di kaki tiang lampu tali
    if (POST_SPOTS.some((p) => Math.hypot(x - p.x, z - p.z) < 1.2)) return true;
    if (inBushBusy(x, z)) return true;
    for (const s of bushSpots) if (Math.hypot(x - s.x, z - s.z) < 1.6) return true;
    return false;
  };

  const bushCount = 12;
  for (let i = 0; i < 60 && bushSpots.length < bushCount; i++) {
    const angle = (i / 60) * Math.PI * 2 + (rnd() - 0.5) * 0.22;
    let radius = 5.0 + ((i * 7) % 5) * 0.5;
    if (angleDelta(angle, CAMERA_AZ) < 0.35) radius += 2.4;
    let bx = CENTER.x + Math.cos(angle) * radius;
    let bz = CENTER.z + Math.sin(angle) * radius;
    if (bushBlocked(bx, bz)) {
      // dorong keluar zona terlarang di arah yang sama
      const r2 = radius + 1.8;
      const x2 = CENTER.x + Math.cos(angle) * r2;
      const z2 = CENTER.z + Math.sin(angle) * r2;
      if (bushBlocked(x2, z2)) continue;
      bx = x2;
      bz = z2;
    }
    bushSpots.push({ x: bx, z: bz });
    // radius tajuk sekitar 0,6–1,2 m seperti sebelumnya
    const bush = makeBushGroup(mats, bx, bz, 0.62 + rnd() * 0.56, rnd);
    group.add(bush);
    items.push(bush);
    bushes.push(bush);
  }

  // --- rumpun rumput liar di tanah sekitar kios (satu draw call)
  const tuftGeo = new THREE.PlaneGeometry(1, 1);
  tuftGeo.translate(0, 0.5, 0);
  const tuftCount = 6400;
  const tufts = new THREE.InstancedMesh(tuftGeo, mats.grassTuft, tuftCount);
  // angin: ujung helai bergoyang halus lewat shader (tanpa biaya CPU)
  const tuftMat = mats.grassTuft;
  if (!tuftMat.userData.shader) {
    tuftMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = { value: 0 };
      shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 wpos = (instanceMatrix * vec4(position, 1.0)).xyz;
          #else
            vec3 wpos = position;
          #endif
          float bend = clamp(position.y, 0.0, 1.0);
          float sway = sin(uTime * 1.7 + wpos.x * 0.6 + wpos.z * 0.8) * 0.075;
          transformed.x += sway * bend;
          transformed.z += sway * 0.55 * bend;
        `,
      );
      tuftMat.userData.shader = shader;
    };
    tuftMat.needsUpdate = true;
  }
  let placed = 0;
  let guard = 0;
  while (placed < tuftCount && guard < tuftCount * 6) {
    guard++;
    const a = rnd() * Math.PI * 2;
    const r = 5.6 + Math.pow(rnd(), 0.6) * 16;
    const x = CENTER.x + Math.cos(a) * r;
    const z = CENTER.z + Math.sin(a) * r;
    // hindari tapak bangunan + hamparan gravel
    if (x > -3.6 && x < 6.6 && z > -7.4 && z < 1.6) continue;
    // hindari badan jalan raya, kanstin, dan trotoar
    if (z > ROAD_CLEAR.z0 && z < ROAD_CLEAR.z1) continue;
    // hindari badan dinding beton rendah
    if (distanceToGardenWall(x, z) < 0.34) continue;
    // hindari badan parit dan jalur pipa buangan
    if (z > DRAIN.z0 - 0.25 && z < DRAIN.z1 + 0.25) continue;
    // hindari pijakan beton penutup pipa buangan
    if (
      x > DRAIN_STEP.x0 - 0.2 &&
      x < DRAIN_STEP.x1 + 0.2 &&
      z > DRAIN_STEP.z0 - 0.2 &&
      z < DRAIN_STEP.z1 + 0.2
    )
      continue;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, rnd() * Math.PI, 0);
    const s = 0.18 + rnd() * 0.24;
    dummy.scale.set(s, s * (0.6 + rnd() * 0.55), s);
    dummy.updateMatrix();
    tufts.setMatrixAt(placed, dummy.matrix);
    const v = 0.9 + rnd() * 0.5;
    tint.setRGB(v * 0.95, v, v * 0.76);
    tufts.setColorAt(placed, tint);
    placed++;
  }
  tufts.count = placed;
  tufts.instanceMatrix.needsUpdate = true;
  if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
  tufts.castShadow = false;
  tufts.receiveShadow = true;
  group.add(tufts);

  /**
   * Sembunyikan hanya pohon/semak yang benar-benar menabrak tapak bangunan.
   * Dulu dipakai bounding box seluruh model (termasuk deck, kanopi, papan
   * nama) sehingga pohon yang ditata di dekat fasad ikut hilang. Sekarang
   * pakai poligon tapak: pohon di luar denah selalu tampil, pohon yang
   * ditanam di dalam/persis di dinding saja yang disembunyikan.
   */
  function update(model, obstacles = []) {
    if (!model) return;
    const poly = model.userData && model.userData.footprint;
    if (!poly) return;
    const taken = []; // posisi semak yang sudah ditempatkan pada proses ini
    for (const item of items) {
      const p = item.position;
      if (item.userData.kind === 'tree') {
        // pohon: hanya disembunyikan kalau benar-benar menembus dinding
        item.visible = !nearFootprint(poly, p.x, p.z, 0.35);
        continue;
      }
      // semak: dorong menjauh dari meja/kursi terdekat supaya tidak
      // mengganggu, lalu sembunyikan kalau tetap terhalang tapak/jalan.
      // Selalu dihitung dari posisi aslinya agar tidak bergeser terus-menerus.
      if (!item.userData.base) item.userData.base = { x: p.x, z: p.z };
      let x = item.userData.base.x;
      let z = item.userData.base.z;
      // radius tajuk semak ini + jarak bebas ke perabot (meja/kursi)
      const reach = item.userData.radius ?? 0.6;
      const GAP = 0.5; // celah bersih antara daun semak dan meja/kursi
      // semak titipan pemakai boleh dekat kios/deck, tetapi tetap tidak boleh
      // menempel ke meja/kursi: kalau bertabrakan, ia digeser ke tempat lega
      const manual = !!item.userData.manual;
      const clearSpot = (nx, nz) =>
        !nearFootprint(poly, nx, nz, manual ? 0.35 : 1.1) &&
        distanceToGardenWall(nx, nz) > reach + GAP &&
        !POST_SPOTS.some((p) => Math.hypot(nx - p.x, nz - p.z) < reach + 0.45) &&
        (manual ||
          (!inBushBusy(nx, nz) &&
            !(nz > ROAD_CLEAR.z0 - 0.95 && nz < ROAD_CLEAR.z1 + 0.95))) &&
        !obstacles.some((ob) => Math.hypot(nx - ob.x, nz - ob.z) < ob.r + reach + GAP) &&
        !taken.some((t) => Math.hypot(nx - t.x, nz - t.z) < reach + t.r + 0.3);

      const clash = obstacles.find((o) => Math.hypot(x - o.x, z - o.z) < o.r + reach + GAP);
      if (clash) {
        const d = Math.hypot(x - clash.x, z - clash.z);
        const min = clash.r + reach + GAP;
        const a0 = d > 1e-3 ? Math.atan2(z - clash.z, x - clash.x) : 0;
        let placed = false;
        // geser ke sekeliling meja/kursi sampai dapat tempat yang lega
        for (let step = 0; step <= 24; step++) {
          const turn = step === 0 ? 0 : (Math.ceil(step / 2) * 0.52) * (step % 2 ? 1 : -1);
          const a = a0 + turn;
          const nx = clash.x + Math.cos(a) * min;
          const nz = clash.z + Math.sin(a) * min;
          if (clearSpot(nx, nz)) {
            x = nx;
            z = nz;
            placed = true;
            break;
          }
        }
        if (!placed) {
          // kalau ring pertama penuh, cari cincin lebih jauh dari meja yang sama
          for (const add of [0.35, 1.1, 2.0, 3.0]) {
            for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
              const nx = clash.x + Math.cos(a0 + turn) * (min + add);
              const nz = clash.z + Math.sin(a0 + turn) * (min + add);
              if (clearSpot(nx, nz)) {
                x = nx;
                z = nz;
                placed = true;
                break;
              }
            }
            if (placed) break;
          }
        }
        if (!placed) {
          item.visible = false;
          continue;
        }
      }
      let ok = clearSpot(x, z);
      if (!ok) {
        // masih berdesakan dengan semak lain: geser satu-dua radius tajuk
        for (const dist of [1.45, 2.4]) {
          for (const turn of [0, 0.9, -0.9, 1.8, -1.8, 2.7, -2.7, Math.PI]) {
            const nx = x + Math.cos(turn) * dist;
            const nz = z + Math.sin(turn) * dist;
            if (clearSpot(nx, nz)) {
              x = nx;
              z = nz;
              ok = true;
              break;
            }
          }
          if (ok) break;
        }
      }
      item.visible = ok;
      if (ok) {
        item.position.set(x, 0, z);
        taken.push({ x, z, r: reach });
      }
    }
  }

  /** Goyangkan tajuk pohon & helai rumput mengikuti waktu. */
  function updateWind(time) {
    for (const tree of trees) {
      if (tree.userData.ezTree) tree.userData.ezTree.update(time);
    }
    for (const bush of bushes) {
      if (bush.userData.ezTree) bush.userData.ezTree.update(time);
    }
    const shader = tuftMat.userData.shader;
    if (shader) shader.uniforms.uTime.value = time;
  }

  /** LOD: pohon jauh cukup kartu daun, pohon dekat tetap model penuh. */
  function updateLod(cameraPosition) {
    const FAR = 26;
    for (const tree of trees) {
      const lod = tree.userData.lod;
      const ez = tree.userData.ezTree;
      if (!lod || !ez) continue;
      const d = Math.hypot(
        tree.position.x - cameraPosition.x,
        tree.position.z - cameraPosition.z,
      );
      const far = d > FAR;
      ez.visible = !far;
      lod.visible = far;
    }
  }

  return {
    group,
    update,
    updateWind,
    updateLod,
    trees,
    bushes,
    setNight: (night) => gardenWall.setNight(night),
  };
}
