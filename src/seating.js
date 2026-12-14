import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Seating outdoor bergaya camping.
 *
 * Meja: lipat persegi panjang dengan papan aluminium hitam berjajar, rangka
 * hitam tipis, dan rel abu-abu di tepinya.
 *
 * Kursi: kursi lipat "Kermit" TRAILTOP ukuran M, mengikuti model referensi
 * pengguna: dua rangka U pipa tan, sandaran tangan kayu beech, blok/engsel
 * hitam, baut baja, dudukan & sandaran kain kanvas krem berjahit dengan logo
 * TRAILTOP. Dimensi tepat 0,52 lebar x 0,43 dalam x 0,62 tinggi, kaki di lantai.
 *
 * Tiap "pair" = 1 meja + 4 kursi (2 di tiap sisi panjang). Total 22 pair:
 * 8 di halaman depan (sisi S6, keluar -x) dan 14 di belakang kios (sisi S5).
 */

/**
 * Susunan default 22 pair meja+kursi (satu-satunya sumber posisinya; tidak ada
 * daftar kembar di file lain). Tiap pair muat dalam ±0,95 × ±0,7 m dan jarak
 * antar pair terdekat 2,2 m. Posisi hasil seret pemakai tetap disimpan di
 * localStorage dan menang atas daftar ini.
 */
const PAIRS = [
  { x: -7.767, z: -1.681, rot: 0.06 },
  { x: -4.745, z: -1.788, rot: -0.04 },
  { x: -4.9, z: -4.2, rot: 0.09 },
  { x: -8.061, z: -4.108, rot: -0.02 },
  { x: 4.919, z: -1.773, rot: 0.12 },
  { x: 4.884, z: -4.713, rot: -0.08 },
  { x: 11.617, z: -1.665, rot: 0.05 },
  { x: 8.21, z: -1.874, rot: -0.1 },
  { x: 8.15, z: -4.623, rot: 0.07 },
  { x: 11.816, z: -4.722, rot: -0.05 },
  { x: -4.9, z: -6.9, rot: 0.05 },
  { x: -8.02, z: -6.727, rot: -0.06 },
  { x: -4.9, z: -9.6, rot: 0.08 },
  { x: -8.061, z: -9.385, rot: -0.03 },
  { x: 11.771, z: -9.729, rot: 0.06 },
  { x: 1.251, z: -9.487, rot: -0.07 },
  { x: 11.657, z: -7.304, rot: 0.04 },
  { x: 8.249, z: -7.255, rot: -0.09 },
  { x: 4.877, z: -7.323, rot: 0.1 },
  { x: -1.751, z: -9.684, rot: -0.05 },
  { x: 4.877, z: -9.676, rot: 0.03 },
  { x: 8.29, z: -9.753, rot: 0.07 },
];

/* ------------------------------------------------------ tekstur kursi M */

// warna kursi Kermit TRAILTOP (versi khaki, seperti foto produk)
const C = {
  frame: '#b9763e',
  arm: '#7d4a2b',
  fab: '#d8c3a0',
  edge: '#c5ad85',
  stitch: '#a38c64',
  logo: '#111111',
};

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function tex(canvas, rx, ry, rot) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx || 1, ry || 1);
  if (rot) t.rotation = rot;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Serat kayu memanjang untuk pipa rangka (versi kayu) dan sandaran tangan. */
function woodCanvas(base) {
  const { canvas, ctx: x } = makeCanvas(512, 128);
  x.fillStyle = base;
  x.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 90; i++) {
    const y0 = Math.random() * 128;
    const a = Math.round((Math.random() * 0.3 + 0.08) * 255).toString(16).padStart(2, '0');
    x.strokeStyle = (i % 3 ? '#4a2a10' : '#f2c88f') + a;
    x.lineWidth = Math.random() * 2.4 + 0.4;
    x.beginPath();
    const amp = Math.random() * 3 + 1;
    const f = Math.random() * 0.03 + 0.01;
    const ph = Math.random() * 6;
    for (let px = 0; px <= 512; px += 8) {
      const py = y0 + Math.sin(px * f + ph) * amp;
      if (px) x.lineTo(px, py);
      else x.moveTo(px, py);
    }
    x.stroke();
  }
  return canvas;
}

