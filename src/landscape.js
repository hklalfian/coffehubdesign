import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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
 * Susunan pohon hasil penataan di preview, dirapikan menjadi baris-baris:
 * deret seberang jalan, rumpun belakang kios, deret sisi timur, dan sepasang
 * pohon di halaman depan. `s` = skala, `r` = rotasi Y (radian).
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
  { x: -10.5, z: -13.5, s: 1.0, r: 4.78 },
  { x: -6.3, z: -13.5, s: 1.22, r: 1.25 },
  { x: -2.1, z: -13.5, s: 1.24, r: 0.1 },
  { x: 2.1, z: -13.5, s: 0.86, r: 4.04 },
  { x: 6.3, z: -13.5, s: 0.96, r: 2.12 },
  { x: 10.5, z: -13.5, s: 1.21, r: 1.01 },
  // deret sisi timur (x = 15,6), jarak antar pohon 4,8 m
  { x: 15.6, z: -12.6, s: 0.95, r: 0.73 },
  { x: 15.6, z: -7.8, s: 1.21, r: 2.2 },
  { x: 15.6, z: -3.0, s: 1.05, r: 1.86 },
  { x: 15.6, z: 1.8, s: 1.23, r: 2.9 },
  // sepasang pohon di halaman depan, antara kios dan jalan (z = 2,0)
  { x: -7.4, z: 2.4, s: 1.27, r: 0.31 },
  { x: -0.6, z: 2.4, s: 1.25, r: 3.76 },
];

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

/* ------------------------------------------------------------- cabang */

function pushBranch(list, start, end, r0, r1) {
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = dir.length();
  if (len < 0.02) return;
  const geo = new THREE.CylinderGeometry(r1, r0, len, 7, 1, true);
  geo.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.clone().normalize(),
  );
  geo.applyQuaternion(q);
  geo.translate(start.x, start.y, start.z);
  list.push(geo);
}

const AXIS = new THREE.Vector3();

/**
 * Cabang trembesi (Samanea saman): dahan utama keluar hampir mendatar dari
 * ujung batang, lalu bercabang melebar dengan pucuk yang cenderung datar
 * sehingga tajuk membentuk payung lebar, bukan kerucut.
 */
function growBranch(rnd, geos, tips, start, dir, len, rad, depth) {
  const end = start.clone().addScaledVector(dir, len);
  pushBranch(geos, start, end, rad, rad * (depth === 0 ? 0.34 : 0.72));

  if (depth === 0) {
    tips.push({ p: end, rad });
    return;
  }

  // daun juga menempel di bagian tengah cabang yang masih dekat ujung
  if (depth <= 2) tips.push({ p: start.clone().addScaledVector(dir, len * 0.62), rad });

  const children = 2 + (rnd() > 0.45 ? 1 : 0);
  for (let i = 0; i < children; i++) {
    // azimut anak cabang disebar merata supaya tajuk tidak menumpuk di satu sisi
    const a = rnd() * Math.PI * 2 + i * 2.1;
    // dahan dari batang hampir mendatar, anak cabangnya melebar keluar
    const tilt = depth >= 4 ? 1.05 + rnd() * 0.3 : 0.46 + rnd() * 0.7;
    AXIS.set(Math.cos(a), 0, Math.sin(a)).normalize();
    const nd = dir.clone().applyAxisAngle(AXIS, tilt);
    // pertahankan pucuk tetap datar/naik sedikit: ciri tajuk payung
    nd.y = Math.max(nd.y * 0.8, -0.06);
    nd.normalize();
    // dahan utama tetap panjang; tingkat cabang yang lebih dalam dipendekkan
    // supaya tajuk makin rimbun tanpa melebar berlebihan
    const shrink = depth >= 4 ? 0.58 + rnd() * 0.18 : 0.44 + rnd() * 0.16;
    growBranch(rnd, geos, tips, end, nd, len * shrink, rad * 0.62, depth - 1);
  }
}

