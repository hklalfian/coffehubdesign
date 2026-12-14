import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildChannelSign } from './sign.js';

/**
 * Modul geometri: membangun seluruh model dari parameter (meter).
 * Semua UV ditulis dalam meter; tekstur memakai RepeatWrapping dengan
 * repeat = 1 / ukuran tile (lihat materials.js).
 */

export const FLOOR_THICKNESS = 0.1; // alas / lantai 100 mm
// kontainer diangkat 300 mm di atas balok beton (kaki di sudut & tengah sisi)
export const BASE_LIFT = 0.3;
export const ROOF_THICKNESS = 0.06; // atap seng 60 mm

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
const norm2 = (v) => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};

export function normalizeParams(raw) {
  const p = { ...raw };
  p.mainLength = clamp(p.mainLength, 2.4, 6);
  p.mainWidth = clamp(p.mainWidth, 1.2, 2.6);
  p.sideWidth = Math.min(clamp(p.sideWidth, 1, 2), p.mainLength - 0.4);
  p.sideLength = clamp(p.sideLength, 2, 6);
  p.height = clamp(p.height, 1.8, 3.4);
  p.wallThickness = clamp(p.wallThickness, 0.03, 0.12);
  p.frameSize = clamp(p.frameSize, 0.04, 0.12);
  p.wallThickness = Math.min(
    p.wallThickness,
    Math.min(p.mainWidth, p.sideWidth) * 0.22,
  );
  return p;
}

/**
 * Poligon tapak L (mm -> m): 6 titik.
 * Sumbu denah dipetakan ke -z dunia: kamera tampak atas three.js menaruh +z
 * ke bawah layar, sehingga pemetaan ini membuat denah L terbaca seperti
 * gambar kerja (kaki L di bawah, lengan samping di kiri).
 */
export function footprintPoints(p) {
  const a = p.mainLength;
  const b = p.mainWidth;
  const c = p.sideWidth;
  const d = b + p.sideLength;
  return [
    [0, 0],
    [a, 0],
    [a, -b],
    [c, -b],
    [c, -d],
    [0, -d],
  ];
}

export function polygonArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

function lineIntersect(p1, d1, p2, d2) {
  const denom = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(denom) < 1e-9) return [p1[0], p1[1]];
  const t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / denom;
  return [p1[0] + d1[0] * t, p1[1] + d1[1] * t];
}

/** Geser tiap sisi sebesar d (positif = ke dalam poligon). */
function offsetPolygon(pts, d) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const e1 = norm2(sub2(cur, prev));
    const e2 = norm2(sub2(next, cur));
    const n1 = [e1[1], -e1[0]];
    const n2 = [e2[1], -e2[0]];
    const p1 = [prev[0] + n1[0] * d, prev[1] + n1[1] * d];
    const p2 = [cur[0] + n2[0] * d, cur[1] + n2[1] * d];
    out.push(lineIntersect(p1, e1, p2, e2));
  }
  return out;
}

/** Poligon (x,z) -> Shape (x, -z) agar setelah rotateX(-90) jatuh di bidang XZ. */
function makeShape(pts) {
  const shape = new THREE.Shape();
  pts.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

/** UV kotak = posisi lokal (meter) sesuai sumbu bidang tiap sisi. */
function applyBoxMetricUV(geometry) {
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    let u;
    let v;
    if (nx > 0.5) {
      u = z;
      v = y;
    } else if (ny > 0.5) {
      u = x;
      v = z;
    } else {
      u = x;
      v = y;
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function addSlab(parent, pts, thickness, yBase, material) {
  const geometry = new THREE.ExtrudeGeometry(makeShape(pts), {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 1,
    steps: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, yBase, 0);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function addFloorFinish(parent, pts, y, material) {
  const geometry = new THREE.ShapeGeometry(makeShape(pts), 1);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, y, 0);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Batang silinder antara dua titik dunia (untuk penyokong kanopi). */
function addRod(parent, material, from, to, radius = 0.016) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length() || 0.001;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 10);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

function addBox(parent, material, w, h, d, x, y, z, rotY = 0) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  applyBoxMetricUV(geometry);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (rotY) mesh.rotation.y = rotY;
  parent.add(mesh);
  return mesh;
}

/** Kotak bersudut tumpul: dipakai untuk badan mesin & perabot supaya tidak
 * terlihat seperti kotak tajam. `radius` = jari-jari pembulatan sudut. */
function addRounded(parent, material, w, h, d, x, y, z, radius = 0.02, rotY = 0) {
  const r = Math.min(radius, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCylinder(parent, material, rTop, rBottom, h, x, y, z, seg = 14) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/**
 * Peralatan bar di atas counter S6: mesin espresso dua group head, grinder,
 * tumpukan cangkir, dan tiga botol sirup. Kecil dan murah, tapi dari arah
 * pandang bar langsung terbaca sebagai "bar kopi yang dipakai".
 */
function buildBarEquipment(parent, mats, x, zStart, topY) {
  const g = new THREE.Group();
  g.name = 'bar-equipment';
  parent.add(g);

  /* --- mesin espresso dua group (menghadap keluar, -x) --- */
  const zm = zStart - 0.65;
  // kaki karet + alas mesin
  for (const dx of [-0.15, 0.15]) {
    for (const dz of [-0.24, 0.24]) {
      addCylinder(g, mats.holo, 0.013, 0.013, 0.03, x + dx, topY + 0.015, zm + dz, 10);
    }
  }
  addRounded(g, mats.steel, 0.40, 0.05, 0.56, x, topY + 0.055, zm, 0.018);
  // badan: sudut tumpul, panel depan stainless, tutup atas
  addRounded(g, mats.machine, 0.38, 0.26, 0.54, x, topY + 0.21, zm, 0.045);
  addRounded(g, mats.steel, 0.03, 0.22, 0.50, x - 0.185, topY + 0.21, zm, 0.012);
  addRounded(g, mats.steel, 0.40, 0.025, 0.56, x, topY + 0.352, zm, 0.01);
  // rel cangkir di atas mesin (pemanas)
  for (const dx of [-0.15, 0.15]) {
    const rail = addCylinder(g, mats.steel, 0.006, 0.006, 0.5, x + dx, topY + 0.4, zm, 8);
    rail.rotation.x = Math.PI / 2;
  }

  for (const dz of [-0.14, 0.14]) {
    // group head menggantung di muka mesin, ring shower, dan gagang portafilter
    addCylinder(g, mats.steel, 0.045, 0.045, 0.09, x - 0.19, topY + 0.075, zm + dz, 18);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.006, 8, 20), mats.steel);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x - 0.19, topY + 0.028, zm + dz);
    g.add(ring);
    const handle = addCylinder(g, mats.counterBody, 0.011, 0.011, 0.13, x - 0.28, topY + 0.075, zm + dz, 10);
    handle.rotation.z = Math.PI / 2;
  }

  // nampan tetes + kisi-kisi
  addRounded(g, mats.steel, 0.30, 0.022, 0.50, x - 0.04, topY + 0.011, zm, 0.008);
  for (let i = 0; i < 5; i++) {
    addBox(g, mats.holo, 0.28, 0.006, 0.012, x - 0.04, topY + 0.024, zm + (i - 2) * 0.09);
  }

  // steam wand (batang miring) + kenop
  addRod(
    g,
    mats.steel,
    new THREE.Vector3(x - 0.13, topY + 0.31, zm - 0.23),
    new THREE.Vector3(x - 0.19, topY + 0.04, zm - 0.29),
    0.009,
  );
  const wandKnob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), mats.holo);
  wandKnob.position.set(x - 0.13, topY + 0.32, zm - 0.23);
  g.add(wandKnob);

  // pressure gauge + dua kenop uap di panel depan
  const gauge = addCylinder(g, mats.steel, 0.032, 0.032, 0.014, x - 0.2, topY + 0.26, zm + 0.17, 16);
  gauge.rotation.z = Math.PI / 2;
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.005, 8, 20), mats.holo);
  bezel.rotation.y = Math.PI / 2;
  bezel.position.set(x - 0.208, topY + 0.26, zm + 0.17);
  g.add(bezel);
  for (const dz of [-0.06, 0.06]) {
    const knob = addCylinder(g, mats.holo, 0.014, 0.014, 0.022, x - 0.2, topY + 0.16, zm + dz, 12);
    knob.rotation.z = Math.PI / 2;
  }
  // plat merek kecil di panel atas
  addBox(g, mats.accent, 0.006, 0.03, 0.16, x - 0.202, topY + 0.3, zm);

  // cangkir di atas mesin (pemanas)
  for (const dz of [-0.1, 0, 0.1]) {
    for (let i = 0; i < 2; i++) {
      addCylinder(g, mats.cup, 0.042, 0.034, 0.062, x + 0.06, topY + 0.4 + i * 0.066, zm + dz, 14);
    }
  }

  /* --- grinder --- */
  const zg = zStart - 1.55;
  addRounded(g, mats.steel, 0.20, 0.03, 0.22, x, topY + 0.015, zg, 0.01);
  addRounded(g, mats.machine, 0.18, 0.26, 0.20, x, topY + 0.16, zg, 0.035);
  addCylinder(g, mats.glass, 0.1, 0.045, 0.16, x, topY + 0.37, zg, 18);
  addCylinder(g, mats.holo, 0.105, 0.105, 0.012, x, topY + 0.455, zg, 18);
  addRounded(g, mats.steel, 0.09, 0.05, 0.07, x - 0.1, topY + 0.17, zg, 0.012);
  addCylinder(g, mats.holo, 0.036, 0.036, 0.06, x - 0.15, topY + 0.06, zg, 14);
  const dial = addCylinder(g, mats.accent, 0.028, 0.028, 0.014, x - 0.092, topY + 0.24, zg, 14);
  dial.rotation.z = Math.PI / 2;

  /* --- tumpukan cangkir siap pakai --- */
  const zc = zStart - 2.1;
  for (const dx of [-0.1, 0.02, 0.14]) {
    for (let i = 0; i < 4; i++) {
      addCylinder(g, mats.cup, 0.046, 0.037, 0.068, x + dx, topY + 0.036 + i * 0.072, zc, 14);
    }
  }

  /* --- botol sirup dengan pompa --- */
  const zs = zStart - 2.62;
  for (const dz of [0, 0.14, 0.28]) {
    addCylinder(g, mats.accent, 0.033, 0.036, 0.19, x + 0.1, topY + 0.095, zs - dz, 14);
    addCylinder(g, mats.counterBody, 0.014, 0.014, 0.07, x + 0.1, topY + 0.225, zs - dz, 10);
    addBox(g, mats.counterBody, 0.05, 0.012, 0.012, x + 0.12, topY + 0.262, zs - dz);
  }

  /* --- pitcher susu, knock box, dan timbangan kecil --- */
  addCylinder(g, mats.steel, 0.048, 0.04, 0.11, x + 0.12, topY + 0.055, zm + 0.42, 16);
  addRounded(g, mats.counterBody, 0.16, 0.11, 0.2, x + 0.1, topY + 0.055, zStart - 2.35, 0.02);
  const knockBar = addCylinder(g, mats.holo, 0.012, 0.012, 0.18, x + 0.1, topY + 0.115, zStart - 2.35, 10);
  knockBar.rotation.x = Math.PI / 2;
  addRounded(g, mats.holo, 0.12, 0.02, 0.12, x + 0.02, topY + 0.01, zStart - 0.25, 0.006);
}

/* ---------------------------------------------------------------- dinding */

function makeEdge(A, B) {
  const dx = B[0] - A[0];
  const dz = B[1] - A[1];
  const len = Math.hypot(dx, dz);
  const dirX = dx / len;
  const dirZ = dz / len;
  // Poligon dipetakan ke -z, jadi sisi luar ada di kiri arah jalan.
  return { A, B, len, dirX, dirZ, outX: -dirZ, outZ: dirX };
}

/** Potongan tepi dinding dari u0 sampai u1 (meter sepanjang tepi). */
function subEdge(edge, u0, u1) {
  const A = [edge.A[0] + edge.dirX * u0, edge.A[1] + edge.dirZ * u0];
  const B = [edge.A[0] + edge.dirX * u1, edge.A[1] + edge.dirZ * u1];
  return makeEdge(A, B);
}

function placeOnEdge(edge, u, outOffset) {
  return {
    x: edge.A[0] + edge.dirX * u + edge.outX * outOffset,
    z: edge.A[1] + edge.dirZ * u + edge.outZ * outOffset,
    rotY: Math.atan2(-edge.dirZ, edge.dirX),
  };
}

/** Panel seng 60 mm: box tipis dengan UV metrik (v = tinggi dunia, tidak putus antar panel). */
function addPanel(parent, edge, u0, u1, v0, v1, thickness, material) {
  const w = u1 - u0;
  const hh = v1 - v0;
  if (w <= 0.004 || hh <= 0.004) return null;
  const pos = placeOnEdge(edge, (u0 + u1) / 2, -thickness / 2);
  const mesh = addBox(
    parent,
    material,
    w,
    hh,
    thickness,
    pos.x,
    (v0 + v1) / 2,
    pos.z,
    pos.rotY,
  );
  // UV vertikal digeser ke tinggi dunia supaya profil seng menyambung mulus
  const geo = mesh.geometry;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(nor.getY(i)) <= 0.5) uv.setY(i, uv.getY(i) + (v0 + v1) / 2);
  }
  uv.needsUpdate = true;
  return mesh;
}

/** Kulit dinding 2 warna: panel dipecah pada garis tengah tinggi. */
function addSkin(parent, edge, u0, u1, v0, v1, t, band, mats) {
  const cut = clamp(band, v0, v1);
  addPanel(parent, edge, u0, u1, v0, cut, t, mats.sheetBottom);
  addPanel(parent, edge, u0, u1, cut, v1, t, mats.sheetTop);
}

/** Balok rangka di luar permukaan panel. */
function addBeam(parent, edge, u0, u1, v0, v1, depth, material, outOffset) {
  const w = u1 - u0;
  const hh = v1 - v0;
  if (w <= 0.004 || hh <= 0.004) return null;
  const pos = placeOnEdge(edge, (u0 + u1) / 2, outOffset);
  return addBox(parent, material, w, hh, depth, pos.x, (v0 + v1) / 2, pos.z, pos.rotY);
}

