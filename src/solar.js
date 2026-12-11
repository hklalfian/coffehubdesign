import * as THREE from 'three';

/**
 * Panel surya di atas atap kontainer.
 *
 * Panel disusun miring 14° menghadap sisi depan (-x), mengisi dua lengan denah
 * L. Modul, rangka, dan tiang ditambahkan ke grup atap, jadi ikut tersembunyi
 * saat atap disembunyikan. Geometri kios tidak diubah.
 */

const TILT = THREE.MathUtils.degToRad(20);
const PANEL_W = 0.68; // lebar modul (m)
const PANEL_L = 1.28; // panjang modul (m)
const GAP = 0.04; // jarak antar modul
const EDGE = 0.05; // sisa di tepi atap
const LIFT = 0.16; // tinggi sisi rendah dari permukaan atap

/** Satu modul: kaca sel + rangka aluminium + dua tiang di sisi tinggi. */
function addPanel(parent, mats, x, z, roofY) {
  const g = new THREE.Group();
  g.position.set(x, roofY + LIFT, z);
  g.rotation.z = TILT; // sisi -x turun, sisi +x naik

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(PANEL_W + 0.03, 0.035, PANEL_L + 0.03),
    mats.solarFrame,
  );
  frame.position.y = -0.022;
  frame.castShadow = true;
  g.add(frame);

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(PANEL_W, 0.018, PANEL_L),
    mats.solarPanel,
  );
  glass.position.y = 0.004;
  glass.castShadow = true;
  glass.receiveShadow = true;
  g.add(glass);

  parent.add(g);

  // tiang tegak di sisi tinggi, dari atap ke bawah rangka
  const highX = x + (PANEL_W / 2) * Math.cos(TILT);
  const topY = roofY + LIFT + (PANEL_W / 2) * Math.sin(TILT) - 0.04;
  const postH = Math.max(0.02, topY - roofY);
  for (const dz of [-PANEL_L / 2 + 0.14, PANEL_L / 2 - 0.14]) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, postH, 0.035),
      mats.solarFrame,
    );
    post.position.set(highX, roofY + postH / 2, z + dz);
    post.castShadow = true;
    parent.add(post);
  }
  return g;
}

/** Bagi rentang [x0, x1] jadi kolom modul yang simetris di tengah. */
function columns(x0, x1) {
  const span = x1 - x0;
  const n = Math.max(1, Math.floor((span + GAP) / (PANEL_W + GAP) + 1e-6));
  const total = n * PANEL_W + (n - 1) * GAP;
  const start = x0 + (span - total) / 2 + PANEL_W / 2;
  return Array.from({ length: n }, (_, i) => start + i * (PANEL_W + GAP));
}

/** Baris modul dari z0 (dekat 0) ke z1 (negatif, ke belakang). */
function rows(z0, z1) {
  const span = Math.abs(z1 - z0);
  const n = Math.max(1, Math.floor((span + GAP) / (PANEL_L + GAP) + 1e-6));
  const total = n * PANEL_L + (n - 1) * GAP;
  const start = z0 - (span - total) / 2 - PANEL_L / 2;
  return Array.from({ length: n }, (_, i) => start - i * (PANEL_L + GAP));
}

export function addSolarPanels(model, mats) {
  const roof = model.userData.roof;
  const p = model.userData.params;
  if (!roof || !p || !mats.solarPanel) return null;

  const group = new THREE.Group();
  group.name = 'solar-array';
  roof.add(group);

  const a = p.mainLength;
  const b = p.mainWidth;
  const c = p.sideWidth;
  const d = b + p.sideLength;
  const roofY = p.height;

  // lengan samping (x 0..c, z 0..-d): dua kolom, empat baris
  for (const x of columns(EDGE, c - EDGE)) {
    for (const z of rows(-EDGE, -d + EDGE)) addPanel(group, mats, x, z, roofY);
  }

  // lengan utama (x c..a, z 0..-b): dua kolom, satu baris
  for (const x of columns(c + EDGE, a - EDGE)) {
    for (const z of rows(-EDGE, -b + EDGE)) addPanel(group, mats, x, z, roofY);
  }

  return group;
}