/* -------------------------------------------------------------- pohon */

const dummy = new THREE.Object3D();
const tint = new THREE.Color();

function makeTree(rnd, mats) {
  const tree = new THREE.Group();
  const height = 6.6 + rnd() * 2.4;
  const trunkH = height * (0.42 + rnd() * 0.08);
  const crown = height * (0.3 + rnd() * 0.08);
  const baseR = 0.09 + height * 0.017;

  const geos = [];
  const tips = [];

  // pangkal batang menggembung + akar banir menjalar (ciri trembesi)
  pushBranch(geos, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.55, 0), baseR * 1.5, baseR * 1.08);
  const rootCount = 5;
  for (let i = 0; i < rootCount; i++) {
    const a = (i / rootCount) * Math.PI * 2 + rnd() * 0.5;
    const out = 0.4 + rnd() * 0.34;
    pushBranch(
      geos,
      new THREE.Vector3(Math.cos(a) * out * 0.12, 0.62, Math.sin(a) * out * 0.12),
      new THREE.Vector3(Math.cos(a) * out, 0.03, Math.sin(a) * out),
      baseR * 0.5,
      baseR * 0.1,
    );
  }

  growBranch(
    rnd,
    geos,
    tips,
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3((rnd() - 0.5) * 0.1, 1, (rnd() - 0.5) * 0.1).normalize(),
    trunkH,
    baseR,
    5, // percabangan lebih dalam lagi: tajuk lebih rimbun & berlapis
  );

  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  const trunk = new THREE.Mesh(merged, mats.bark);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // kartu daun ber-instance (daun majemuk halus, tajuk rapat & melebar)
  // jumlah kartu daun diseragamkan supaya kerapatan tajuk antar pohon sama
  const perTip = Math.max(7, Math.round(1500 / Math.max(1, tips.length)));
  const count = Math.max(1, tips.length * perTip);
  const leafGeo = new THREE.PlaneGeometry(1, 1);
  const leaves = new THREE.InstancedMesh(leafGeo, mats.leafCard, count);

  let k = 0;
  for (const tip of tips) {
    for (let i = 0; i < perTip; i++) {
      // sebaran mendatar jauh lebih lebar daripada tegak: tajuk payung
      const spread = crown * (0.30 + rnd() * 0.62);
      dummy.position.set(
        tip.p.x + (rnd() - 0.5) * spread * 2.05,
        tip.p.y + (rnd() - 0.5) * spread * 0.95 - 0.04,
        tip.p.z + (rnd() - 0.5) * spread * 2.05,
      );
      dummy.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
      const s = crown * (0.15 + rnd() * 0.15);
      dummy.scale.set(s, s * (0.8 + rnd() * 0.35), s);
      dummy.updateMatrix();
      leaves.setMatrixAt(k, dummy.matrix);
      const v = 0.7 + rnd() * 0.5;
      tint.setRGB(v * (0.93 + rnd() * 0.1), v, v * (0.74 + rnd() * 0.14));
      leaves.setColorAt(k, tint);
      k++;
    }
  }
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  tree.add(leaves);

  // semak kecil di pangkal batang (menutup kontak tanah)
  const base = new THREE.InstancedMesh(leafGeo, mats.leafCard, 9);
  for (let i = 0; i < 9; i++) {
    dummy.position.set((rnd() - 0.5) * 0.8, 0.12 + rnd() * 0.18, (rnd() - 0.5) * 0.8);
    dummy.rotation.set(-Math.PI / 2 + (rnd() - 0.5) * 0.6, rnd() * Math.PI, 0);
    const s = 0.22 + rnd() * 0.22;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    base.setMatrixAt(i, dummy.matrix);
    tint.setRGB(0.85 + rnd() * 0.2, 1, 0.82 + rnd() * 0.2);
    base.setColorAt(i, tint);
  }
  base.instanceMatrix.needsUpdate = true;
  if (base.instanceColor) base.instanceColor.needsUpdate = true;
  base.castShadow = true;
  tree.add(base);

  tree.rotation.y = rnd() * Math.PI * 2;
  tree.userData.draggable = true; // bisa digeser di preview (lihat main.js)
  return tree;
}