/** Kain kanvas: tenunan, tepi lipat, jahitan; badge TRAILTOP pada sandaran. */
function fabricCanvas(w, h, back) {
  const { canvas, ctx: x } = makeCanvas(w, h);
  x.fillStyle = C.fab;
  x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(0,0,0,0.05)';
  for (let i = 0; i < w; i += 3) x.fillRect(i, 0, 1, h);
  for (let j = 0; j < h; j += 3) x.fillRect(0, j, w, 1);
  const b = Math.round(w * 0.02);
  x.fillStyle = C.edge;
  x.fillRect(0, 0, w, b);
  x.fillRect(0, h - b, w, b);
  x.fillRect(0, 0, b, h);
  x.fillRect(w - b, 0, b, h);
  x.strokeStyle = C.stitch;
  x.lineWidth = 1.2;
  x.setLineDash([7, 5]);
  x.strokeRect(b * 2, b * 2, w - b * 4, h - b * 4);
  if (back) {
    x.setLineDash([]);
    x.fillStyle = C.logo;
    const fs = Math.round(h * 0.09);
    const word = 'TRAILTOP';
    const sp = fs * 0.1;
    x.font = 'italic 900 ' + fs + 'px "Arial Black", Arial, sans-serif';
    x.textBaseline = 'middle';
    let tw = 0;
    const ws = [...word].map((ch) => {
      const m = x.measureText(ch).width;
      tw += m + sp;
      return m;
    });
    tw -= sp;
    x.save();
    x.translate(w * 0.52 - tw / 2, h * 0.15);
    x.transform(1, 0, -0.2, 1, 0, 0);
    let px = 0;
    [...word].forEach((ch, i) => {
      x.fillText(ch, px, 0);
      px += ws[i] + sp;
    });
    x.restore();
  }
  return canvas;
}

const armWoodTex = tex(woodCanvas(C.arm), 10, 10);
const seatFabricTex = tex(fabricCanvas(512, 410, false));
const backFabricTex = tex(fabricCanvas(512, 333, true));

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

  // --- kursi lipat Kermit TRAILTOP M
  chairFrame: new THREE.MeshStandardMaterial({
    map: tex(woodCanvas(C.frame), 6, 1),
    roughness: 0.42,
    metalness: 0.2,
    envMapIntensity: 1.2,
  }),
  chairWood: new THREE.MeshStandardMaterial({
    map: armWoodTex,
    roughness: 0.5,
    metalness: 0.05,
    envMapIntensity: 1,
  }),
  chairPlastic: new THREE.MeshStandardMaterial({
    color: 0x111111,
    roughness: 0.5,
    metalness: 0.3,
    envMapIntensity: 1.1,
  }),
  chairSteel: new THREE.MeshStandardMaterial({
    color: 0x9a9a9a,
    roughness: 0.35,
    metalness: 0.8,
    envMapIntensity: 1.3,
  }),
  chairSeat: new THREE.MeshStandardMaterial({
    map: seatFabricTex,
    roughness: 1,
    metalness: 0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.8,
  }),
  chairBack: new THREE.MeshStandardMaterial({
    map: backFabricTex,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.8,
  }),
  chairSleeve: new THREE.MeshStandardMaterial({
    color: C.fab,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.8,
  }),
};

const UP = new THREE.Vector3(0, 1, 0);
const EULER = new THREE.Euler();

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

/* --------------------------------------------------------------- kursi */

/**
 * Kursi lipat Kermit TRAILTOP M.
 * Mengembalikan geometri yang sudah digabung per material, dengan dimensi
 * tepat 0,52 (x) × 0,62 (y) × 0,43 (z), kaki di y = 0, tengah di origin,
 * depan kursi menghadap +z.
 */