function addOpeningTrim(parent, edge, o, t, f, mats, options = {}) {
  const fw = Math.max(0.05, Math.min(0.07, f + 0.005));
  const depth = t + 0.024;
  const inset = -t / 2; // kusen di tengah ketebalan dinding
  const ring = [
    [o.u0, o.u0 + fw, o.v0, o.v1],
    [o.u1 - fw, o.u1, o.v0, o.v1],
    [o.u0 + fw, o.u1 - fw, o.v1 - fw, o.v1],
    [o.u0 + fw, o.u1 - fw, o.v0, o.v0 + fw],
  ];
  for (const [u0, u1, v0, v1] of ring) {
    addBeam(parent, edge, u0, u1, v0, v1, depth, mats.holo, inset);
  }

  // isi bukaan: kaca tembus pandang, atau panel seng sama seperti dinding
  const gw = o.u1 - o.u0 - 2 * fw + 0.01;
  const gh = o.v1 - o.v0 - 2 * fw + 0.01;
  if (gw > 0.05 && gh > 0.05) {
    const pos = placeOnEdge(edge, (o.u0 + o.u1) / 2, inset);
    const panel = addBox(
      parent,
      options.panel ?? mats.glass,
      gw,
      gh,
      options.panel ? 0.02 : 0.012,
      pos.x,
      (o.v0 + o.v1) / 2,
      pos.z,
      pos.rotY,
    );
    panel.castShadow = Boolean(options.panel);
  }

  // mullion vertikal untuk jendela lebar
  if (options.mullions) {
    const count = Math.max(0, options.mullions);
    for (let i = 1; i <= count; i++) {
      const u = o.u0 + ((o.u1 - o.u0) * i) / (count + 1);
      addBeam(
        parent,
        edge,
        u - 0.022,
        u + 0.022,
        o.v0 + fw,
        o.v1 - fw,
        t + 0.018,
        mats.holoLight,
        inset,
      );
    }
  }

  if (options.handle) {
    const pos = placeOnEdge(edge, options.handle.u, t / 2 + 0.032);
    addBox(
      parent,
      mats.holo,
      0.035,
      options.handle.height ?? 0.3,
      0.035,
      pos.x,
      options.handle.v,
      pos.z,
      pos.rotY,
    );
  }
}

function buildWallEdge(parent, edge, h, t, f, mats, openings, options = {}) {
  const list = openings.slice().sort((x, y) => x.u0 - y.u0);
  const band = h / 2; // garis warna: setengah bawah hitam doff, setengah atas sage
  // openTop: dinding hanya setengah tinggi (bukaan bar ke atas, mis. S6)
  const openTop = options.openTop === true;
  const skinTop = openTop ? band : h;
  let cursor = 0;

  for (const o of list) {
    const u0 = clamp(o.u0, 0, edge.len);
    const u1 = clamp(o.u1, 0, edge.len);
    const v1 = Math.min(o.v1, skinTop);
    if (u0 - cursor > 0.004) addSkin(parent, edge, cursor, u0, 0, skinTop, t, band, mats);
    if (o.v0 > 0.004 && o.v0 < skinTop - 0.004) {
      addSkin(parent, edge, u0, u1, 0, o.v0, t, band, mats);
    }
    if (v1 < skinTop - 0.004) addSkin(parent, edge, u0, u1, v1, skinTop, t, band, mats);
    cursor = Math.max(cursor, u1);
  }
  if (edge.len - cursor > 0.004) {
    addSkin(parent, edge, cursor, edge.len, 0, skinTop, t, band, mats);
  }

  // balok atas & bawah (di luar permukaan panel)
  const railOffset = f / 2 + 0.001;
  addBeam(parent, edge, 0, edge.len, FLOOR_THICKNESS, FLOOR_THICKNESS + f, f, mats.holo, railOffset);
  addBeam(parent, edge, 0, edge.len, h - f, h, f, mats.holo, railOffset);

  // garis aksen mustard tepat di garis dua warna (sentuhan retro), terputus di
  // bukaan yang melewati garis itu (mis. pintu S4). Dinding bukaan (S6) dilewati
  // karena tepinya sudah ditutup balok holo.
  if (!openTop) {
    let cur = 0;
    const segs = [];
    for (const o of list) {
      if (o.v0 >= band - 0.02 || o.v1 <= band + 0.02) continue; // tidak memotong garis
      segs.push([cur, clamp(o.u0, 0, edge.len)]);
      cur = Math.max(cur, clamp(o.u1, 0, edge.len));
    }
    segs.push([cur, edge.len]);
    for (const [u0, u1] of segs) {
      if (u1 - u0 > 0.05) {
        addBeam(parent, edge, u0, u1, band - 0.014, band + 0.014, 0.012, mats.trim, 0.006);
      }
    }
  }

  // tutup atas dinding setengah tinggi (tepi bukaan bar)
  if (openTop) {
    const capH = Math.max(0.04, f * 0.8);
    addBeam(
      parent,
      edge,
      0,
      edge.len,
      band - capH + 0.006,
      band + 0.006,
      t + 0.03,
      mats.holo,
      -t / 2,
    );
  }

  // tiang/stud vertikal tiap ~1,2 m (lewati area bukaan)
  const studW = f * 0.9;
  const studTop = openTop ? band : h;
  for (let u = options.studs === false ? edge.len : 1.1; u < edge.len - 0.35; u += 1.15) {
    const blocked = list.some((o) => u > o.u0 - 0.08 && u < o.u1 + 0.08);
    if (blocked) continue;
    const pos = placeOnEdge(edge, u, Math.max(studW, f) * 0.42);
    addBox(
      parent,
      mats.holo,
      studW,
      studTop - FLOOR_THICKNESS,
      studW,
      pos.x,
      (studTop + FLOOR_THICKNESS) / 2,
      pos.z,
      pos.rotY,
    );
  }
}

/**
 * Daun dinding atas (pita sage) dibuka ke atas: berengsel di ambang atas,
 * miring keluar sebagai kanopi di atas bukaan bar, ditahan dua batang penyokong.
 */
function buildAwning(parent, edge, h, t, f, mats) {
  const depth = 2.0; // kanopi depan: menjorok 2 m dari dinding
  const len = edge.len;
  // hampir mendatar: daun atas jadi kanopi lebar yang menjorok ke depan
  const angle = THREE.MathUtils.degToRad(82);
  const hingeOut = f + 0.006; // tepat di luar balok ambang atas

  const hinge = placeOnEdge(edge, 0, hingeOut);
  const g = new THREE.Group();
  g.name = 'awning';
  g.position.set(hinge.x, h - 0.004, hinge.z);
  g.rotation.y = hinge.rotY;
  parent.add(g);

  // daun kanopi: x 0..len, gantung ke bawah dari engsel, tebal ke dalam
  const panel = new THREE.Group();
  panel.rotation.x = -angle;
  g.add(panel);

  // muka atas kanopi hitam (silhouette gelap), seperti atap kios di referensi
  addBox(panel, mats.canopy, len - 0.02, depth - 0.02, t, len / 2, -depth / 2, -t / 2);

  // langit-langit kayu di sisi bawah kanopi (warm wood soffit ala referensi)
  addBox(panel, mats.soffit, len - 0.16, depth - 0.14, 0.012, len / 2, -depth / 2, -t - 0.007);
  // strip lampu hangat di tepi luar soffit
  addBox(panel, mats.bulb, len - 0.24, 0.016, 0.02, len / 2, -depth + 0.075, -t - 0.021);
  // lis hitam tipis di tepi dalam soffit
  addBox(panel, mats.holo, len - 0.1, 0.04, 0.03, len / 2, -0.03, -t - 0.02);

  // rangka tepi daun kanopi
  addBox(panel, mats.holo, 0.055, depth, t + 0.014, 0.0275, -depth / 2, -t / 2);
  addBox(panel, mats.holo, 0.055, depth, t + 0.014, len - 0.0275, -depth / 2, -t / 2);
  addBox(panel, mats.holo, len - 0.1, 0.055, t + 0.014, len / 2, -depth + 0.0275, -t / 2);
  // tanpa rusuk melintang di tengah kanopi (batang besi di bawah soffit)

  // tanpa tabung engsel melintang di ambang: batang besi itu menonjol di
  // atas bukaan bar (permintaan: hilangkan)

  // lampu bulat hangat di bawah soffit kanopi
  for (const u of [0.2, 0.4, 0.6, 0.8]) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 10), mats.bulb);
    bulb.position.set(len * u, -depth * 0.55, -t - 0.045);
    bulb.castShadow = false;
    panel.add(bulb);
  }

  // tanpa penyokong diagonal dari ambang ke daun kanopi: batang besi itu
  // melintang di tengah bukaan bar dan ujungnya menembus kanopi
  // (permintaan: hilangkan)
}

/**
 * Wordmark di fasad depan (S6): huruf timbul 3D (channel letter) berdiri di
 * atas bibir atap. Bentuk huruf diambil dari berkas logo, jadi fontnya tidak
 * berubah. Muka huruf menyala, dinding huruf gelap sebagai bingkai. Satu
 * papan hanya punya satu muka, jadi tidak ada huruf kembar di punggungnya.
 */
function buildFrontSign(parent, edge, h, t, mats) {
  const { w: signW, h: signH } = frontSignSize(edge.len);
  const y0 = h + 0.1; // pangkal huruf, sedikit di atas garis atap
  const out = t / 2 + 0.05;
  const mid = edge.len / 2;

  const face = placeOnEdge(edge, mid, out);
  const sign = buildChannelSign({
    width: signW,
    height: signH,
    depth: 0.07,
    faceMat: mats.signFace,
    frameMat: mats.signFrame,
    backMat: mats.signBack,
    haloMat: mats.signHalo,
  });
  sign.position.set(face.x, y0, face.z);
  sign.rotation.y = face.rotY;
  parent.add(sign);

  // dua kaki tipis dari bibir atap ke dasar huruf
  for (const u of [mid - signW * 0.3, mid + signW * 0.3]) {
    const p = placeOnEdge(edge, u, out - 0.03);
    addBox(parent, mats.holo, 0.035, y0 - h, 0.035, p.x, (h + y0) / 2, p.z, p.rotY);
  }
}

/**
 * Papan nama kedua di atas pintu masuk (S4), menghadap ke sisi seberang
 * fasad depan. Bentuknya sama: huruf timbul 3D dengan muka menyala.
 */
function buildEntranceSign(parent, edge, h, t, mats, u, size) {
  // ukuran huruf sengaja sama dengan wordmark di atas bukaan bar, jadi lebar
  // dan tingginya diambil dari ukuran papan fasad depan (bukan rasio sendiri)
  const w = Math.min(size.w, edge.len * 0.94);
  const hh = (w / size.w) * size.h;
  const y0 = h + 0.08;
  const out = t / 2 + 0.05;
  const p = placeOnEdge(edge, u, out);

  const sign = buildChannelSign({
    width: w,
    height: hh,
    depth: 0.06,
    faceMat: mats.signFace,
    frameMat: mats.signFrame,
    backMat: mats.signBack,
    haloMat: mats.signHalo,
  });
  sign.name = 'entrance-sign';
  sign.position.set(p.x, y0, p.z);
  sign.rotation.y = p.rotY;
  parent.add(sign);

  // dua kaki tipis dari bibir atap ke dasar huruf
  for (const du of [-w * 0.3, w * 0.3]) {
    const q = placeOnEdge(edge, u + du, out - 0.03);
    addBox(parent, mats.holo, 0.03, y0 - h, 0.03, q.x, (h + y0) / 2, q.z, q.rotY);
  }
}

/* ------------------------------------------------------------ kode sisi */

/** Sisi fasad depan (sisi panjang 5,5 m): bukaan bar + kanopi + papan nama. */
const FRONT_EDGE = 5;

/**
 * Kulkas showcase satu pintu di pojok kasir. Muka pintunya sejajar dinding
 * luar S6, jadi isinya bisa dijangkau dari bukaan bar. Dinding bar setinggi
 * 1 m dipotong di posisi ini, sedikit lebih lebar dari badannya.
 */
const FRIDGE = {
  z0: -1.52, // sisi belakang kulkas, ke arah dapur
  z1: -0.92, // sisi dekat sudut kasir
  depth: 0.46,
  height: 1.62, // diukur dari lantai dalam
  notch0: -1.58, // tepi potongan dinding bar
  notch1: -0.86,
};

/**
 * Counter bar dan seluruh peralatan kopi digeser ke belakang sejauh ini
 * (meter) supaya kulkas dapat tempat di pojok kasir.
 */
const BAR_SHIFT = 1.12;

/** Ukuran wordmark fasad depan; rasionya 4:1 mengikuti canvas tekstur. */
function frontSignSize(edgeLen) {
  const w = Math.min(2.8, edgeLen * 0.52);
  return { w, h: w / 4 };
}

/** Nama tiap sisi mengikuti urutan poligon tapak (S1..S6). */
const SIDE_NAMES = [
  'samping · kasir + PPOB',
  'ujung kanan · area PPOB',
  'lekuk dalam',
  'sisi masuk · pintu · deck',
  'ujung belakang · dapur',
  'depan · bukaan bar',
];

function fmtLen(v) {
  return `${v.toFixed(2).replace('.', ',')} m`;
}

/** Label kode sisi (sprite) melayang di luar tiap dinding, sejajar tepi atas. */
function addSideLabels(parent, edges, h, mats, labelY = () => h + 0.34) {
  return edges.map((edge, i) => {
    const code = `S${i + 1}`;
    const pos = placeOnEdge(edge, edge.len / 2, 0.62);
    const sprite = new THREE.Sprite(mats.sideLabel(code, fmtLen(edge.len)));
    const w = 0.74;
    sprite.scale.set(w, w * (200 / 340), 1);
    sprite.position.set(pos.x, labelY(i), pos.z);
    sprite.name = `side-${code}`;
    parent.add(sprite);
    return { code, name: SIDE_NAMES[i], length: edge.len };
  });
}

/* ------------------------------------------------------------------ badan */

