import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Seating outdoor bergaya camping.
 *
 * Meja: lipat persegi panjang dengan papan aluminium hitam berjajar, rangka
 * hitam tipis, dan rel abu-abu di tepinya.
 *
 * Kursi: model lipat "kermit" mengikuti referensi foto — rangka tabung tan,
 * sandaran tangan kayu, sambungan/blok plastik hitam, dudukan & sandaran kain
 * kanvas krem dengan jahitan dan badge TRAILTOP. Ukuran luar ±52 cm lebar,
 * 78 cm tinggi, 52 cm dalam (ukuran L pada referensi).
 *
 * Tiap "pair" = 1 meja + 4 kursi (2 di tiap sisi panjang). Total 22 pair:
 * 8 di halaman depan (sisi S6, keluar -x) dan 14 di belakang kios (sisi S5).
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
  // --- halaman depan, lanjutan ke belakang
  { x: -4.9, z: -6.9, rot: 0.05 },
  { x: -7.4, z: -6.9, rot: -0.06 },
  { x: -4.9, z: -9.6, rot: 0.08 },
  { x: -7.4, z: -9.6, rot: -0.03 },
  // --- belakang kios: dua baris empat kolom
  { x: -2.2, z: -7.6, rot: 0.06 },
  { x: 0.75, z: -7.6, rot: -0.07 },
  { x: 3.7, z: -7.6, rot: 0.04 },
  { x: 6.65, z: -7.6, rot: -0.09 },
  { x: -2.2, z: -10.4, rot: 0.1 },
  { x: 0.75, z: -10.4, rot: -0.05 },
  { x: 3.7, z: -10.4, rot: 0.03 },
  { x: 6.65, z: -10.4, rot: 0.07 },
];

/* ------------------------------------------------------------- tekstur kain */

const S = 512;

function makeCanvas(s = S) {
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  return { canvas, ctx: canvas.getContext('2d') };
}

/**
 * Kain kanvas: tenunan halus, jahitan tepi, opsional badge TRAILTOP di
 * tengah-atas sandaran (seperti pada referensi).
 */