function makeChairParts() {
  const frame = [];
  const wood = [];
  const plastic = [];
  const steel = [];
  const seatCloth = [];
  const backClothGeo = [];
  const sleeve = [];

  const R = 0.0125;
  const XT = 0.232;
  const ZF = 0.205;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  const tube = (a, b, r, list = frame, radial = 8) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    if (len < 1e-4) return;
    const geo = new THREE.CylinderGeometry(r, r, len, radial, 1, false);
    geo.translate(0, len / 2, 0);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
    geo.translate(a.x, a.y, a.z);
    list.push(geo);
  };
  const curveTube = (pts, r, segs, list = frame) => {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const geo = new THREE.TubeGeometry(curve, segs, r, 8, false);
    list.push(geo);
  };
  const bolt = (x, y, z) => {
    const geo = new THREE.SphereGeometry(0.0055, 6, 4);
    geo.translate(x, y, z);
    steel.push(geo);
  };

  // Rangka U: dua kaki miring + palang lantai selebar kursi (satu pipa melengkung)
  function uFrame(zTop, dir) {
    const zl = zTop + dir * 0.32;
    const zb = zl + dir * 0.012;
    const left = [
      V(-XT, 0.375, zTop), V(-XT, 0.3, zTop + dir * 0.075), V(-XT, 0.2, zTop + dir * 0.175),
      V(-XT, 0.1, zTop + dir * 0.275), V(-XT, 0.055, zl), V(-XT + 0.012, 0.03, zl + dir * 0.008),
      V(-XT + 0.04, R + 0.006, zb), V(-XT + 0.075, R, zb), V(-0.1, R, zb), V(-0.05, R, zb),
    ];
    const right = left.map((p) => V(-p.x, p.y, p.z)).reverse();
    curveTube(left.concat([V(0, R, zb)], right), R, 64);
    // bantalan kaki karet hitam
    [-1, 1].forEach((s) => {
      const geo = new THREE.CylinderGeometry(0.0168, 0.0168, 0.05, 12);
      geo.rotateZ(Math.PI / 2);
      geo.translate(s * 0.16, R, zb);
      plastic.push(geo);
    });
  }
  uFrame(-0.066, -0.24); // rangka belakang
  uFrame(0.105, 0.24); // rangka depan

  // Armrest kayu beech
  const sh = new THREE.Shape();
  const hw = 0.0225;
  const hl = 0.175;
  const rr = 0.016;
  sh.moveTo(-hw + rr, -hl);
  sh.lineTo(hw - rr, -hl);
  sh.quadraticCurveTo(hw, -hl, hw, -hl + rr);
  sh.lineTo(hw, hl - rr);
  sh.quadraticCurveTo(hw, hl, hw - rr, hl);
  sh.lineTo(-hw + rr, hl);
  sh.quadraticCurveTo(-hw, hl, -hw, hl - rr);
  sh.lineTo(-hw, -hl + rr);
  sh.quadraticCurveTo(-hw, -hl, -hw + rr, -hl);
  const armGeo = new THREE.ExtrudeGeometry(sh, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.0022,
    bevelSize: 0.0022,
    bevelSegments: 2,
    curveSegments: 8,
  });
  armGeo.rotateX(-Math.PI / 2);
  armGeo.center();

  [-1, 1].forEach((s) => {
    const x = s * XT;
    tube(V(x, 0.585, -0.19), V(x, 0.235, -0.1), R); // tiang sandaran
    tube(V(x, 0.245, -0.1026), V(x, 0.545, -0.1797), 0.0172, sleeve); // selongsong kain
    box(plastic, 0.032, 0.034, 0.036, x, 0.597, -0.19); // blok hitam ujung atas
    bolt(x + s * 0.017, 0.597, -0.19);
    box(plastic, 0.005, 0.075, 0.03, s * (XT + R + 0.003), 0.235, -0.1); // pelat engsel
    bolt(s * (XT + R + 0.007), 0.255, -0.1);
    bolt(s * (XT + R + 0.007), 0.215, -0.1);
    tube(V(s * 0.206, 0.235, -0.105), V(s * 0.206, 0.272, ZF), 0.011); // rel dudukan
    box(plastic, 0.03, 0.026, 0.036, s * 0.206, 0.272, ZF + 0.004); // tutup sudut depan
    const arm = armGeo.clone();
    arm.translate(x, 0.405, -0.015);
    wood.push(arm);
    box(plastic, 0.004, 0.03, 0.31, x, 0.382, -0.01); // braket bawah armrest
    box(plastic, 0.028, 0.003, 0.31, x, 0.3955, -0.01);
    bolt(x + s * 0.004, 0.372, 0.105);
    bolt(x + s * 0.004, 0.372, -0.066);
  });
  armGeo.dispose();

  tube(V(-0.206, 0.235, -0.105), V(0.206, 0.235, -0.105), 0.009); // palang belakang dudukan
  curveTube(
    [
      V(-0.206, 0.272, ZF + 0.003), V(-0.1, 0.266, ZF + 0.01), V(0, 0.262, ZF + 0.012),
      V(0.1, 0.266, ZF + 0.01), V(0.206, 0.272, ZF + 0.003),
    ],
    0.011,
    24,
  ); // palang depan melengkung

  // Gagang lengkung di atas sandaran
  const ap = [
    V(-XT, 0.592, -0.19), V(-0.21, 0.601, -0.19), V(-0.15, 0.608, -0.19),
    V(-0.07, 0.6115, -0.19), V(0, 0.6125, -0.19),
  ];
  curveTube(
    ap.concat(ap.slice(0, 4).reverse().map((p) => V(-p.x, p.y, p.z))),
    0.0119,
    28,
  );

  // Kain sandaran (miring mengikuti tiang). Sisi luar memakai kain berlogo
  // TRAILTOP, sisi dalam (menghadap duduk) kain polos, jadi logo tidak
  // terlihat terbalik dari depan.
  const backPlane = () => {
    const g = new THREE.PlaneGeometry(0.464, 0.322, 12, 6);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 0.232;
      p.setZ(i, -0.006 * (1 - u * u));
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  };
  const bg = backPlane();
  bg.rotateX(-0.2517);
  bg.translate(0, 0.44, -0.141);
  backClothGeo.push(bg);
  const bgIn = backPlane();
  bgIn.rotateY(Math.PI);
  bgIn.rotateX(-0.2517);
  bgIn.translate(0, 0.44, -0.135);
  seatCloth.push(bgIn);

  // Kain dudukan: melendut di tengah, kedua sisi dililit ke rel
  const sg = new THREE.PlaneGeometry(0.43, 0.32, 16, 10);
  sg.rotateX(-Math.PI / 2);
  let pa = sg.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const u = pa.getX(i) / 0.215;
    const zz = pa.getZ(i);
    const v = zz / 0.16;
    pa.setY(i, 0.242 + (0.034 * (zz + 0.16)) / 0.32 - 0.028 * (1 - u * u) * (1 - v * v));
  }
  pa.needsUpdate = true;
  sg.computeVertexNormals();
  sg.translate(0, 0, 0.05);
  seatCloth.push(sg);

  // Paksa dimensi tepat 52 x 43 x 62 cm, taruh di lantai, tengah di origin
  const keys = { frame, wood, plastic, steel, seatCloth, backClothGeo, sleeve };
  const merged = {};
  const bb = new THREE.Box3();
  for (const [key, list] of Object.entries(keys)) {
    const geo = mergeGeometries(list, false);
    list.forEach((g) => g.dispose());
    geo.computeBoundingBox();
    bb.union(geo.boundingBox);
    merged[key] = geo;
  }
  const size = bb.getSize(new THREE.Vector3());
  const center = bb.getCenter(new THREE.Vector3());
  const sx = 0.52 / size.x;
  const sy = 0.62 / size.y;
  const sz = 0.43 / size.z;
  for (const geo of Object.values(merged)) {
    geo.scale(sx, sy, sz);
    geo.translate(-center.x * sx, -bb.min.y * sy, -center.z * sz);
    geo.computeBoundingBox();
  }

  return {
    frame: merged.frame,
    wood: merged.wood,
    plastic: merged.plastic,
    steel: merged.steel,
    seat: merged.seatCloth,
    back: merged.backClothGeo,
    sleeve: merged.sleeve,
  };
}