export function buildModel(rawParams, mats) {
  const p = normalizeParams(rawParams);
  const group = new THREE.Group();
  group.name = 'coffehub';

  const a = p.mainLength;
  const b = p.mainWidth;
  const c = p.sideWidth;
  const d = b + p.sideLength;
  const h = p.height;
  const t = p.wallThickness;
  const f = p.frameSize;

  const pts = footprintPoints(p);
  const innerPts = offsetPolygon(pts, t);
  const area = polygonArea(pts);
  const innerArea = polygonArea(innerPts);
  const clearHeight = h - FLOOR_THICKNESS - ROOF_THICKNESS;

  // alas / lantai 100 mm (sedikit menonjol sebagai plint)
  addSlab(group, offsetPolygon(pts, -0.02), FLOOR_THICKNESS, 0, mats.plinth);
  // finish lantai dalam (kayu)
  addFloorFinish(group, innerPts, FLOOR_THICKNESS + 0.003, mats.floor);

  // --- bukaan
  const doorW = Math.min(0.95, p.sideLength * 0.45);
  const doorU0 = Math.min(0.72, (p.sideLength - doorW) / 2);
  const doorU1 = doorU0 + doorW;
  const doorV0 = FLOOR_THICKNESS;
  const doorV1 = Math.min(h - 0.14, FLOOR_THICKNESS + 1.95);

  const doorRect = { u0: doorU0, u1: doorU1, v0: doorV0, v1: doorV1 };

  const edges = pts.map((A, i) => makeEdge(A, pts[(i + 1) % pts.length]));
  // jendela bulat tembus pandang di S1 (bukaan selebar diameter, setinggi dinding)
  const porthole = { r: 0.42, u: a * 0.24, y: Math.min(1.34, h - 0.42 - 0.14) };

  // jendela layanan PPOB di ujung S2: kotak, tembus pandang, di atas meja kasir
  const s2Len = Math.hypot(...sub2(pts[2], pts[1]));
  const ppobWin = {
    u0: s2Len / 2 - 0.49,
    u1: s2Len / 2 + 0.49,
    v0: h * 0.55,
    v1: h * 0.85,
  };

  // sisi dalam lekuk (S3) ikut dicat tosca PPOB supaya warnanya menyambung
  // dengan ujung S2, jadi kulit dinding dasarnya tidak dibuat
  const s3Len = Math.hypot(...sub2(pts[3], pts[2]));

  const openings = [
    [
      { u0: porthole.u - porthole.r, u1: porthole.u + porthole.r, v0: 0, v1: h },
      { u0: a * 0.5, u1: a, v0: 0, v1: h },
    ],
    [{ u0: 0, u1: s2Len, v0: 0, v1: h }],
    [{ u0: 0, u1: s3Len, v0: 0, v1: h }],
    [doorRect],
    [],
    [],
  ];

  // S6 (indeks 5, sisi panjang kiri) dibuka ke atas; pita atasnya jadi kanopi.
  // S1, S2, S3, S4, dan S5 dibiarkan bersih tanpa tiang bantu di tengah dinding;
  // tinggal tiang sudut + balok rangka yang menahan panel.
  const OPEN_TOP_EDGES = new Set([FRONT_EDGE]);
  const NO_STUD_EDGES = new Set([0, 1, 2, 3, 4]);

  // S6 dipotong di pojok kasir supaya kulkas showcase bisa dijangkau dari luar
  const frontEdge = edges[FRONT_EDGE];
  const notchA = frontEdge.len + FRIDGE.notch0;
  const notchB = frontEdge.len + FRIDGE.notch1;

  edges.forEach((edge, i) => {
    if (i === FRONT_EDGE) {
      for (const part of [subEdge(edge, 0, notchA), subEdge(edge, notchB, edge.len)]) {
        buildWallEdge(group, part, h, t, f, mats, [], { openTop: true, studs: false });
      }
      // tiang tipis di kedua tepi potongan, jadi ujung dinding terlihat rapi
      for (const u of [notchA, notchB]) {
        const pos = placeOnEdge(edge, u, t / 2);
        addBox(
          group,
          mats.holo,
          0.05,
          h / 2 - FLOOR_THICKNESS,
          0.05,
          pos.x,
          (h / 2 + FLOOR_THICKNESS) / 2,
          pos.z,
          pos.rotY,
        );
      }
      return;
    }
    buildWallEdge(group, edge, h, t, f, mats, openings[i], {
      openTop: OPEN_TOP_EDGES.has(i),
      studs: !NO_STUD_EDGES.has(i),
    });
  });
  for (const i of OPEN_TOP_EDGES) buildAwning(group, edges[i], h, t, f, mats);

  // tiang sudut 80x80 di setiap titik poligon
  const post = Math.max(0.08, f);
  for (const [x, z] of pts) {
    addBox(
      group,
      mats.holo,
      post,
      h - FLOOR_THICKNESS,
      post,
      x,
      (h + FLOOR_THICKNESS) / 2,
      z,
    );
  }

  // jendela bulat tunggal di sisi kiri (tembus pandang) + kusen pintu
  buildRoundWindow(group, edges[0], h, t, mats, porthole);
  // pintu belakang (S4) memakai seng cat seperti dinding, bukan kaca
  addOpeningTrim(group, edges[3], doorRect, t, f, mats, {
    handle: { u: doorU1 - 0.13, v: doorV0 + 0.92, height: 0.34 },
    panel: mats.sheetBottom,
  });

  // --- rangka atap + seng atap (bisa disembunyikan)
  const roof = new THREE.Group();
  roof.name = 'roof';
  addSlab(roof, pts, ROOF_THICKNESS, h - ROOF_THICKNESS, mats.roofSheet);
  // bibir atap hitam tebal mengelilingi seng (silhouette kios di referensi)
  const fascia = Math.max(0.05, f * 0.92);
  for (const edge of edges) {
    addBeam(roof, edge, 0, edge.len, h - 0.015, h + fascia - 0.015, fascia, mats.holo, f / 2 + 0.002);
  }
  // tanpa rusuk/purlin melintang di bawah atap: batang besi itu terlihat
  // menggantung di ruang bar (permintaan: hilangkan)
  group.add(roof);

  // --- kode sisi S1..S6 (label S6 dinaikkan agar tidak menutupi papan nama)
  const signSize = frontSignSize(edges[FRONT_EDGE].len);
  const sides = addSideLabels(group, edges, h, mats, (i) =>
    i === FRONT_EDGE ? h + 0.1 + signSize.h + 0.42 : h + 0.34,
  );

  // --- interior: kasir · bar · dapur, sekat + ruang PPOB di lengan utama
  buildInterior(group, p, mats, t);
  buildInteriorLining(group, p, mats, { doorU0, doorU1 });
  buildPartition(group, p, mats);
  buildKitchen(group, p, mats);
  buildBarista(group, p, mats);
  const updateScreens = buildBarScreens(group, p, mats);
  buildBarSinks(group, p, mats);
  buildCashier(group, p, mats);
  buildFridge(group, mats);
  buildPpob(group, p, mats);
  buildPpobPaint(group, edges, p, mats, ppobWin);

  // --- deck pintu (S4), lalu papan nama di fasad depan (S6)
  buildEntrance(group, p, mats, { doorU0, doorU1, doorW, h, t });
  buildFrontSign(group, edges[FRONT_EDGE], h, t, mats);
  // papan nama kembar di atas pintu masuk, berseberangan dengan fasad depan
  buildEntranceSign(group, edges[3], h, t, mats, (doorU0 + doorU1) / 2, signSize);
  buildFrontYard(group, edges[FRONT_EDGE], h, mats);
  buildPpobStand(group, p, mats);

  // --- wastafel luar di ujung belakang (S5, sisi dapur)
  buildWashStation(group, edges[4], h, mats);

  // cahaya hangat di bawah kanopi depan
  const glowAt = placeOnEdge(edges[FRONT_EDGE], edges[FRONT_EDGE].len / 2, 0.5);
  const glow = new THREE.PointLight(0xffb173, 3.0, 5.0, 2);
  glow.position.set(glowAt.x, h - 0.32, glowAt.z);
  group.add(glow);

  // --- kontainer diangkat 300 mm: semua bagian kontainer (dinding, atap,
  // interior, deck) naik, sementara gravel dan dudukan beton tetap di tanah.
  for (const child of [...group.children]) {
    if (
      child.name === 'yard-pad' ||
      child.name === 'yard-ground' ||
      child.name === 'grade-base' ||
      child.name === 'ppob-stand-ground' ||
      child.name === 'wash-station'
    )
      continue;
    child.position.y += BASE_LIFT;
  }
  buildFootings(group, pts, edges, mats);

  const metrics = {
    width: Math.max(a, d),
    depth: Math.min(a, d),
    height: h,
    area,
    volume: innerArea * Math.max(0.2, clearHeight),
    frameMm: Math.round(f * 1000),
    wallMm: Math.round(t * 1000),
  };

  group.traverse((obj) => {
    if (!obj.isMesh) return;
    const transparent = Array.isArray(obj.material)
      ? obj.material.some((m) => m.transparent)
      : obj.material.transparent;
    obj.castShadow = !transparent;
    obj.receiveShadow = true;
  });

  // footprint dipakai lanskap untuk menyembunyikan pohon yang benar-benar
  // menabrak tapak bangunan (bukan seluruh bounding box termasuk deck/tanda)
  group.userData = { metrics, roof, params: p, sides, footprint: pts, updateScreens };
  return group;
}

/* --------------------------------------------------------------- interior */

function buildInterior(parent, p, mats, t) {
  const y0 = FLOOR_THICKNESS;
  const a = p.mainLength;
  const b = p.mainWidth;
  const c = p.sideWidth;
  const d = b + p.sideLength;

  // --- counter bar S6 memakai kedalaman bar yang sama
  const barDepth = Math.min(0.52, b * 0.36);

  // --- bar counter di sepanjang bukaan S6, penuh dari depan sampai belakang
  // ujung depan counter mundur BAR_SHIFT supaya pojok kasir dipakai kulkas
  const bar6Z0 = -(t + barDepth + 0.06) - BAR_SHIFT;
  const bar6Z1 = Math.min(-(d - t), bar6Z0 - 0.8);
  const bar6Len = bar6Z0 - bar6Z1;
  const bar6Zc = (bar6Z0 + bar6Z1) / 2;
  const bar6BodyH = 0.92;
  const bar6Depth = 0.37;
  const bar6TopDepth = 0.5;

  addBox(
    parent,
    mats.counterBody,
    bar6Depth,
    bar6BodyH,
    bar6Len,
    t + bar6Depth / 2,
    y0 + bar6BodyH / 2,
    bar6Zc,
  );
  addBox(
    parent,
    mats.counterTop,
    bar6TopDepth,
    0.05,
    bar6Len + 0.02,
    t - 0.03 + bar6TopDepth / 2,
    y0 + bar6BodyH + 0.025,
    bar6Zc,
  );

  // --- counter bar kedua di LUAR kontainer: papan lipat yang melayang,
  // menempel di dinding tanpa kaki/penopang/penyangga bawah, supaya bisa
  // dilipat ke atas seperti meja lipat.
  const outTopY = y0 + bar6BodyH + 0.025;
  addBox(
    parent,
    mats.counterTop,
    bar6TopDepth,
    0.05,
    bar6Len + 0.02,
    -bar6TopDepth / 2,
    outTopY,
    bar6Zc,
  );
  // engsel tipis di tepi dalam (menempel dinding), bukan penopang
  addBox(parent, mats.holo, 0.04, 0.07, bar6Len + 0.02, -0.02, outTopY - 0.005, bar6Zc);

  // --- peralatan bar (mesin espresso, grinder, cangkir, sirup)
  buildBarEquipment(parent, mats, 0.25, bar6Z0, y0 + bar6BodyH + 0.05);

  // --- lampu isi ruangan tanpa kanal lampu panjang di dinding
  // Titik cahayanya tetap di posisi lama supaya ruang bar tidak gelap.
  const barLight = new THREE.PointLight(0xffc98f, 0.45, 3.0, 2);
  barLight.position.set(c - t - 0.93, 1.24, bar6Zc);
  parent.add(barLight);

  const kitchenLight = new THREE.PointLight(0xffc98f, 0.45, 3.0, 2);
  kitchenLight.position.set(c / 2, 1.26, -(d - t - 0.93));
  parent.add(kitchenLight);
}

/**
 * Lapis kayu hangat pada dinding dalam lengan samping, supaya pandangan dari
 * bukaan bar tidak lagi menembus seng hijau (interior gelap-kayu ala referensi).
 */
function buildInteriorLining(parent, p, mats, { doorU0, doorU1 }) {
  const b = p.mainWidth;
  const c = p.sideWidth;
  const d = b + p.sideLength;
  const t = p.wallThickness;
  const yBottom = 1.0;
  const yTop = p.height - 0.02;
  const yMid = (yBottom + yTop) / 2;
  const hh = yTop - yBottom;

  // dinding S4 (x = c) dari dalam, dilewati di area pintu
  const doorZ0 = -(b + doorU0);
  const doorZ1 = -(b + doorU1);
  const segs = [
    [-b + 0.005, doorZ0 - 0.012],
    [doorZ1 + 0.012, -d + 0.005],
  ];
  for (const [z0, z1] of segs) {
    const len = Math.abs(z1 - z0);
    if (len < 0.03) continue;
    addBox(
      parent,
      mats.soffit,
      0.012,
      hh,
      len,
      c - t - 0.006,
      yMid,
      (z0 + z1) / 2,
    );
  }

  // dinding S5 (z = -d) dari dalam
  addBox(
    parent,
    mats.soffit,
    Math.max(0.2, c - 2 * t - 0.02),
    hh,
    0.012,
    c / 2,
    yMid,
    -d + t + 0.006,
  );
}

/* ------------------------------------------------------------ zona fungsi */

/**
 * Tiga fungsi kios (kiri -> kanan): kasir di ujung kiri lengan samping,
 * barista di tengah agak ke kanan, dapur di lengan utama (kanan). Lengan
 * utama dibagi dua oleh sekat: dapur di sisi kiri, ruang usaha PPOB di sisi
 * kanan, dihubungkan pintu dengan jendela kaca kotak.
 */

/** Posisi sekat: tepat di tengah sisi S1 (setengah panjang lengan utama). */
function partitionX(p) {
  return p.mainLength * 0.5;
}

/** Bidang tipis bertekstur (livery, poster, papan zona). */
function addPlate(parent, material, w, h, x, y, z, rotY = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = false;
  parent.add(mesh);
  return mesh;
}

/** Sekat dapur <-> PPOB + satu tiang pemisah di tengah sisi S1. */
function buildPartition(parent, p, mats) {
  const t = p.wallThickness;
  const xP = partitionX(p);
  const yBot = FLOOR_THICKNESS;
  const yTop = p.height - ROOF_THICKNESS - 0.006;
  const th = Math.max(0.05, Math.min(0.075, t * 1.15));
  const zA = -t;
  const zB = -(p.mainWidth - t);
  const span = Math.abs(zA - zB);
  const doorW = Math.min(0.64, span - 0.62);
  const doorC = (zA + zB) / 2;
  const dz0 = doorC + doorW / 2;
  const dz1 = doorC - doorW / 2;
  const dy1 = yBot + 1.74;

  const panel = (z0, z1, y0, y1) => {
    addBox(parent, mats.soffit, th, y1 - y0, Math.abs(z1 - z0), xP, (y0 + y1) / 2, (z0 + z1) / 2);
  };
  panel(zA, dz0, yBot, yTop);
  panel(dz1, zB, yBot, yTop);
  panel(dz0, dz1, dy1, yTop);

  // satu-satunya tiang pemisah: menumpu ujung sekat di tengah sisi S1
  addBox(parent, mats.holo, 0.07, yTop - yBot, 0.07, xP, (yBot + yTop) / 2, -t - 0.045);

  // kusen pintu penghubung
  for (const z of [dz0, dz1]) {
    addBox(parent, mats.holo, th + 0.02, dy1 - yBot + 0.03, 0.035, xP, (yBot + dy1) / 2, z);
  }
  addBox(parent, mats.holo, th + 0.02, 0.04, doorW + 0.06, xP, dy1 + 0.02, doorC);

  // daun pintu dengan jendela kaca kotak, terbuka sedikit ke arah PPOB
  const leafW = doorW - 0.04;
  const leafH = dy1 - yBot - 0.03;
  const leaf = new THREE.Group();
  leaf.position.set(xP, yBot + leafH / 2 + 0.01, dz1 + 0.02);
  leaf.rotation.y = THREE.MathUtils.degToRad(27);
  parent.add(leaf);

  const lz = leafW / 2;
  addBox(leaf, mats.soffit, 0.042, leafH, leafW, 0, 0, lz);

  // jendela kaca kotak di daun pintu
  const gy = 0.44;
  const gs = 0.30;
  const bar = 0.035;
  const pane = addBox(leaf, mats.glass, 0.012, gs, gs, 0, gy, lz);
  pane.castShadow = false;
  addBox(leaf, mats.holo, 0.05, bar, gs + 2 * bar, 0, gy + gs / 2 + bar / 2, lz);
  addBox(leaf, mats.holo, 0.05, bar, gs + 2 * bar, 0, gy - gs / 2 - bar / 2, lz);
  for (const dz of [-1, 1]) {
    addBox(leaf, mats.holo, 0.05, gs, bar, 0, gy, lz + dz * (gs / 2 + bar / 2));
  }

  // gagang pintu
  addBox(leaf, mats.holo, 0.03, 0.16, 0.025, 0.045, 0, leafW - 0.07);
}