function fabricTexture({ logo = false } = {}) {
  const { canvas, ctx } = makeCanvas();

  // dasar kanvas krem dengan variasi halus
  ctx.fillStyle = '#cabd9e';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const a = 0.02 + Math.random() * 0.05;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(120,108,80,${a})`;
    ctx.fillRect(x, y, 1.5 + Math.random() * 2.5, 1 + Math.random());
  }

  // tenunan: garis vertikal & horizontal rapat
  for (let i = 0; i < S; i += 3) {
    ctx.fillStyle = 'rgba(108,96,70,0.07)';
    ctx.fillRect(i, 0, 1, S);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(0, i, S, 1);
  }

  // jahitan tepi ganda
  ctx.strokeStyle = 'rgba(112,98,70,0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([9, 6]);
  ctx.strokeRect(16, 16, S - 32, S - 32);
  ctx.strokeStyle = 'rgba(112,98,70,0.28)';
  ctx.setLineDash([]);
  ctx.lineWidth = 6;
  ctx.strokeRect(9, 9, S - 18, S - 18);

  if (logo) {
    // badge hitam TRAILTOP seperti di foto
    const bw = 172;
    const bh = 50;
    const bx = (S - bw) / 2;
    const by = 74;
    ctx.fillStyle = '#101010';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 4);
    ctx.fill();
    ctx.fillStyle = '#f2efe6';
    ctx.font = 'bold 29px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TRAILTOP', S / 2, by + bh / 2 + 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Kayu sandaran tangan: serat memanjang, warna oak muda. */
function woodTexture() {
  const { canvas, ctx } = makeCanvas(256);
  ctx.fillStyle = '#c79a63';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    const y = Math.random() * 256;
    ctx.strokeStyle = `rgba(${90 + Math.random() * 30},${58 + Math.random() * 22},${28 + Math.random() * 18},${0.18 + Math.random() * 0.3})`;
    ctx.lineWidth = 0.6 + Math.random() * 1.8;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 256; x += 16) {
      ctx.lineTo(x, y + Math.sin((x / 256) * Math.PI * 2 + i) * 2.4);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

const chairFabricTex = fabricTexture();
const chairBackTex = fabricTexture({ logo: true });
const armWoodTex = woodTexture();

const MATERIALS = {
  // --- meja (tetap hitam seperti desain)
  frame: new THREE.MeshStandardMaterial({
    color: 0x1f2124,
    roughness: 0.52,
    metalness: 0.45,
    envMapIntensity: 1.4,
  }),
  slat: new THREE.MeshStandardMaterial({
    color: 0x2a2d30,
    roughness: 0.42,
    metalness: 0.55,
    envMapIntensity: 1.5,
  }),
  silver: new THREE.MeshStandardMaterial({ color: 0xb6babd, roughness: 0.35, metalness: 0.7 }),

  // --- kursi lipat sesuai referensi
  chairFrame: new THREE.MeshStandardMaterial({
    color: 0xb78c5c, // tabung aluminium champagne/tan
    roughness: 0.44,
    metalness: 0.4,
    envMapIntensity: 1.4,
  }),
  chairWood: new THREE.MeshStandardMaterial({
    map: armWoodTex,
    color: 0xcaa273,
    roughness: 0.55,
    metalness: 0,
    envMapIntensity: 0.9,
  }),
  chairPlastic: new THREE.MeshStandardMaterial({
    color: 0x15171a,
    roughness: 0.5,
    metalness: 0.15,
    envMapIntensity: 1.1,
  }),
  chairSeat: new THREE.MeshStandardMaterial({
    map: chairFabricTex,
    roughness: 0.95,
    metalness: 0,
    side: THREE.DoubleSide,
  }),
  chairBack: new THREE.MeshStandardMaterial({
    map: chairBackTex,
    roughness: 0.95,
    metalness: 0,
    side: THREE.DoubleSide,
  }),
};

const UP = new THREE.Vector3(0, 1, 0);
const AXIS = new THREE.Vector3();
const START = new THREE.Vector3();
const END = new THREE.Vector3();
const EULER = new THREE.Euler();

/** Tabung silinder dari titik a ke b, didorong ke daftar geometri. */
function tube(list, ax, ay, az, bx, by, bz, r, seg = 8, rEnd = r) {
  START.set(ax, ay, az);
  END.set(bx, by, bz);
  AXIS.subVectors(END, START);
  const len = AXIS.length();
  if (len < 0.01) return;
  const geo = new THREE.CylinderGeometry(rEnd, r, len, seg, 1, true);
  geo.translate(0, len / 2, 0);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, AXIS.normalize()));
  geo.translate(START.x, START.y, START.z);
  list.push(geo);
}

/** Balok dengan posisi & rotasi (radian) lokal. */
function box(list, w, h, d, px, py, pz, rx = 0, ry = 0, rz = 0, bevel = 0) {
  const geo =
    bevel > 0
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(bevel, Math.min(w, h, d) * 0.3))
      : new THREE.BoxGeometry(w, h, d);
  EULER.set(rx, ry, rz);
  const m = new THREE.Matrix4().makeRotationFromEuler(EULER);
  m.setPosition(px, py, pz);
  geo.applyMatrix4(m);
  list.push(geo);
}

/**
 * Kain dudukan yang melengkung turun di tengah (seperti kain terentang).
 * Bidang mendatar di XZ, tepi di ketinggian 0, pusat lebih rendah `sag`.
 */
function sagCloth(list, w, d, px, py, pz, sag) {
  const geo = new THREE.PlaneGeometry(w, d, 12, 8);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / (w / 2);
    const z = pos.getZ(i) / (d / 2);
    const dip = (1 - x * x) * (1 - z * z);
    pos.setY(i, -sag * dip);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.translate(px, py, pz);
  list.push(geo);
}

/** Kain sandaran: bidang tegak yang melengkung mengikuti punggung. */
function backCloth(list, w, h, px, py, pz, tilt, curve) {
  const geo = new THREE.PlaneGeometry(w, h, 10, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / (w / 2);
    // tepi kain sedikit maju, tengah melengkung ke belakang
    pos.setZ(i, pos.getZ(i) - (1 - x * x) * curve);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.rotateX(tilt);
  geo.translate(px, py, pz);
  list.push(geo);
}

/* --------------------------------------------------------------- kursi */

/**
 * Bagian kursi lipat (referensi): dua rangka samping dengan kaki depan &
 * belakang, rel dudukan, tiang sandaran, palang atas melengkung, sandaran
 * tangan kayu, blok sambung plastik hitam, kain dudukan & sandaran.
 * Menghadap +z, lebar 0,52 m, tinggi 0,775 m, dalam 0,50 m.
 */
function makeChairParts() {
  const metal = [];
  const wood = [];
  const plastic = [];
  const seatCloth = [];
  const backClothGeo = [];

  const halfW = 0.26;
  const seatY = 0.4;
  const armY = 0.615;
  const frontZ = 0.21;
  const rearZ = -0.25;
  const topY = 0.775;
  const backZ = -0.29;

  for (const s of [-1, 1]) {
    const x = s * halfW;

    // kaki depan: lantai (sedikit melebar keluar) -> blok sandaran tangan
    tube(metal, x * 1.08, 0.02, frontZ + 0.035, x, armY - 0.02, frontZ - 0.01, 0.017, 10, 0.015);
    // kaki belakang: lantai (melebar keluar) -> blok sandaran tangan
    tube(metal, x * 1.08, 0.02, rearZ - 0.055, x, armY - 0.02, rearZ + 0.01, 0.017, 10, 0.015);
    // tiang sandaran: blok -> palang atas, miring ke belakang
    tube(metal, x, armY - 0.03, rearZ, x * 0.985, topY, backZ, 0.014, 10, 0.012);

    // rel dudukan samping (loop samping seperti rangka kermit)
    tube(metal, x, seatY, frontZ - 0.01, x, seatY, rearZ + 0.01, 0.012, 8, 0.011);
    // rel bawah di lantai menghubungkan kaki depan & belakang
    tube(metal, x * 1.08, 0.05, frontZ + 0.03, x * 1.08, 0.05, rearZ - 0.05, 0.011, 8, 0.01);

    // sandaran tangan kayu (dibulatkan, sedikit lebih lebar di depan)
    box(wood, 0.048, 0.026, 0.44, x, armY, -0.015, 0, 0, 0, 0.009);

    // blok plastik sambungan sandaran tangan depan & belakang (menonjol,
    // seperti engsel plastik pada referensi)
    box(plastic, 0.05, 0.075, 0.075, x, armY - 0.035, frontZ - 0.02, 0, 0, 0, 0.012);
    box(plastic, 0.05, 0.08, 0.08, x, armY - 0.035, rearZ + 0.005, 0, 0, 0, 0.012);
    // ujung palang atas
    box(plastic, 0.045, 0.05, 0.05, x, topY, backZ + 0.005, 0, 0, 0, 0.01);
    // kaki plastik di lantai
    box(plastic, 0.042, 0.032, 0.062, x * 1.08, 0.016, frontZ + 0.033, 0, 0, 0, 0.01);
    box(plastic, 0.042, 0.032, 0.062, x * 1.08, 0.016, rearZ - 0.053, 0, 0, 0, 0.01);
  }

  // palang atas melengkung (tiga segmen supaya tampak busur)
  tube(metal, -halfW, topY, backZ, -0.09, topY + 0.018, backZ - 0.003, 0.013, 8, 0.013);
  tube(metal, -0.09, topY + 0.018, backZ - 0.003, 0.09, topY + 0.018, backZ - 0.003, 0.013, 8, 0.013);
  tube(metal, 0.09, topY + 0.018, backZ - 0.003, halfW, topY, backZ, 0.013, 8, 0.013);

  // palang depan & belakang dudukan, plus palang bawah
  tube(metal, -halfW, seatY, frontZ - 0.01, halfW, seatY, frontZ - 0.01, 0.012);
  tube(metal, -halfW, seatY, rearZ + 0.01, halfW, seatY, rearZ + 0.01, 0.012);
  tube(metal, -halfW, 0.12, frontZ + 0.005, halfW, 0.12, frontZ + 0.005, 0.01);
  tube(metal, -halfW, 0.11, rearZ - 0.02, halfW, 0.11, rearZ - 0.02, 0.01);

  // kain dudukan: terentang antara rel, melengkung turun di tengah
  sagCloth(seatCloth, 0.5, 0.45, 0, seatY - 0.005, (frontZ + rearZ) / 2 + 0.01, 0.045);
  // kain dilipat mengelilingi rel depan & belakang dudukan (sleeve)
  tube(seatCloth, -halfW + 0.01, seatY - 0.004, frontZ - 0.01, halfW - 0.01, seatY - 0.004, frontZ - 0.01, 0.021, 10);
  tube(seatCloth, -halfW + 0.01, seatY - 0.004, rearZ + 0.01, halfW - 0.01, seatY - 0.004, rearZ + 0.01, 0.021, 10);

  // kain sandaran: miring ke belakang, melengkung mengikuti punggung
  backCloth(backClothGeo, 0.49, 0.42, 0, 0.575, backZ + 0.065, -0.26, 0.03);
  // sleeve kain pada palang atas sandaran
  tube(backClothGeo, -0.1, topY + 0.018, backZ - 0.003, 0.1, topY + 0.018, backZ - 0.003, 0.019, 10);

  return {
    metal: mergeGeometries(metal, false),
    wood: mergeGeometries(wood, false),
    plastic: mergeGeometries(plastic, false),
    seat: mergeGeometries(seatCloth, false),
    back: mergeGeometries(backClothGeo, false),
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
    // tepi papan dibulatkan halus supaya menangkap kilau seperti aluminium asli
    box(slats, slatW, 0.018, halfL * 2, x, topY, 0, 0, 0, 0, 0.0035);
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
    tube(frame, -0.26, topY - 0.02, z, 0.34, 0.02, z, 0.018, 8, 0.013);
    tube(frame, 0.26, topY - 0.02, z, -0.34, 0.02, z, 0.018, 8, 0.013);
  }
  // baut rangka di keempat sudut meja
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(frame, 0.026, 0.026, 0.014, sx * 0.245, topY - 0.038, sz * (halfL - 0.03));
    }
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

  const chair = makeChairParts();
  const table = makeTableGeoms();
  const chairKeys = ['metal', 'wood', 'plastic', 'seat', 'back'];
  const chairMats = {
    metal: MATERIALS.chairFrame,
    wood: MATERIALS.chairWood,
    plastic: MATERIALS.chairPlastic,
    seat: MATERIALS.chairSeat,
    back: MATERIALS.chairBack,
  };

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

    // 4 kursi: dua di tiap sisi panjang meja, menghadap meja.
    // Geometri tiap kursi di-transform ke ruang pair lalu digabung per
    // material, jadi satu pair hanya menambah 5 draw call untuk 4 kursi.
    const spots = [
      { x: 0.62, z: -0.3, rotY: -Math.PI / 2 },
      { x: 0.62, z: 0.3, rotY: -Math.PI / 2 },
      { x: -0.62, z: -0.3, rotY: Math.PI / 2 },
      { x: -0.62, z: 0.3, rotY: Math.PI / 2 },
    ];
    const merged = { metal: [], wood: [], plastic: [], seat: [], back: [] };
    const matrix = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    for (const spot of spots) {
      quat.setFromAxisAngle(UP, spot.rotY);
      matrix.compose(new THREE.Vector3(spot.x, 0, spot.z), quat, new THREE.Vector3(1, 1, 1));
      for (const key of chairKeys) {
        const geo = chair[key].clone();
        geo.applyMatrix4(matrix);
        merged[key].push(geo);
      }
    }
    for (const key of chairKeys) {
      const geo = mergeGeometries(merged[key], false);
      merged[key].forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(geo, chairMats[key]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      seat.add(mesh);
    }

    group.add(seat);
  });

  return group;
}