/* ---------------------------------------------------------------- meja */

/**
 * Meja lipat persegi panjang: papan aluminium hitam berjajar di atas rangka
 * hitam tipis dengan rel tepi abu-abu. Panjang 1,06 m, lebar 0,51 m, tinggi 0,50 m.
 */
function makeTableGeoms() {
  const slats = [];
  const frame = [];
  const silver = [];
  const topY = 0.489; // papan 0,018 tebal: permukaan meja tepat 0,50 m
  const halfL = 0.53; // arah z (panjang)
  const halfW = 0.255; // arah x (lebar)

  // papan aluminium: strip memanjang, celah tipis antar papan
  const slatCount = 10;
  const slatW = 0.045;
  const pitch = 0.05;
  for (let i = 0; i < slatCount; i++) {
    const x = (-(slatCount - 1) / 2) * pitch + i * pitch;
    // tepi papan dibulatkan halus supaya menangkap kilau seperti aluminium asli
    box(slats, slatW, 0.018, halfL * 2, x, topY, 0, 0, 0, 0, 0.0035);
  }
  // rel tepi abu-abu di sisi panjang & ujung pendek; sisi luar rel tepat
  // 0,51 x 1,06 m
  for (const s of [-1, 1]) {
    box(silver, 0.018, 0.022, halfL * 2 - 0.028, s * (halfW - 0.009), topY, 0);
    box(silver, halfW * 2 - 0.018, 0.022, 0.028, 0, topY, s * (halfL - 0.014));
  }


  // rangka bawah meja
  const tube = (list, ax, ay, az, bx, by, bz, r, rEnd = r) => {
    const a = new THREE.Vector3(ax, ay, az);
    const b = new THREE.Vector3(bx, by, bz);
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    if (len < 0.01) return;
    const geo = new THREE.CylinderGeometry(rEnd, r, len, 8, 1, true);
    geo.translate(0, len / 2, 0);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
    geo.translate(a.x, a.y, a.z);
    list.push(geo);
  };

  for (const s of [-1, 1]) {
    tube(frame, s * 0.21, topY - 0.02, -halfL + 0.02, s * 0.21, topY - 0.02, halfL - 0.02, 0.014);
  }
  // kaki menyilang (X) di tiap ujung meja
  for (const s of [-1, 1]) {
    const z = s * (halfL - 0.04);
    tube(frame, -0.22, topY - 0.02, z, 0.25, 0.02, z, 0.018, 0.013);
    tube(frame, 0.22, topY - 0.02, z, -0.25, 0.02, z, 0.018, 0.013);
  }
  // baut rangka di keempat sudut meja
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(frame, 0.026, 0.026, 0.014, sx * 0.21, topY - 0.038, sz * (halfL - 0.03));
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
  const chairKeys = ['frame', 'wood', 'plastic', 'steel', 'seat', 'back', 'sleeve'];
  const chairMats = {
    frame: MATERIALS.chairFrame,
    wood: MATERIALS.chairWood,
    plastic: MATERIALS.chairPlastic,
    steel: MATERIALS.chairSteel,
    seat: MATERIALS.chairSeat,
    back: MATERIALS.chairBack,
    sleeve: MATERIALS.chairSleeve,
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
    // material, jadi satu pair hanya menambah draw call untuk 4 kursi.
    const spots = [
      { x: 0.62, z: -0.3, rotY: -Math.PI / 2 },
      { x: 0.62, z: 0.3, rotY: -Math.PI / 2 },
      { x: -0.62, z: -0.3, rotY: Math.PI / 2 },
      { x: -0.62, z: 0.3, rotY: Math.PI / 2 },
    ];
    const merged = { frame: [], wood: [], plastic: [], steel: [], seat: [], back: [], sleeve: [] };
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