/** Dapur: ujung kiri lengan samping, counter stainless di dinding S5. */
function buildKitchen(parent, p, mats) {
  const t = p.wallThickness;
  const c = p.sideWidth;
  const d = p.mainWidth + p.sideLength;
  const y0 = FLOOR_THICKNESS;
  const bodyH = 0.86;
  const topY = y0 + bodyH + 0.05;
  const zW = -(d - t); // muka dalam dinding S5

  // counter mulai setelah counter bar S6 (kedalaman 0,5 m)
  const cx0 = t + 0.5;
  const cx1 = c - t - 0.03;
  const cw = (cx0 + cx1) / 2;
  const counterW = cx1 - cx0 - 0.04;

  // badan counter stainless dengan sudut tumpul (bukan kotak tajam)
  addRounded(parent, mats.counterBody, counterW, bodyH, 0.44, cw, y0 + bodyH / 2, zW + 0.23, 0.025);
  // muka depan: panel stainless dengan lis tipis
  addRounded(parent, mats.steel, counterW - 0.02, bodyH - 0.06, 0.012, cw, y0 + bodyH / 2, zW + 0.455, 0.01);
  // meja atas stainless
  addRounded(parent, mats.counterTop, counterW + 0.02, 0.04, 0.52, cw, topY - 0.02, zW + 0.26, 0.012);
  // lis depan meja atas
  addBox(parent, mats.holo, counterW + 0.02, 0.015, 0.012, cw, topY - 0.05, zW + 0.52);

  // --- kompor gas 4 tungku di sisi kanan counter ---
  const hx = cx1 - 0.34;
  const hz = zW + 0.27;
  const cookW = 0.52;
  const cookD = 0.46;
  // badan kompor stainless
  addRounded(parent, mats.steel, cookW, 0.06, cookD, hx, topY + 0.03, hz, 0.015);
  // grate besi di atas kompor
  for (const dz of [-0.13, 0.13]) {
    addBox(parent, mats.holo, cookW - 0.06, 0.008, 0.014, hx, topY + 0.065, hz + dz);
  }
  for (const dx of [-0.17, 0.17]) {
    addBox(parent, mats.holo, 0.014, 0.008, cookD - 0.06, hx + dx, topY + 0.065, hz);
  }
  // 4 burner: ring luar + ring dalam + tutup tengah
  for (const dx of [-0.17, 0.17]) {
    for (const dz of [-0.13, 0.13]) {
      const outer = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.009, 8, 24), mats.holo);
      outer.rotation.x = -Math.PI / 2;
      outer.position.set(hx + dx, topY + 0.072, hz + dz);
      parent.add(outer);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.007, 8, 20), mats.steel);
      inner.rotation.x = -Math.PI / 2;
      inner.position.set(hx + dx, topY + 0.072, hz + dz);
      parent.add(inner);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 12), mats.holo);
      cap.position.set(hx + dx, topY + 0.078, hz + dz);
      parent.add(cap);
    }
  }
  // kenop kompor di muka (4 kenop bulat + 1 kenop oven)
  for (let i = 0; i < 4; i++) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.022, 16), mats.holo);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(hx - 0.2 + i * 0.13, topY - 0.02, zW + 0.5);
    parent.add(knob);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 8, 16), mats.steel);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(hx - 0.2 + i * 0.13, topY - 0.02, zW + 0.5);
    parent.add(ring);
  }
  // panci + wajan di atas kompor
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.09, 0.13, 20), mats.steel);
  pot.position.set(hx - 0.17, topY + 0.14, hz - 0.13);
  parent.add(pot);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.103, 0.103, 0.012, 20), mats.holo);
  lid.position.set(hx - 0.17, topY + 0.21, hz - 0.13);
  parent.add(lid);
  const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.045, 20), mats.holo);
  pan.position.set(hx + 0.17, topY + 0.09, hz + 0.13);
  parent.add(pan);
  const panHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.16, 8), mats.steel);
  panHandle.rotation.z = Math.PI / 2;
  panHandle.position.set(hx + 0.27, topY + 0.09, hz + 0.13);
  parent.add(panHandle);

  // --- oven di bawah kompor ---
  const ovenW = cookW + 0.02;
  const ovenH = 0.52;
  const ovenTop = y0 + ovenH;
  addRounded(parent, mats.steel, ovenW, ovenH, cookD + 0.02, hx, y0 + ovenH / 2, hz, 0.015);
  // pintu oven dengan jendela kaca
  addRounded(parent, mats.glass, ovenW - 0.08, ovenH - 0.12, 0.012, hx, y0 + ovenH / 2 - 0.02, zW + 0.53, 0.008);
  // bingkai pintu oven
  for (const dz of [-1, 1]) {
    addBox(parent, mats.holo, ovenW - 0.06, 0.018, 0.012, hx, y0 + (dz > 0 ? ovenH - 0.08 : 0.08), zW + 0.525);
  }
  for (const dx of [-1, 1]) {
    addBox(parent, mats.holo, 0.018, ovenH - 0.12, 0.012, hx + dx * (ovenW / 2 - 0.04), y0 + ovenH / 2 - 0.02, zW + 0.525);
  }
  // gagang pintu oven (batang horizontal)
  const ovenHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, ovenW - 0.12, 12), mats.holo);
  ovenHandle.rotation.z = Math.PI / 2;
  ovenHandle.position.set(hx, y0 + ovenH - 0.1, zW + 0.56);
  parent.add(ovenHandle);
  // kenop oven di muka
  const ovenKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 14), mats.holo);
  ovenKnob.rotation.x = Math.PI / 2;
  ovenKnob.position.set(hx + 0.16, y0 + ovenH - 0.06, zW + 0.5);
  parent.add(ovenKnob);

  // --- kulkas bawah counter di sisi kiri (pengganti bak cuci) ---
  const fx = cx0 + 0.22;
  const fridgeW = 0.42;
  const fridgeH = bodyH;
  addRounded(parent, mats.steel, fridgeW, fridgeH, 0.44, fx, y0 + fridgeH / 2, zW + 0.23, 0.02);
  // pintu kulkas dengan gagang vertikal
  addBox(parent, mats.holo, 0.012, fridgeH - 0.1, fridgeW - 0.04, fx + fridgeW / 2 + 0.006, y0 + fridgeH / 2, zW + 0.44);
  const fridgeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.26, 8), mats.holo);
  fridgeHandle.position.set(fx + fridgeW / 2 + 0.02, y0 + fridgeH / 2, zW + 0.44);
  parent.add(fridgeHandle);
  // garis pemisah pintu kulkas (freezer atas)
  addBox(parent, mats.holo, 0.012, 0.012, fridgeW - 0.08, fx + fridgeW / 2 + 0.006, y0 + fridgeH - 0.14, zW + 0.44);

  // --- prep area: talenan + pisau + mangkuk di sisi kiri counter ---
  const px = (cx0 + hx) / 2 - 0.1;
  const pz = zW + 0.24;
  addBox(parent, mats.board, 0.3, 0.012, 0.22, px, topY + 0.006, pz);
  // pisau
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.006, 0.16), mats.steel);
  blade.position.set(px + 0.05, topY + 0.018, pz);
  blade.rotation.y = 0.4;
  parent.add(blade);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.09, 8), mats.counterBody);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(px + 0.14, topY + 0.018, pz);
  parent.add(handle);
  // mangkuk
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.05, 16), mats.cup);
  bowl.position.set(px - 0.06, topY + 0.03, pz + 0.0);
  parent.add(bowl);

  // --- range hood di atas kompor ---
  addRounded(parent, mats.steel, cookW + 0.1, 0.12, cookD + 0.08, hx, topY + 0.5, hz, 0.015);
  // cerobong ke atas
  addBox(parent, mats.steel, 0.20, 0.32, 0.20, hx, topY + 0.72, hz);
  // lampu di bawah hood
  const hoodLight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.01, 0.08), mats.bulb);
  hoodLight.position.set(hx, topY + 0.44, hz);
  parent.add(hoodLight);

  // panel belakang kompor (backsplash)
  addBox(parent, mats.steel, counterW + 0.04, 0.46, 0.012, cw, topY + 0.23, zW + 0.012);

  // papan zona di muka counter bar, ujung kiri
  addPlate(parent, mats.zonePlate('DAPUR'), 0.34, 0.13, t - 0.006, 0.72, -5.06, -Math.PI / 2);
}

/** Barista: mesin espresso, grinder, cangkir di counter S6 kanan-tengah. */
function buildBarista(parent, p, mats) {
  const t = p.wallThickness;
  const topY = FLOOR_THICKNESS + 0.92 + 0.05;
  const cx = t + 0.22;
  // mesin espresso ikut digeser ke belakang bersama counter bar
  const mz = -(p.mainWidth + 0.55 + BAR_SHIFT);

  addRounded(parent, mats.steel, 0.30, 0.04, 0.44, cx, topY + 0.02, mz, 0.012);
  addRounded(parent, mats.machine, 0.30, 0.24, 0.44, cx, topY + 0.16, mz, 0.04);
  addRounded(parent, mats.steel, 0.32, 0.022, 0.46, cx, topY + 0.29, mz, 0.01);
  addRounded(parent, mats.accent, 0.016, 0.035, 0.12, cx - 0.155, topY + 0.2, mz, 0.006);

  // dua group head + portafilter menghadap jalan
  for (const dz of [-0.11, 0.11]) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 16), mats.holo);
    head.rotation.z = Math.PI / 2;
    head.position.set(cx - 0.17, topY + 0.10, mz + dz);
    parent.add(head);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.05, 10), mats.machine);
    spout.position.set(cx - 0.17, topY + 0.04, mz + dz);
    parent.add(spout);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.11, 8), mats.counterBody);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(cx - 0.09, topY + 0.085, mz + dz);
    parent.add(handle);
  }
  addRounded(parent, mats.holoLight, 0.16, 0.02, 0.34, cx - 0.15, topY + 0.01, mz, 0.006);

  // steam wand
  const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 8), mats.machine);
  wand.position.set(cx - 0.12, topY + 0.15, mz + 0.23);
  wand.rotation.z = 0.3;
  parent.add(wand);

  // grinder + hopper
  addRounded(parent, mats.counterBody, 0.18, 0.30, 0.20, cx, topY + 0.15, mz - 0.42, 0.03);
  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.045, 0.15, 18), mats.glass);
  hopper.position.set(cx, topY + 0.375, mz - 0.42);
  parent.add(hopper);
  const hopperLid = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.01, 18), mats.holo);
  hopperLid.position.set(cx, topY + 0.455, mz - 0.42);
  parent.add(hopperLid);

  // cangkir + pitcher
  for (let i = 0; i < 3; i++) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.026, 0.055, 14), mats.cup);
    cup.position.set(cx + 0.06, topY + 0.028, mz + 0.34 + i * 0.085);
    parent.add(cup);
  }
  const pitcher = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.042, 0.12, 14), mats.machine);
  pitcher.position.set(cx + 0.09, topY + 0.06, mz + 0.62);
  parent.add(pitcher);

  // papan zona di bawah mesin (papan kapur fasad ada di z = -2,75)
  addPlate(parent, mats.zonePlate('BAR'), 0.34, 0.13, t - 0.006, 0.72, mz + 0.02, -Math.PI / 2);
}

/**
 * Papan menu digital di dinding belakang bar (sisi dalam S4). Tiga layar
 * dipasang rapat tanpa bezel, jadi tampak seperti satu dinding video, dan
 * isinya bergerak: menu berganti dengan silang-lerut, baris promosi berjalan,
 * serta kilau cahaya menyapu layar.
 */
const SCREEN_W = 0.58; // lebar satu layar (m), 16:9
const SCREEN_H = (SCREEN_W * 9) / 16;
const SCREEN_Y = 1.65; // titik tengah baris layar, sedikit di bawah atap

// dua layar di kiri pintu, satu layar di kanan pintu; z diset langsung
const BAR_SCREENS = [
  { z: -1.85, board: 0 }, // kanan pintu (sisi utara)
  { z: -3.55, board: 1 }, // kiri pintu (sisi selatan), layar pertama
  { z: -4.13, board: 2 }, // kiri pintu, layar kedua
];

const SCREEN_BOARDS = [
  {
    label: 'MENU',
    title: 'Kopi Harian',
    items: [
      ['Es Kopi Susu', '18K'],
      ['Americano', '15K'],
      ['Kopi Tubruk', '12K'],
    ],
  },
  {
    label: 'BEST SELLER',
    title: 'Signature',
    items: [
      ['Kopi Gula Aren', '20K'],
      ['Caramel Latte', '22K'],
      ['Matcha Latte', '23K'],
    ],
  },
  {
    label: 'PROMO HARI INI',
    title: 'Paket Hemat',
    items: [
      ['Kopi + Croissant', '25K'],
      ['Kopi + Donat', '22K'],
      ['2 Es Kopi Susu', '30K'],
    ],
  },
  {
    label: 'ICE SERIES',
    title: 'Segar Dingin',
    items: [
      ['Es Kopi Pandan', '21K'],
      ['Cold Brew', '20K'],
      ['Es Cokelat', '19K'],
    ],
  },
];

// ukuran kanvas layar (logis 640x360, diskalakan saat digambar)
const SCREEN_CANVAS_W = 480;
const SCREEN_CANVAS_H = 270;
const SCREEN_LOGICAL_W = 640;
const SCREEN_LOGICAL_H = 360;
const SCREEN_FPS = 15; // teks bergerak tetap halus, beban GPU tetap ringan
const SCREEN_CYCLE = 8; // detik per menu
const SCREEN_FADE = 0.9; // detik silang-lerut

// teks promosi yang berjalan di kaki layar
const SCREEN_TICKER =
  'PROMO HARI INI · KOPI + CROISSANT 25K · ES KOPI SUSU 18K · GRATIS BIJI KOPI TIAP BELANJA 100K · BUKA 08.00–22.00 · ';