/* --------------------------------------------------------------- semak */

function makeBush(rnd, mats) {
  const bush = new THREE.Group();
  const r = 0.34 + rnd() * 0.4;

  const geos = [];
  for (let i = 0; i < 3; i++) {
    const start = new THREE.Vector3(0, 0, 0);
    const dir = new THREE.Vector3(rnd() - 0.5, 1, rnd() - 0.5).normalize();
    pushBranch(geos, start, start.clone().addScaledVector(dir, r * 1.1), r * 0.06, r * 0.02);
  }
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  const twig = new THREE.Mesh(merged, mats.bark);
  twig.castShadow = true;
  bush.add(twig);

  const count = 26 + Math.floor(rnd() * 14);
  const leafGeo = new THREE.PlaneGeometry(1, 1);
  const leaves = new THREE.InstancedMesh(leafGeo, mats.leafCard, count);
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const rad = r * (0.25 + rnd() * 0.9);
    dummy.position.set(
      Math.cos(a) * rad,
      r * (0.35 + rnd() * 0.95),
      Math.sin(a) * rad,
    );
    dummy.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
    const s = r * (0.5 + rnd() * 0.6);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    const v = 0.75 + rnd() * 0.45;
    tint.setRGB(v * (0.9 + rnd() * 0.12), v, v * (0.8 + rnd() * 0.15));
    leaves.setColorAt(i, tint);
  }
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  bush.add(leaves);

  // jangkauan tajuk (dari pusat semak) supaya jarak aman ke meja/kursi
  // dihitung dari tepi daun, bukan titik tengah semak
  bush.userData.radius = r * 1.75;
  bush.userData.draggable = true; // semak juga bisa dipindah di preview

  return bush;
}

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

/* --------------------------------------------------------------- modul */

export function createLandscape(mats, { seed = 88117 } = {}) {
  const rnd = seeded(seed);
  const group = new THREE.Group();
  group.name = 'landscape';

  // hamparan rumput: lebih luas supaya horizon tidak terlihat sebagai cakram
  const groundR = 120;
  if (mats.grass.map) {
    const rep = (groundR * 2) / 6.5;
    mats.grass.map.repeat.set(rep, rep);
    if (mats.grass.normalMap) mats.grass.normalMap.repeat.set(rep, rep);
  }
  const ground = new THREE.Mesh(new THREE.CircleGeometry(groundR, 140), mats.grass);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // jalan raya melintang 5 m di depan sisi S1
  group.add(buildRoad(mats));

  const items = [];
  const trees = []; // pohon yang bisa digeser pemakai
  const bushes = []; // semak hias yang bisa digeser pemakai

  // --- pepohonan: susunan hasil penataan di preview, sudah dirapikan per baris
  for (const spot of TREE_LAYOUT) {
    const tree = makeTree(rnd, mats);
    tree.position.set(spot.x, 0, spot.z);
    tree.scale.setScalar(spot.s);
    tree.rotation.y = spot.r;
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
    const bush = makeBush(rnd, mats);
    bush.position.set(bx, 0, bz);
    group.add(bush);
    items.push(bush);
    bushes.push(bush);
  }

  // --- rumpun rumput liar di tanah sekitar kios (satu draw call)
  const tuftGeo = new THREE.PlaneGeometry(1, 1);
  tuftGeo.translate(0, 0.5, 0);
  const tuftCount = 2400;
  const tufts = new THREE.InstancedMesh(tuftGeo, mats.grassTuft, tuftCount);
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
      if (item.userData.draggable && item.userData.radius === undefined) {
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

  return { group, update, trees, bushes };
}