/** Lukis satu papan menu digital (latar gelap hangat, garis emas, cangkir). */
function drawBoardArt(ctx, board) {
  const W = SCREEN_LOGICAL_W;
  const H = SCREEN_LOGICAL_H;
  ctx.save();

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1a1512');
  bg.addColorStop(0.55, '#120e0c');
  bg.addColorStop(1, '#0b0908');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.76, H * 0.18, 8, W * 0.76, H * 0.18, 280);
  glow.addColorStop(0, 'rgba(255,182,92,0.24)');
  glow.addColorStop(1, 'rgba(255,182,92,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(216,176,113,0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, W - 32, H - 32);

  // label kecil di atas
  ctx.fillStyle = '#d8b071';
  ctx.font = '600 19px Arial, sans-serif';
  ctx.fillText(board.label, 44, 62);

  // judul serif
  ctx.fillStyle = '#f6ecd9';
  ctx.font = 'italic 600 40px Georgia, serif';
  ctx.fillText(board.title, 44, 108);

  // garis emas pendek di bawah judul
  ctx.strokeStyle = 'rgba(216,176,113,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(46, 122);
  ctx.lineTo(146, 122);
  ctx.stroke();

  // daftar menu + harga
  let y = 172;
  for (const [name, price] of board.items) {
    ctx.font = '500 23px Georgia, serif';
    ctx.fillStyle = '#efe2cd';
    ctx.fillText(name, 44, y);
    ctx.font = '600 22px Arial, sans-serif';
    ctx.fillStyle = '#f0bf74';
    ctx.textAlign = 'right';
    ctx.fillText(price, 386, y);
    ctx.textAlign = 'left';

    const nameW = 44 + ctx.measureText(name).width + 14;
    ctx.fillStyle = 'rgba(216,176,113,0.35)';
    for (let x = nameW; x < 330; x += 9) ctx.fillRect(x, y - 5, 2.5, 2.5);
    y += 54;
  }

  // cangkir: cincin emas + kopi + uap
  const cx = 512;
  const cy = 196;
  ctx.strokeStyle = 'rgba(216,176,113,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(216,176,113,0.3)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 66, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#f6ecd9';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(cx - 34, cy - 8, 60, 42, 9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 34, cy + 12, 15, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy + 22);
  ctx.lineTo(cx + 26, cy + 22);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(246,236,217,0.75)';
  ctx.lineWidth = 3;
  for (const dx of [-8, 6]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy - 20);
    ctx.bezierCurveTo(cx + dx - 10, cy - 32, cx + dx + 10, cy - 42, cx + dx, cy - 54);
    ctx.stroke();
  }

  // nama merek di bawah
  ctx.fillStyle = 'rgba(246,236,217,0.75)';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText('CoffeeHub.', 44, H - 36);
  ctx.fillStyle = 'rgba(216,176,113,0.6)';
  ctx.font = '600 15px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('SEJAK 2024 · KOPI LOKAL', W - 44, H - 36);
  ctx.textAlign = 'left';

  ctx.restore();
}

/** Baris promosi berjalan dari kanan ke kiri di kaki layar. */
function drawTicker(ctx, t) {
  const W = SCREEN_LOGICAL_W;
  const H = SCREEN_LOGICAL_H;
  const top = H - 52;

  ctx.save();
  ctx.fillStyle = 'rgba(9,7,6,0.86)';
  ctx.fillRect(0, top, W, 30);
  ctx.beginPath();
  ctx.rect(0, top, W, 30);
  ctx.clip();

  ctx.fillStyle = '#f0bf74';
  ctx.font = '600 17px Arial, sans-serif';
  const textW = ctx.measureText(SCREEN_TICKER).width;
  const speed = 62; // piksel logis per detik
  let x = -((t * speed) % textW);
  for (; x < W; x += textW) ctx.fillText(SCREEN_TICKER, x, top + 21);
  ctx.restore();
}

/** Kilau cahaya menyapu layar seperti iklan di pusat perbelanjaan. */
function drawShine(ctx, t) {
  const W = SCREEN_LOGICAL_W;
  const H = SCREEN_LOGICAL_H;
  const p = (t % 6.5) / 6.5;
  const x = -260 + p * (W + 520);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(x, 0, x + 220, H);
  g.addColorStop(0, 'rgba(255,214,150,0)');
  g.addColorStop(0.5, 'rgba(255,214,150,0.12)');
  g.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** Gambar satu bingkai layar: menu aktif, silang-lerut, promosi berjalan. */
function drawScreenFrame(screen, time) {
  const ctx = screen.ctx;
  const t = time + screen.offset;
  const cycle = t % SCREEN_CYCLE;
  const fadeStart = SCREEN_CYCLE - SCREEN_FADE;
  const mix = cycle > fadeStart ? (cycle - fadeStart) / SCREEN_FADE : 0;
  const step = Math.floor(t / SCREEN_CYCLE);
  const current = screen.boards[step % screen.boards.length];
  const next = screen.boards[(step + 1) % screen.boards.length];

  ctx.setTransform(
    SCREEN_CANVAS_W / SCREEN_LOGICAL_W,
    0,
    0,
    SCREEN_CANVAS_H / SCREEN_LOGICAL_H,
    0,
    0,
  );
  ctx.clearRect(0, 0, SCREEN_LOGICAL_W, SCREEN_LOGICAL_H);
  drawBoardArt(ctx, SCREEN_BOARDS[current]);
  if (mix > 0) {
    ctx.globalAlpha = mix;
    drawBoardArt(ctx, SCREEN_BOARDS[next]);
    ctx.globalAlpha = 1;
  }
  drawTicker(ctx, t);
  drawShine(ctx, t);
  screen.tex.needsUpdate = true;
}

/**
 * Wastafel dinding belakang bar, satu di kanan pintu dan satu di kiri pintu.
 * Bentuknya mengikuti wastafel luar (S5): bak stainless berongga dengan bibir
 * lipat, kran dinding leher angsa, saringan pembuangan, dan sabun gantung.
 * Versi ringkas: bak 0,30 m dalam (luar 0,38 m) dan moncong kran 0,22 m, jadi
 * jalur kerja barista tetap lega.
 */
const BAR_SINKS = [
  { z: -1.86, w: 0.6 }, // kanan pintu (sisi utara)
  { z: -3.71, w: 0.9 }, // kiri pintu (sisi selatan)
];

function buildBarSinks(parent, p, mats) {
  const xWall = p.sideWidth - p.wallThickness - 0.012; // muka dalam lapis kayu S4
  const floorY = FLOOR_THICKNESS;

  BAR_SINKS.forEach((sink) => {
    const isGlass = sink.w < 0.75; // kanan pintu: cuci gelas

    // grup lokal: +x mengikuti dinding, +z keluar dari dinding, y ke atas
    const g = new THREE.Group();
    g.name = isGlass ? 'bar-sink-glass' : 'bar-sink-dish';
    g.position.set(xWall, 0, sink.z);
    g.rotation.y = -Math.PI / 2;
    parent.add(g);

    const rimY = 0.95; // tinggi bibir bak
    const bw = isGlass ? 0.44 : 0.66; // lebar bak
    const bd = 0.30; // dalam bak (ringkas; wastafel luar 0,38 m)
    const apron = isGlass ? 0.16 : 0.2; // tinggi muka depan bak
    const rimW = 0.04; // lebar bibir lipat
    const z0 = 0.02; // sisi belakang bak (menempel dinding)
    const z1 = z0 + bd;
    const midZ = (z0 + z1) / 2;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);

    const panel = (mat, sx, sy, sz, x, y, z, r = 0.006) =>
      addRounded(g, mat, sx, sy, sz, x, y, z, r);
    const rod = (mat, a, b, r) => {
      const m = addRod(g, mat, a, b, r);
      m.castShadow = true;
      return m;
    };
    const wallDisc = (mat, r, t, x, y, z, seg = 20) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, seg), mat);
      m.rotation.x = Math.PI / 2;
      m.position.set(x, y, z);
      m.castShadow = true;
      g.add(m);
      return m;
    };

    /* --- backsplash stainless tipis di dinding --- */
    panel(mats.steel, bw + 0.1, 0.2, 0.022, 0, rimY + 0.1, 0.011, 0.006);

    /* --- bak stainless: dinding luar, dasar, bibir lipat, rongga dalam --- */
    const yMid = rimY - apron / 2 - 0.01;
    panel(mats.steel, bw, apron, 0.02, 0, yMid, z1 - 0.01, 0.008); // muka depan
    panel(mats.steel, bw, apron, 0.02, 0, yMid, z0 + 0.01, 0.008); // muka belakang
    panel(mats.steel, 0.02, apron, bd, -bw / 2 + 0.01, yMid, midZ, 0.008);
    panel(mats.steel, 0.02, apron, bd, bw / 2 - 0.01, yMid, midZ, 0.008);
    panel(mats.steel, bw - 0.04, 0.02, bd - 0.02, 0, rimY - apron - 0.01, midZ, 0.006);

    // bibir lipat mengelilingi lubang bak
    panel(mats.steel, bw, 0.03, rimW, 0, rimY - 0.015, z1 - rimW / 2, 0.01);
    panel(mats.steel, bw, 0.03, rimW, 0, rimY - 0.015, z0 + rimW / 2, 0.01);
    panel(mats.steel, rimW, 0.03, bd - rimW * 2, -bw / 2 + rimW / 2, rimY - 0.015, midZ, 0.01);
    panel(mats.steel, rimW, 0.03, bd - rimW * 2, bw / 2 - rimW / 2, rimY - 0.015, midZ, 0.01);

    // rongga bak: empat dinding tipis + dasar, jadi terlihat seperti bak asli
    const cx = bw / 2 - rimW - 0.005;
    const cz0 = z0 + rimW + 0.005;
    const cz1 = z1 - rimW - 0.005;
    const bowlH = apron - 0.03;
    const bowlY = rimY - 0.015 - bowlH / 2;
    panel(mats.steel, cx * 2, bowlH, 0.015, 0, bowlY, cz1 - 0.0075, 0.004);
    panel(mats.steel, cx * 2, bowlH, 0.015, 0, bowlY, cz0 + 0.0075, 0.004);
    panel(mats.steel, 0.015, bowlH, cz1 - cz0, -cx + 0.0075, bowlY, midZ, 0.004);
    panel(mats.steel, 0.015, bowlH, cz1 - cz0, cx - 0.0075, bowlY, midZ, 0.004);
    panel(mats.steel, cx * 2, 0.015, cz1 - cz0, 0, rimY - apron + 0.0075, midZ, 0.004);

    // lubang pembuangan + saringan stainless
    const drainY = rimY - apron + 0.016;
    addCylinder(g, mats.holo, 0.032, 0.032, 0.006, 0, drainY, midZ, 16);
    addCylinder(g, mats.chrome, 0.038, 0.038, 0.004, 0, drainY + 0.004, midZ, 20);
    rod(mats.chrome, V(-0.032, drainY + 0.007, midZ), V(0.032, drainY + 0.007, midZ), 0.003);
    rod(mats.chrome, V(0, drainY + 0.007, midZ - 0.032), V(0, drainY + 0.007, midZ + 0.032), 0.003);

    /* --- kran dinding leher angsa (ringkas: moncong 0,22 m) --- */
    wallDisc(mats.chrome, 0.045, 0.014, 0, rimY + 0.13, 0.014, 24); // roset dinding
    rod(mats.chrome, V(0, rimY + 0.13, 0.012), V(0, rimY + 0.13, 0.06), 0.02); // leher keluar dinding
    addCylinder(g, mats.chrome, 0.02, 0.02, 0.09, 0, rimY + 0.175, 0.06, 18); // badan kran
    addCylinder(g, mats.chrome, 0.024, 0.024, 0.012, 0, rimY + 0.225, 0.06, 18); // cincin penutup

    // pipa leher angsa: naik, melengkung ke depan, lalu turun ke bak
    const spout = new THREE.CatmullRomCurve3(
      [
        V(0, rimY + 0.22, 0.06),
        V(0, rimY + 0.3, 0.072),
        V(0, rimY + 0.335, 0.13),
        V(0, rimY + 0.3, 0.19),
        V(0, rimY + 0.245, 0.215),
        V(0, rimY + 0.2, 0.22),
      ],
      false,
      'centripetal',
    );
    const spoutMesh = new THREE.Mesh(new THREE.TubeGeometry(spout, 40, 0.012, 10, false), mats.chrome);
    spoutMesh.castShadow = true;
    g.add(spoutMesh);

    // aerator (kepala keran) di ujung pipa
    addCylinder(g, mats.chrome, 0.015, 0.017, 0.034, 0, rimY + 0.183, 0.22, 16);
    addCylinder(g, mats.holo, 0.012, 0.012, 0.004, 0, rimY + 0.165, 0.22, 14);

    // tuas pengatur air
    rod(mats.chrome, V(0, rimY + 0.22, 0.06), V(0.05, rimY + 0.255, 0.05), 0.01);
    const lever = new THREE.Mesh(new THREE.SphereGeometry(0.015, 12, 10), mats.chrome);
    lever.position.set(0.056, rimY + 0.259, 0.049);
    lever.scale.set(1.5, 0.7, 0.9);
    lever.castShadow = true;
    g.add(lever);

    /* --- sabun cair gantung di dinding, di sisi jauh dari pintu --- */
    const soapX = -(bw / 2 + 0.09);
    panel(mats.steel, 0.07, 0.02, 0.05, soapX, rimY + 0.2, 0.025, 0.006);
    addCylinder(g, mats.steel, 0.032, 0.032, 0.12, soapX, rimY + 0.12, 0.065, 16);
    addCylinder(g, mats.chrome, 0.034, 0.034, 0.012, soapX, rimY + 0.183, 0.065, 16);
    panel(mats.chrome, 0.045, 0.024, 0.05, soapX, rimY + 0.203, 0.065, 0.008);
    rod(mats.chrome, V(soapX, rimY + 0.203, 0.09), V(soapX, rimY + 0.183, 0.13), 0.007);

    /* --- pipa pembuangan: turun, perangkap, lalu ke lantai --- */
    rod(mats.chrome, V(0, rimY - apron, midZ), V(0, 0.55, midZ), 0.018);
    const elbow = (x, y, z) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), mats.chrome);
      m.position.set(x, y, z);
      m.castShadow = true;
      g.add(m);
    };
    elbow(0, 0.55, midZ);
    rod(mats.chrome, V(0, 0.55, midZ), V(0, 0.55, 0.06), 0.018);
    elbow(0, 0.55, 0.06);
    rod(mats.chrome, V(0, 0.55, 0.06), V(0, floorY + 0.02, 0.06), 0.018);
    elbow(0, floorY + 0.02, 0.06);

    /* --- rak dinding di atas bak: tidak makan ruang kerja --- */
    const rackY = rimY + 0.42;
    panel(mats.steel, bw * 0.86, 0.014, 0.16, 0, rackY, 0.1, 0.006);
    for (const sx of [-1, 1]) {
      rod(mats.steel, V(sx * bw * 0.4, rackY, 0.02), V(sx * bw * 0.4, rackY, 0.18), 0.006);
      rod(mats.steel, V(sx * bw * 0.4, rackY, 0.18), V(sx * bw * 0.4, rackY - 0.09, 0.18), 0.006);
    }
    if (isGlass) {
      // gelas bersih terbalik di rak
      for (let i = 0; i < 3; i++) {
        const dx = (i - 1) * 0.13;
        addCylinder(g, mats.cup, 0.028, 0.024, 0.085, dx, rackY + 0.05, 0.1, 12);
      }
    } else {
      // piring dan mangkuk berdiri di rak
      for (let i = 0; i < 3; i++) {
        const dx = (i - 1) * 0.17;
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.016, 18), mats.cup);
        plate.rotation.x = Math.PI / 2 - 0.18;
        plate.position.set(dx, rackY + 0.09, 0.075);
        plate.castShadow = true;
        g.add(plate);
      }
      addCylinder(g, mats.cup, 0.055, 0.05, 0.04, bw * 0.28, rackY + 0.027, 0.1, 14);
    }
  });
}

/**
 * Rakit layar: tiga panel tanpa bezel, tepi tepat bertemu tepi, lalu
 * kembalikan fungsi pembaru yang memanggil ulang penggambaran tiap detik.
 */
function buildBarScreens(parent, p, mats) {
  const wallX = p.sideWidth - p.wallThickness - 0.012; // muka dalam lapis kayu S4
  const tilt = 0.13; // menunduk sedikit ke arah bar
  const screens = [];

  BAR_SCREENS.forEach((board, i) => {
    // tepi layar bertemu tepi (tumpang 4 mm) supaya tidak ada celah garis
    const zc = board.z;
    const g = new THREE.Group();
    g.name = 'bar-screen';
    g.position.set(wallX, SCREEN_Y, zc);
    g.rotation.z = tilt;
    parent.add(g);

    const canvas = document.createElement('canvas');
    canvas.width = SCREEN_CANVAS_W;
    canvas.height = SCREEN_CANVAS_H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.9,
      roughness: 0.16,
      metalness: 0.0,
    });

    // breket dinding: pelat di dinding, dua lengan, lalu pelat VESA tipis
    const MOUNT = 0.07; // jarak punggung layar dari dinding
    addBox(g, mats.holo, 0.014, 0.3, 0.3, -0.007, 0, 0);
    for (const dy of [-0.085, 0.085]) {
      addBox(g, mats.holo, MOUNT - 0.01, 0.05, 0.05, -0.014 - (MOUNT - 0.01) / 2, dy, 0);
    }
    addBox(g, mats.holo, 0.012, 0.26, 0.26, -0.008 - MOUNT + 0.006, 0, 0);

    // panel layar polos: punggung menempel pelat breket, tanpa kusen hitam
    const panels = new THREE.Mesh(new THREE.BoxGeometry(0.012, SCREEN_H, SCREEN_W), mat);
    panels.position.x = -0.006 - MOUNT;
    panels.name = 'bar-screen-panel';
    panels.castShadow = false;
    g.add(panels);

    screens.push({
      ctx,
      tex,
      boards: [board.board % SCREEN_BOARDS.length, (board.board + 1) % SCREEN_BOARDS.length],
      offset: i * 1.9, // tiap layar berganti menu sedikit berbeda waktu
    });
  });

  screens.forEach((screen) => drawScreenFrame(screen, 0));

  let last = -1;
  return (time) => {
    if (time - last < 1 / SCREEN_FPS) return;
    last = time;
    for (const screen of screens) drawScreenFrame(screen, time);
  };
}

/** Kasir: meja layanan di lengan utama (kanan), di bawah jendela bulat. */
/**
 * Tablet kasir di atas dudukannya (tanpa monitor komputer): alas bulat, leher
 * pendek, lalu papan tablet yang dimiringkan sedikit. Layar menghadap +z lokal,
 * jadi putar dengan `rotY` sesuai arah hadap meja.
 */
function addTablet(parent, mats, x, y, z, rotY = 0, tilt = 0.3) {
  const g = new THREE.Group();
  g.name = 'tablet-kasir';
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  parent.add(g);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.014, 18), mats.holo);
  base.position.y = 0.007;
  g.add(base);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.2, 10), mats.holo);
  neck.position.y = 0.11;
  g.add(neck);

  const frame = new THREE.Group();
  frame.position.y = 0.235;
  frame.rotation.x = -tilt; // sedikit dimiringkan ke belakang
  g.add(frame);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.275, 0.011), mats.holo);
  frame.add(body);
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.178, 0.248, 0.006), mats.screen);
  screen.position.z = 0.008;
  frame.add(screen);

  return g;
}


function buildCashier(parent, p, mats) {
  const t = p.wallThickness;
  const y0 = FLOOR_THICKNESS;
  const bodyH = 0.9;
  const topY = y0 + bodyH + 0.05;
  const x0 = t + 0.06;
  const x1 = partitionX(p) - 0.07;
  const cx = (x0 + x1) / 2;
  const zc = -t - 0.28;

  // meja sepanjang dinding S1
  addBox(parent, mats.counterBody, x1 - x0, bodyH, 0.40, cx, y0 + bodyH / 2, zc);
  addBox(parent, mats.counterTop, x1 - x0 + 0.04, 0.05, 0.46, cx, topY - 0.025, -t - 0.23);

  // POS: tablet di dudukannya, layar menghadap ruang
  addTablet(parent, mats, 0.92, topY, -0.3, Math.PI);

  // printer struk + kertas
  addBox(parent, mats.counterBody, 0.22, 0.13, 0.20, 1.24, topY + 0.065, -0.30);
  addBox(parent, mats.board, 0.16, 0.004, 0.05, 1.24, topY + 0.134, -0.30);

  // mesin kartu + baki uang + gelas tips
  addBox(parent, mats.counterBody, 0.13, 0.05, 0.10, 0.58, topY + 0.03, -0.28, 0.22);
  addBox(parent, mats.screen, 0.09, 0.006, 0.06, 0.58, topY + 0.058, -0.28, 0.22);
  addBox(parent, mats.holo, 0.24, 0.05, 0.16, 0.34, topY + 0.03, -0.30);
  const tips = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.10, 14), mats.glass);
  tips.position.set(0.34, topY + 0.05, -0.44);
  tips.castShadow = false;
  parent.add(tips);

  // papan zona di muka counter bar dekat sudut kasir (di luar kulkas)
  addPlate(parent, mats.zonePlate('KASIR'), 0.34, 0.13, t - 0.006, 0.72, -0.55, -Math.PI / 2);
}

/**
 * Kulkas showcase satu pintu di pojok kasir. Badan gelap, pintu kaca, tiga
 * rak berisi botol dan kemasan. Muka pintu sejajar dinding luar S6 dan dinding
 * bar sudah dipotong di depannya, jadi tamu bisa membuka dari luar.
 */
function buildFridge(parent, mats) {
  const g = new THREE.Group();
  g.name = 'fridge-showcase';
  parent.add(g);

  const y0 = FLOOR_THICKNESS;
  const { z0, z1, depth, height } = FRIDGE;
  const x0 = 0.02; // muka pintu, sedikit di dalam garis dinding
  const x1 = x0 + depth;
  const xc = (x0 + x1) / 2;
  const zc = (z0 + z1) / 2;
  const w = z1 - z0;
  const yTop = y0 + height;
  const shell = 0.045;
  const innerW = w - shell * 2 - 0.01;
  const doorW = w - 0.09;

  // alas hitam + kisi kompresor di bawah pintu
  addBox(g, mats.holo, depth + 0.02, 0.07, w + 0.02, xc, y0 + 0.035, zc);
  addBox(g, mats.steel, 0.012, 0.05, w - 0.34, x0 - 0.002, y0 + 0.12, zc);

  // badan: dua sisi, punggung, atas, dan dasar dalam
  const bodyH = height - 0.1;
  const bodyY = y0 + 0.07 + bodyH / 2;
  addBox(g, mats.holo, depth, bodyH, shell, xc, bodyY, z0 + shell / 2);
  addBox(g, mats.holo, depth, bodyH, shell, xc, bodyY, z1 - shell / 2);
  addBox(g, mats.holo, 0.03, bodyH, w, x1 - 0.015, bodyY, zc);
  addBox(g, mats.holo, depth, shell, w, xc, yTop - shell / 2, zc);
  addBox(g, mats.holo, depth - 0.03, 0.05, w - 0.02, xc + 0.015, y0 + 0.095, zc);

  // rak kaca + lampu LED di bawah rak
  const shelves = [y0 + 0.56, y0 + 0.96, y0 + 1.36];
  for (const y of shelves) {
    addBox(g, mats.glass, depth - 0.11, 0.01, innerW, xc + 0.02, y, zc);
    addBox(g, mats.holoLight, 0.02, 0.012, innerW, x0 + 0.1, y - 0.05, zc);
  }

  // isi rak: botol minuman, dan karton susu di rak bawah
  const goods = [mats.cup, mats.accent, mats.machine, mats.board];
  shelves.forEach((y, row) => {
    for (let i = 0; i < 4; i++) {
      const z = z0 + 0.14 + i * (innerW / 4.15);
      addCylinder(g, goods[(i + row) % goods.length], 0.036, 0.034, 0.15, x0 + 0.2, y + 0.08, z, 12);
      addCylinder(g, mats.holo, 0.012, 0.012, 0.03, x0 + 0.2, y + 0.17, z, 8);
    }
  });
  for (let i = 0; i < 3; i++) {
    addBox(g, mats.cup, 0.12, 0.2, 0.1, x0 + 0.22, y0 + 0.22, z0 + 0.2 + i * 0.16);
  }

  // pintu kaca + kusen
  const doorH = height - 0.3;
  const doorY = y0 + 0.17 + doorH / 2;
  addBox(g, mats.glass, 0.012, doorH, doorW, x0 - 0.006, doorY, zc);
  for (const z of [z0 + 0.045, z1 - 0.045]) {
    addBox(g, mats.holo, 0.03, doorH + 0.04, 0.03, x0, doorY, z);
  }
  addBox(g, mats.holo, 0.03, 0.03, doorW + 0.03, x0, doorY + doorH / 2, zc);
  addBox(g, mats.holo, 0.03, 0.03, doorW + 0.03, x0, doorY - doorH / 2, zc);

  // pegangan vertikal di sisi dekat sudut kasir
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.42, 10), mats.steel);
  handle.position.set(x0 - 0.05, y0 + 1.05, z1 - 0.13);
  handle.castShadow = true;
  g.add(handle);
  for (const dy of [-0.18, 0.18]) {
    addBox(g, mats.steel, 0.06, 0.02, 0.02, x0 - 0.025, y0 + 1.05 + dy, z1 - 0.13);
  }
}

/** Ruang PPOB: meja kasir di bawah jendela layanan S2 + perangkat transaksi. */
function buildPpob(parent, p, mats) {
  const t = p.wallThickness;
  const y0 = FLOOR_THICKNESS;
  const xw = p.mainLength - t - 0.04;
  const zA = -t;
  const zB = -(p.mainWidth - t);
  const bodyH = 0.92;
  const topY = y0 + bodyH + 0.05;
  const dz0 = zA - 0.24;
  const dz1 = zB + 0.16;
  const dx1 = xw;
  const dx0 = xw - 0.48;
  const dzc = (dz0 + dz1) / 2;

  // meja layanan / counter transaksi
  addBox(parent, mats.counterBody, 0.46, bodyH, dz0 - dz1, (dx0 + dx1) / 2, y0 + bodyH / 2, dzc);
  addBox(parent, mats.counterTop, 0.52, 0.05, dz0 - dz1 + 0.06, dx1 - 0.26, topY - 0.025, dzc);

  // tablet kasir di dudukannya, layar menghadap staf (arah -x)
  const mz = dzc + 0.10;
  addTablet(parent, mats, dx1 - 0.24, topY, mz, -Math.PI / 2);
  addBox(parent, mats.holoLight, 0.28, 0.016, 0.12, dx0 + 0.13, topY + 0.008, mz);

  // printer struk + mesin kartu di ujung meja dekat jendela
  addBox(parent, mats.counterBody, 0.22, 0.14, 0.22, dx0 + 0.22, topY + 0.07, dz0 - 0.14);
  addBox(parent, mats.board, 0.16, 0.004, 0.05, dx0 + 0.22, topY + 0.146, dz0 - 0.14);
  addBox(parent, mats.counterBody, 0.13, 0.05, 0.09, dx0 + 0.42, topY + 0.03, dz0 - 0.10, 0.25);
  addBox(parent, mats.screen, 0.09, 0.006, 0.06, dx0 + 0.42, topY + 0.06, dz0 - 0.10, 0.25);

  // --- etalase kaca di atas meja: charger, powerbank, kabel, casing HP
  const caseW = 0.42;
  const caseD = 0.30;
  const caseH = 0.26;
  const caseY = topY + 0.02 + caseH / 2;
  const cx = dx0 + 0.20;
  const cz = dz1 + 0.24;
  addBox(parent, mats.counterTop, caseW, 0.02, caseD, cx, topY + 0.01, cz);
  addBox(parent, mats.glass, caseW - 0.01, caseH, 0.006, cx, caseY, cz + caseD / 2);
  addBox(parent, mats.glass, caseW - 0.01, caseH, 0.006, cx, caseY, cz - caseD / 2);
  addBox(parent, mats.glass, 0.006, caseH, caseD, cx - caseW / 2, caseY, cz);
  addBox(parent, mats.glass, 0.006, caseH, caseD, cx + caseW / 2, caseY, cz);
  addBox(parent, mats.glass, caseW, 0.006, caseD, cx, caseY + caseH / 2, cz);

  const goods = [mats.accent, mats.board, mats.cup, mats.screen, mats.machine, mats.holoLight];
  for (let i = 0; i < 6; i++) {
    addBox(
      parent,
      goods[i],
      0.09,
      0.035,
      0.07,
      cx - 0.13 + (i % 3) * 0.13,
      topY + 0.038,
      cz - 0.06 + Math.floor(i / 3) * 0.12,
    );
  }

  // --- rak paket pulsa / aksesoris di dinding S1
  // rak display dipindah ke kanan jendela S1 supaya pandangan dari jendela
  // tidak tertutup barang (lebar rak disesuaikan dengan sisa dinding)
  const rackX = 2.69;
  const rackY = 1.52;
  addBox(parent, mats.holo, 0.46, 0.66, 0.018, rackX, rackY, -t - 0.011);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      addBox(
        parent,
        goods[(row * 2 + col) % goods.length],
        0.10,
        0.11,
        0.014,
        rackX - 0.135 + col * 0.135,
        rackY + 0.22 - row * 0.145,
        -t - 0.028,
      );
    }
  }

  // lampu LED + cahaya lembut di ruang PPOB
  addBox(parent, mats.bulb, 0.5, 0.02, 0.32, (dx0 + dx1) / 2, p.height - ROOF_THICKNESS - 0.03, dzc);
  const light = new THREE.PointLight(0xfff2dd, 2.2, 2.8, 2);
  light.position.set((dx0 + dx1) / 2, 1.7, dzc);
  parent.add(light);
}

/**
 * Dinding area PPOB: seng bergelombang yang sama, hanya dicat oranye dengan
 * les putih-biru tipis. Ujung S2 diberi jendela layanan kotak tembus pandang.
 */
function buildPpobPaint(parent, edges, p, mats, win) {
  const h = p.height;
  const t = p.wallThickness;
  const bands = [
    [0, h * 0.43, mats.sheetPpob],
    [h * 0.43, h * 0.47, mats.sheetPpobWhite],
    [h * 0.47, h * 0.51, mats.sheetPpobAccent],
    [h * 0.51, h, mats.sheetPpob],
  ];

  const paint = (edge, u0, u1, v0, v1) => {
    if (u1 - u0 < 0.01) return;
    for (const [b0, b1, mat] of bands) {
      const y0 = Math.max(v0, b0);
      const y1 = Math.min(v1, b1);
      if (y1 - y0 > 0.004) addPanel(parent, edge, u0, u1, y0, y1, t, mat);
    }
  };

  // separuh kanan dinding S1 (mulai dari sekat), dengan jendela layanan kotak
  // tembus pandang menghadap jalan di depan sisi S1
  const s1 = edges[0];
  const s1Win = {
    // bentuk, ukuran, dan ketinggian sama dengan jendela layanan S2,
    // dipusatkan pada separuh PPOB dinding S1 (dari sekat sampai sudut S2)
    u0: p.mainLength * 0.75 - 0.49,
    u1: p.mainLength * 0.75 + 0.49,
    v0: h * 0.55,
    v1: h * 0.85,
  };
  paint(s1, p.mainLength * 0.5, s1Win.u0, 0, h);
  paint(s1, s1Win.u1, s1.len - 0.03, 0, h);
  paint(s1, s1Win.u0, s1Win.u1, 0, s1Win.v0);
  paint(s1, s1Win.u0, s1Win.u1, s1Win.v1, h);
  // kusen + kaca jendela layanan S1 (tembus pandang)
  addOpeningTrim(parent, s1, s1Win, t, p.frameSize, mats);

  // ambang layanan di luar jendela S1
  const ledge1 = placeOnEdge(s1, (s1Win.u0 + s1Win.u1) / 2, 0.10);
  addBox(
    parent,
    mats.counterTop,
    s1Win.u1 - s1Win.u0 + 0.14,
    0.05,
    0.22,
    ledge1.x,
    s1Win.v0 - 0.03,
    ledge1.z,
    ledge1.rotY,
  );

  // seluruh ujung S2 dan dinding lekuk S3, dengan lubang jendela di S2
  const s2 = edges[1];
  paint(edges[2], 0, edges[2].len, 0, h);
  paint(s2, 0, win.u0, 0, h);
  paint(s2, win.u1, s2.len, 0, h);
  paint(s2, win.u0, win.u1, 0, win.v0);
  paint(s2, win.u0, win.u1, win.v1, h);

  // kusen + kaca jendela layanan (tembus pandang)
  addOpeningTrim(parent, s2, win, t, p.frameSize, mats);

  // ambang layanan di luar jendela
  const ledge = placeOnEdge(s2, (win.u0 + win.u1) / 2, 0.10);
  addBox(
    parent,
    mats.counterTop,
    win.u1 - win.u0 + 0.14,
    0.05,
    0.22,
    ledge.x,
    win.v0 - 0.03,
    ledge.z,
    ledge.rotY,
  );

  // papan brand BSI: lightbox di atas jendela layanan S2 + emblem dinding S1
  buildPpobBranding(parent, mats, p, s1, s2, s1Win, win);
}

/**
 * Hiasan brand area PPOB dengan logo Bank Syariah Indonesia: lightbox menyala
 * di atas jendela layanan ujung S2, emblem plakat di dinding S1 (di antara rak
 * display dan jendela layanan), plus papan di muka konter. Semua memakai bingkai
 * putih + aksen oranye supaya menyatu dengan cat tosca area PPOB.
 */
function buildPpobBranding(parent, mats, p, s1, s2, s1Win, win) {
  const h = p.height;
  const t = p.wallThickness;

  // --- lightbox di atas jendela layanan S2
  const signW = 0.68;
  const signH = signW * (320 / 900);
  const signY = Math.min(h - 0.06 - signH / 2, (win.v1 + h) / 2);
  const signU = (win.u0 + win.u1) / 2;

  const back = placeOnEdge(s2, signU, t / 2 + 0.004);
  addBox(
    parent,
    mats.sheetPpobWhite,
    signW + 0.05,
    signH + 0.05,
    0.03,
    back.x,
    signY,
    back.z,
    back.rotY,
  );
  const face = placeOnEdge(s2, signU, t / 2 + 0.028);
  addPlate(parent, mats.ppobSign, signW, signH, face.x, signY, face.z, face.rotY);

  // --- emblem di dinding S1, di sela rak display dan jendela layanan
  const emW = 0.52;
  const emH = emW * (360 / 640);
  const emU = s1Win.u0 - 0.36;
  const emY = Math.min(h - 0.34, 1.42);

  const emBack = placeOnEdge(s1, emU, t / 2 + 0.004);
  addBox(
    parent,
    mats.sheetPpobWhite,
    emW + 0.06,
    emH + 0.06,
    0.03,
    emBack.x,
    emY,
    emBack.z,
    emBack.rotY,
  );
  const emFace = placeOnEdge(s1, emU, t / 2 + 0.028);
  addPlate(parent, mats.ppobEmblem, emW, emH, emFace.x, emY, emFace.z, emFace.rotY);

  // --- stiker BSI di kaca jendela layanan S2 (dari sisi pelanggan)
  const stW = 0.24;
  const stH = stW * (360 / 640);
  const stU = win.u1 - 0.24;
  const stV = win.v1 - 0.17;
  const sticker = placeOnEdge(s2, stU, t / 2 + 0.006);
  addPlate(parent, mats.ppobSticker, stW, stH, sticker.x, stV, sticker.z, sticker.rotY);
}

/* -------------------------------------------------------- deck & kanopi */

/* ------------------------------------------------------- jendela bulat */

/**
 * Dinding di sekitar lubang jendela: dua pita warna (bawah & atas garis
 * tengah) yang dipotong lingkaran, supaya lubangnya benar-benar tembus.
 */
function roundWallShapes(uC, yc, r, band, h) {
  const left = uC - r;
  const right = uC + r;
  const dy = band - yc;
  const lower = new THREE.Shape();
  const upper = new THREE.Shape();

  const rect = (s, y0, y1) => {
    s.moveTo(left, y0);
    s.lineTo(right, y0);
    s.lineTo(right, y1);
    s.lineTo(left, y1);
    s.closePath();
  };

  // lingkaran utuh di salah satu pita warna
  if (Math.abs(dy) >= r) {
    rect(lower, 0, band);
    rect(upper, band, h);
    const hole = new THREE.Path();
    hole.absarc(uC, yc, r, 0, Math.PI * 2, true);
    (dy > 0 ? lower : upper).holes.push(hole);
    return { lower, upper };
  }

  // lingkaran memotong garis dua warna: tiap pita mengambil busurnya
  const dx = Math.sqrt(Math.max(0.0004, r * r - dy * dy));
  const angL = Math.atan2(dy, -dx);
  const angR = Math.atan2(dy, dx);

  lower.moveTo(left, 0);
  lower.lineTo(right, 0);
  lower.lineTo(right, band);
  lower.lineTo(uC + dx, band);
  lower.absarc(uC, yc, r, angR, angL, true);
  lower.lineTo(left, band);
  lower.closePath();

  upper.moveTo(left, band);
  upper.lineTo(uC - dx, band);
  upper.absarc(uC, yc, r, angL, angR, true);
  upper.lineTo(right, band);
  upper.lineTo(right, h);
  upper.lineTo(left, h);
  upper.closePath();

  return { lower, upper };
}

/**
 * Satu jendela bulat (porthole) tembus pandang di dinding samping: dinding
 * dilubangi lingkaran, lalu diberi kaca, cincin holo, dan baut.
 */
function buildRoundWindow(parent, edge, h, t, mats, { r = 0.42, y = 1.34, u = null } = {}) {
  const uC = u ?? edge.len / 2;
  const band = h / 2;
  const { lower, upper } = roundWallShapes(uC, y, r, band, h);

  const at = placeOnEdge(edge, 0, 0);
  const put = (shape, material) => {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: t,
      bevelEnabled: false,
      curveSegments: 40,
      steps: 1,
    });
    geo.translate(0, 0, -t);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(at.x, 0, at.z);
    mesh.rotation.y = at.rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  };
  put(lower, mats.sheetBottom);
  put(upper, mats.sheetTop);

  const pos = placeOnEdge(edge, uC, 0);
  const g = new THREE.Group();
  g.position.set(pos.x, y, pos.z);
  g.rotation.y = pos.rotY;
  parent.add(g);

  // kaca tembus pandang
  const glass = new THREE.Mesh(new THREE.CircleGeometry(r - 0.018, 40), mats.glass);
  glass.position.z = 0.012;
  glass.castShadow = false;
  g.add(glass);

  // cincin bingkai holo + baut kecil
  const ringR = 0.028;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r - ringR / 2 + 0.002, ringR, 12, 48), mats.holo);
  ring.position.z = 0.014;
  g.add(ring);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.014, 8), mats.holoLight);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(Math.cos(a) * (r + 0.012), Math.sin(a) * (r + 0.012), 0.02);
    g.add(bolt);
  }

  // lis tipis di muka dalam dinding supaya tepi lubang rapi dari dalam
  const inner = new THREE.Mesh(new THREE.RingGeometry(r - 0.03, r + 0.045, 48), mats.holo);
  inner.position.z = -t - 0.002;
  inner.rotation.y = Math.PI;
  g.add(inner);
}

/* --------------------------------------------------- halaman depan (S6) */

/**
 * Kaki kontainer: balok beton 300 mm di setiap sudut denah dan di tengah tiap
 * sisi (memanjang mengikuti dinding).
 */
function buildFootings(parent, pts, edges, mats) {
  const foot = new THREE.Group();
  foot.name = 'footings';

  for (const [x, z] of pts) {
    addBox(foot, mats.plinth, 0.3, BASE_LIFT, 0.3, x, BASE_LIFT / 2, z);
  }
  for (const edge of edges) {
    const mid = placeOnEdge(edge, edge.len / 2, 0);
    addBox(foot, mats.plinth, 0.46, BASE_LIFT, 0.26, mid.x, BASE_LIFT / 2, mid.z, mid.rotY);
  }

  parent.add(foot);
  return foot;
}


/**
 * Atmosfer kios di taman: deck kayu menjorok dari bukaan bar, forecourt
 * gravel, papan menu kapur di fasad hitam, dan planter di ujung deck.
 */
function buildFrontYard(parent, edge, h, mats) {
  const len = edge.len;
  const deckDepth = 1.55;
  const deckH = 0.12;
  const deckW = len + 0.8;

  // --- forecourt gravel dengan tepi tak beraturan (bukan kotak rapi)
  const pad = [
    [0.24, 1.0],
    [-2.3, 0.75],
    [-3.35, -1.6],
    [-3.15, -4.2],
    [-2.5, -6.3],
    [0.24, -6.5],
  ];
  const padGeo = new THREE.ShapeGeometry(makeShape(pad), 1);
  padGeo.rotateX(-Math.PI / 2);
  padGeo.translate(0, 0.004, 0);
  const gravel = new THREE.Mesh(padGeo, mats.gravel);
  gravel.name = 'yard-pad'; // tidak ikut menentukan framing kamera
  gravel.position.z = (len - 5.5) / 2; // tetap setia pada panjang S6 berapa pun
  gravel.receiveShadow = true;
  parent.add(gravel);

  // --- deck kayu di depan bukaan bar
  const deckPos = placeOnEdge(edge, len / 2, deckDepth / 2);
  const deck = addBox(
    parent,
    mats.deck,
    deckW,
    deckH,
    deckDepth,
    deckPos.x,
    deckH / 2,
    deckPos.z,
    deckPos.rotY,
  );
  deck.receiveShadow = true;

  // lis hitam di muka deck
  const fascia = placeOnEdge(edge, len / 2, deckDepth + 0.006);
  addBox(parent, mats.holo, deckW, deckH + 0.01, 0.024, fascia.x, deckH / 2, fascia.z, fascia.rotY);

  // --- dudukan beton di bawah deck (deck ikut terangkat 30 cm) + anak tangga
  const gradeBase = new THREE.Group();
  gradeBase.name = 'grade-base';
  parent.add(gradeBase);

  const plinthPos = placeOnEdge(edge, len / 2, deckDepth / 2);
  addBox(
    gradeBase,
    mats.plinth,
    deckW - 0.04,
    BASE_LIFT,
    deckDepth - 0.04,
    plinthPos.x,
    BASE_LIFT / 2,
    plinthPos.z,
    plinthPos.rotY,
  );

  // anak tangga beton rendah di depan deck (tinggi 20 cm)
  const stepPos = placeOnEdge(edge, len / 2, deckDepth + 0.17);
  addBox(
    gradeBase,
    mats.plinth,
    Math.min(deckW * 0.5, 2.2),
    0.2,
    0.34,
    stepPos.x,
    0.1,
    stepPos.z,
    stepPos.rotY,
  );

  // --- planter di kedua ujung deck
  for (const u of [len * 0.12, len * 0.88]) {
    const pos = placeOnEdge(edge, u, 1.05);
    addBox(parent, mats.planter, 0.48, 0.44, 0.48, pos.x, deckH + 0.22, pos.z, pos.rotY);

    const soil = addBox(parent, mats.counterBody, 0.4, 0.02, 0.4, pos.x, deckH + 0.44, pos.z, pos.rotY);
    soil.castShadow = false;

    // daun tanaman: kartu ber-alpha (bukan bola low-poly) di posisi yang sama
    const plantLeaf = new THREE.PlaneGeometry(0.34, 0.34);
    const cardCount = 18;
    const leaves = new THREE.InstancedMesh(plantLeaf, mats.leafCard, cardCount);
    const holder = new THREE.Object3D();
    for (let i = 0; i < cardCount; i++) {
      const a = (i / cardCount) * Math.PI * 2 + i * 0.7;
      const rad = 0.06 + ((i * 37) % 11) * 0.014;
      holder.position.set(
        pos.x + Math.cos(a) * rad,
        deckH + 0.46 + ((i * 13) % 17) * 0.019,
        pos.z - Math.sin(a) * rad,
      );
      holder.rotation.set(i * 1.1, i * 1.7, i * 0.6);
      const s = 0.75 + ((i * 7) % 9) * 0.05;
      holder.scale.set(s, s, s);
      holder.updateMatrix();
      leaves.setMatrixAt(i, holder.matrix);
    }
    leaves.instanceMatrix.needsUpdate = true;
    leaves.castShadow = true;
    leaves.receiveShadow = true;
    parent.add(leaves);
  }

  // --- lampu tumblr (string light) di bawah kanopi bukaan bar
  const span = Math.min(len - 0.7, 4.7);
  const startU = (len - span) / 2;
  const bulbCount = Math.max(6, Math.floor(span / 0.42));
  const wirePos = placeOnEdge(edge, len / 2, 0.16);
  // kabel memanjang sepanjang bukaan (lebar =span), dulu arahnya tertukar
  // sehingga batang besi melintang menembus ruang bar dan kanopi
  addBox(parent, mats.holo, span, 0.028, 0.028, wirePos.x, h - 0.13, wirePos.z, wirePos.rotY);

  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.036, 10, 8),
    mats.bulb,
    bulbCount,
  );
  const holder = new THREE.Object3D();
  for (let i = 0; i < bulbCount; i++) {
    const t = (i + 0.5) / bulbCount;
    const p = placeOnEdge(edge, startU + t * span, 0.16);
    holder.position.set(p.x, h - 0.19 - Math.sin(Math.PI * t) * 0.05, p.z);
    holder.rotation.set(0, 0, 0);
    holder.scale.setScalar(1);
    holder.updateMatrix();
    bulbs.setMatrixAt(i, holder.matrix);
  }
  bulbs.instanceMatrix.needsUpdate = true;
  bulbs.castShadow = false;
  parent.add(bulbs);

  // Elemen yang berdiri di tanah (bukan bagian kontainer): dikelompokkan
  // supaya tidak ikut terangkat 30 cm bersama kontainer.
  const ground = new THREE.Group();
  ground.name = 'yard-ground';
  parent.add(ground);

  // --- marka parkir motor di hamparan gravel (2 slot)
  for (const x of [-1.72, -2.45, -3.12]) {
    addBox(ground, mats.roadLine, 0.05, 0.008, 1.6, x, 0.009, -1.2);
  }

  // papan "P" kecil di ujung baris parkir
  addBox(ground, mats.holo, 0.05, 0.75, 0.05, -1.72, 0.38, -2.25);
  const plate = addBox(ground, mats.zonePlate('P'), 0.3, 0.3, 0.02, -1.72, 0.82, -2.25);
  plate.castShadow = false;

  // --- papan menu A-frame di dekat jalur masuk halaman
  buildMenuBoard(ground, mats, -2.35, 1.85, 0.32);
}

/** Papan menu A-frame: dua papan tulis yang bersandar, bisa dilihat dari trotoar. */
function buildMenuBoard(parent, mats, x, z, rotY) {
  const g = new THREE.Group();
  // turunkan sedikit supaya kaki papan benar-benar menyentuh tanah
  g.position.set(x, -0.08, z);
  g.rotation.y = rotY;
  parent.add(g);

  const bw = 0.62;
  const bh = 0.92;
  const tilt = 0.3;
  for (const side of [-1, 1]) {
    const board = addBox(g, mats.menuBoard, bw, bh, 0.028, 0, bh / 2 + 0.07, side * 0.14);
    board.rotation.x = -side * tilt;
    board.castShadow = true;
    board.receiveShadow = true;

    // rangka kayu di tepi papan
    const frame = addBox(g, mats.holo, bw + 0.04, 0.035, 0.05, 0, bh + 0.09, side * 0.02);
    frame.castShadow = true;
  }

  // engsel atas
  addBox(g, mats.holo, 0.05, 0.05, 0.06, -bw / 2 + 0.06, bh + 0.09, 0);
  addBox(g, mats.holo, 0.05, 0.05, 0.06, bw / 2 - 0.06, bh + 0.09, 0);
}

/**
 * Wastafel luar di ujung belakang (S5, sisi dapur), menempel ke dinding
 * kontainer tanpa kaki. Isinya: bak stainless berongga dengan bibir lipat,
 * kran dinding model leher angsa (gooseneck) dengan satu tuas, sabun cair
 * gantung, pengering tangan kain, braket penopang, dan pipa pembuangan
 * berperangkap (P-trap) yang turun ke lantai.
 *
 * Semua bagian dibangun di ruang lokal grup: +x mengikuti dinding, +z keluar
 * dari dinding, y ke atas. Jadi angkanya mudah dibaca.
 */
function buildWashStation(parent, edge, h, mats) {
  const g = new THREE.Group();
  g.name = 'wash-station';
  const origin = placeOnEdge(edge, edge.len / 2, 0);
  g.position.set(origin.x, 0, origin.z);
  g.rotation.y = origin.rotY;
  parent.add(g);

  const w = Math.min(1.0, edge.len - 0.12);
  const rimY = 1.02; // tinggi bibir bak
  const bw = 0.72; // lebar bak
  const bd = 0.38; // dalam bak
  const apron = 0.22; // tinggi muka depan bak
  const rimW = 0.05; // lebar bibir lipat
  const z0 = 0.02; // sisi belakang bak (menempel dinding)
  const z1 = z0 + bd; // sisi depan bak
  const midZ = (z0 + z1) / 2;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  const panel = (mat, sx, sy, sz, x, y, z, r = 0.006) =>
    addRounded(g, mat, sx, sy, sz, x, y, z, r);
  const rod = (mat, a, b, r) => {
    const m = addRod(g, mat, a, b, r);
    m.castShadow = true;
    return m;
  };
  const disc = (mat, r, t, x, y, z, seg = 20) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, seg), mat);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };

  /* --- keramik backsplash + lis stainless di tepi atas --- */
  addBox(g, mats.pavement, w + 0.08, 0.44, 0.024, 0, 1.0, 0.012);
  panel(mats.steel, w + 0.08, 0.028, 0.032, 0, 1.226, 0.016, 0.008);

  /* --- bak stainless: dinding luar, dasar, bibir lipat, dan rongga dalam --- */
  const yMid = rimY - apron / 2 - 0.01;
  panel(mats.steel, bw, apron, 0.02, 0, yMid, z1 - 0.01, 0.008); // muka depan
  panel(mats.steel, bw, apron, 0.02, 0, yMid, z0 + 0.01, 0.008); // muka belakang
  panel(mats.steel, 0.02, apron, bd, -bw / 2 + 0.01, yMid, midZ, 0.008);
  panel(mats.steel, 0.02, apron, bd, bw / 2 - 0.01, yMid, midZ, 0.008);
  panel(mats.steel, bw - 0.04, 0.02, bd - 0.02, 0, rimY - apron - 0.01, midZ, 0.006);

  // bibir lipat mengelilingi lubang bak
  panel(mats.steel, bw, 0.03, rimW, 0, rimY - 0.015, z1 - rimW / 2, 0.01);
  panel(mats.steel, bw, 0.03, rimW, 0, rimY - 0.015, z0 + rimW / 2, 0.01);
  panel(mats.steel, rimW, 0.03, bd - rimW * 2, -bw / 2 + rimW / 2, rimY - 0.015, midZ, 0.01);
  panel(mats.steel, rimW, 0.03, bd - rimW * 2, bw / 2 - rimW / 2, rimY - 0.015, midZ, 0.01);

  // rongga bak: empat dinding tipis + dasar, jadi terlihat seperti bak asli
  const cx = bw / 2 - rimW - 0.005;
  const cz0 = z0 + rimW + 0.005;
  const cz1 = z1 - rimW - 0.005;
  const bowlH = apron - 0.03;
  const bowlY = rimY - 0.015 - bowlH / 2;
  panel(mats.steel, cx * 2, bowlH, 0.015, 0, bowlY, cz1 - 0.0075, 0.004);
  panel(mats.steel, cx * 2, bowlH, 0.015, 0, bowlY, cz0 + 0.0075, 0.004);
  panel(mats.steel, 0.015, bowlH, cz1 - cz0, -cx + 0.0075, bowlY, midZ, 0.004);
  panel(mats.steel, 0.015, bowlH, cz1 - cz0, cx - 0.0075, bowlY, midZ, 0.004);
  panel(mats.steel, cx * 2, 0.015, cz1 - cz0, 0, rimY - apron + 0.0075, midZ, 0.004);

  // lubang pembuangan + saringan stainless
  const drainY = rimY - apron + 0.016;
  disc(mats.holo, 0.036, 0.006, 0, drainY, midZ, 16);
  disc(mats.chrome, 0.044, 0.004, 0, drainY + 0.004, midZ, 20);
  rod(mats.chrome, V(-0.04, drainY + 0.007, midZ), V(0.04, drainY + 0.007, midZ), 0.003);
  rod(mats.chrome, V(0, drainY + 0.007, midZ - 0.04), V(0, drainY + 0.007, midZ + 0.04), 0.003);

  /* --- kran dinding leher angsa (gooseneck) --- */
  disc(mats.chrome, 0.05, 0.014, 0, 1.1, 0.014, 24); // roset dinding
  rod(mats.chrome, V(0, 1.1, 0.012), V(0, 1.1, 0.075), 0.022); // leher keluar dinding
  addCylinder(g, mats.chrome, 0.022, 0.022, 0.1, 0, 1.15, 0.075, 18); // badan kran
  disc(mats.chrome, 0.026, 0.012, 0, 1.202, 0.075, 18); // cincin penutup badan

  // pipa leher angsa: naik, melengkung ke depan, lalu turun ke bak
  const spout = new THREE.CatmullRomCurve3(
    [
      V(0, 1.2, 0.075),
      V(0, 1.285, 0.088),
      V(0, 1.322, 0.155),
      V(0, 1.305, 0.235),
      V(0, 1.245, 0.288),
      V(0, 1.185, 0.3),
    ],
    false,
    'centripetal',
  );
  const spoutMesh = new THREE.Mesh(new THREE.TubeGeometry(spout, 48, 0.0135, 12, false), mats.chrome);
  spoutMesh.castShadow = true;
  g.add(spoutMesh);

  // aerator (kepala keran) di ujung pipa
  addCylinder(g, mats.chrome, 0.017, 0.019, 0.038, 0, 1.166, 0.3, 18);
  disc(mats.holo, 0.014, 0.004, 0, 1.147, 0.3, 16);

  // tuas pengatur air di atas badan kran
  rod(mats.chrome, V(0, 1.2, 0.075), V(0.052, 1.238, 0.062), 0.011);
  const lever = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), mats.chrome);
  lever.position.set(0.058, 1.242, 0.06);
  lever.scale.set(1.5, 0.7, 0.9);
  lever.castShadow = true;
  g.add(lever);

  /* --- sabun cair gantung di dinding, di samping bak --- */
  const soapX = 0.42;
  panel(mats.steel, 0.08, 0.02, 0.06, soapX, 1.19, 0.03, 0.006);
  addCylinder(g, mats.steel, 0.038, 0.038, 0.14, soapX, 1.1, 0.075, 18);
  addCylinder(g, mats.chrome, 0.04, 0.04, 0.014, soapX, 1.173, 0.075, 18);
  panel(mats.chrome, 0.05, 0.028, 0.06, soapX, 1.195, 0.075, 0.008);
  rod(mats.chrome, V(soapX, 1.195, 0.1), V(soapX, 1.175, 0.145), 0.008);

  /* --- handuk kain di rel dinding, di samping bak --- */
  const towelX = -0.42;
  rod(mats.chrome, V(towelX - 0.09, 1.19, 0.06), V(towelX + 0.09, 1.19, 0.06), 0.008);
  rod(mats.chrome, V(towelX - 0.09, 1.19, 0.06), V(towelX - 0.09, 1.19, 0.02), 0.008);
  rod(mats.chrome, V(towelX + 0.09, 1.19, 0.06), V(towelX + 0.09, 1.19, 0.02), 0.008);
  panel(mats.board, 0.16, 0.2, 0.016, towelX, 1.08, 0.066, 0.008);
  panel(mats.board, 0.15, 0.09, 0.014, towelX + 0.005, 1.15, 0.082, 0.007); // lipatan
  panel(mats.board, 0.16, 0.045, 0.028, towelX, 1.185, 0.066, 0.01);

  /* --- braket penopang bak ke dinding --- */
  for (const s of [-1, 1]) {
    const bx = s * 0.28;
    panel(mats.steel, 0.03, 0.03, 0.26, bx, rimY - apron - 0.015, 0.19, 0.006);
    rod(mats.steel, V(bx, rimY - apron - 0.09, 0.03), V(bx, rimY - apron - 0.015, 0.3), 0.009);
  }

  /* --- pipa pembuangan: turun, perangkap, lalu ke lantai --- */
  rod(mats.chrome, V(0, rimY - apron, midZ), V(0, 0.6, midZ), 0.022);
  const elbow = (x, y, z) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), mats.chrome);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
  };
  elbow(0, 0.6, midZ);
  rod(mats.chrome, V(0, 0.6, midZ), V(0, 0.6, 0.075), 0.022);
  elbow(0, 0.6, 0.075);
  rod(mats.chrome, V(0, 0.6, 0.075), V(0, 0.07, 0.075), 0.022);
  elbow(0, 0.07, 0.075);
  rod(mats.chrome, V(0, 0.07, 0.075), V(0, 0.07, 0.22), 0.022);
  elbow(0, 0.07, 0.22);
  rod(mats.chrome, V(0, 0.07, 0.22), V(0, 0.012, 0.22), 0.022);

  return g;
}

/**
 * Pijakan pelanggan di depan jendela layanan PPOB (S2). Bentuknya mengikuti
 * deck bukaan bar: alas beton setinggi kontainer, papan kayu, lis hitam, dan
 * satu anak tangga beton. Pelanggan bisa berdiri sejajar jendela layanan.
 */
function buildPpobStand(parent, p, mats) {
  const deckDepth = 1.05;
  const deckW = p.mainWidth + 0.08; // 1,58 m, selebar jendela layanan
  const deckH = 0.12;
  const x0 = p.mainLength + 0.02; // mulai tepat di luar muka dinding S2
  const xc = x0 + deckDepth / 2;
  const zc = -p.mainWidth / 2;

  // alas beton: tidak ikut terangkat bersama kontainer
  const base = new THREE.Group();
  base.name = 'ppob-stand-ground';
  parent.add(base);
  addBox(base, mats.plinth, deckDepth - 0.04, BASE_LIFT, deckW - 0.04, xc, BASE_LIFT / 2, zc);

  // papan deck kayu + lis hitam di muka
  addBox(parent, mats.deck, deckDepth, deckH, deckW, xc, deckH / 2, zc);
  addBox(parent, mats.holo, 0.024, deckH + 0.01, deckW, x0 + deckDepth + 0.006, deckH / 2, zc);

  // anak tangga beton 20 cm, selebar badan deck
  addBox(base, mats.plinth, 0.34, 0.2, deckW * 0.72, x0 + deckDepth + 0.17, 0.1, zc);

  // dua pot kecil di ujung deck, seperti di deck bar
  for (const z of [zc - deckW / 2 + 0.16, zc + deckW / 2 - 0.16]) {
    addBox(parent, mats.planter, 0.26, 0.26, 0.26, x0 + deckDepth - 0.2, deckH + 0.13, z);
    addBox(parent, mats.counterBody, 0.2, 0.02, 0.2, x0 + deckDepth - 0.2, deckH + 0.27, z);
  }
}

function buildEntrance(parent, p, mats, ctx) {
  const { doorU0, doorU1, h, t } = ctx;
  const b = p.mainWidth;
  const c = p.sideWidth;
  const doorCenterZ = -(b + (doorU0 + doorU1) / 2);

  const deckZ0 = doorCenterZ - ctx.doorW / 2 - 0.4;
  const deckZ1 = doorCenterZ + ctx.doorW / 2 + 0.4;
  const deckX1 = c + 1.25;

  // deck kayu rata dengan lantai dalam
  addBox(
    parent,
    mats.deck,
    deckX1 - c,
    FLOOR_THICKNESS,
    deckZ1 - deckZ0,
    (c + deckX1) / 2,
    FLOOR_THICKNESS / 2,
    (deckZ0 + deckZ1) / 2,
  );
  // rangka tepi deck
  addBox(parent, mats.holo, 0.05, 0.07, deckZ1 - deckZ0, deckX1 - 0.025, 0.055, (deckZ0 + deckZ1) / 2);

  // dudukan beton di bawah deck pintu (deck ikut terangkat 30 cm)
  const gradeBase = new THREE.Group();
  gradeBase.name = 'grade-base';
  parent.add(gradeBase);
  addBox(
    gradeBase,
    mats.plinth,
    deckX1 - c - 0.02,
    BASE_LIFT,
    deckZ1 - deckZ0 - 0.02,
    (c + deckX1) / 2,
    BASE_LIFT / 2,
    (deckZ0 + deckZ1) / 2,
  );

  // lampu dinding kecil di atas pintu
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.08, 12), mats.holo);
  lamp.position.set(c + 0.14, h - 0.22, doorCenterZ - ctx.doorW / 2 - 0.08);
  parent.add(lamp);
}
