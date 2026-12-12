import * as THREE from 'three';
import logoUrl from './assets/coffeehub-logo.webp';

/**
 * Papan nama 3D (channel letter) untuk atap kios.
 *
 * Huruf tidak digambar ulang dengan font lain: bentuk huruf diambil langsung
 * dari berkas logo CoffeeHub. Caranya: logo digambar ke kanvas, tinta gelapnya
 * dijadikan mask, tepi mask ditelusuri jadi poligon, lalu tiap poligon
 * diekstrusi jadi huruf timbul. Jadi bentuk hurufnya sama persis dengan logo.
 *
 * Tiap huruf punya dua bahan: muka huruf yang menyala (emissive) dan dinding
 * samping gelap sebagai bingkai. Dua set huruf dipasang punggung-punggung,
 * satu menghadap depan dan satu menghadap belakang, jadi tulisan terbaca
 * benar dari kedua sisi (tidak terbalik).
 */

const TRACE_W = 960;
const TRACE_H = 260;

const logoImage = new Image();
logoImage.src = logoUrl;

/* ------------------------------------------------------------- mask tinta */

/** Gambar logo ke kanvas, lalu ambil piksel tinta gelapnya sebagai mask. */
function inkMask() {
  const W = TRACE_W;
  const H = TRACE_H;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, W, H);

  let drawn = false;
  if (logoImage.complete && logoImage.naturalWidth) {
    // buang margin krem di sekeliling logo
    const c = document.createElement('canvas');
    c.width = logoImage.naturalWidth;
    c.height = logoImage.naturalHeight;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(logoImage, 0, 0);
    const d = cx.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width;
    let y0 = c.height;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        const lum = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722;
        if (d[i + 3] > 128 && lum < 170) {
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
          if (x > x1) x1 = x;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 > x0 && y1 > y0) {
      const bw = x1 - x0 + 1;
      const bh = y1 - y0 + 1;
      const s = Math.min((W - 8) / bw, (H - 8) / bh);
      const dw = bw * s;
      const dh = bh * s;
      ctx.drawImage(logoImage, x0, y0, bw, bh, (W - dw) / 2, (H - dh) / 2, dw, dh);
      drawn = true;
    }
  }

  // cadangan sementara sebelum berkas logo selesai dimuat (tinta hitam,
  // karena mask mencari piksel gelap)
  if (!drawn) {
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 150px "Arial Black", Impact, Arial, sans-serif';
    ctx.fillText('CoffeeHub.', W / 2, H / 2);
  }

  const data = ctx.getImageData(0, 0, W, H).data;
  const mask = new Uint8Array(W * H);
  let minX = W;
  let minY = H;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const lum = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
      if (data[i + 3] > 128 && lum < 170) {
        mask[y * W + x] = 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { mask, W, H, box: { minX, minY, maxX, maxY } };
}

/* ------------------------------------------------------------ telusur tepi */

/**
 * Telusuri tepi mask jadi gelung poligon. Tiap sisi piksel tinta yang
 * bersebelahan dengan latar dijadikan satu ruas berarah, lalu ruas-ruas itu
 * disambung jadi gelung tertutup. Lubang huruf (mis. dalam huruf "o")
 * otomatis jadi gelung sendiri.
 */
function traceLoops(mask, W, H) {
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : mask[y * W + x]);
  const edges = new Map();
  const key = (x, y) => x + ',' + y;
  const add = (x1, y1, x2, y2) => {
    const k = key(x1, y1);
    let list = edges.get(k);
    if (!list) edges.set(k, (list = []));
    list.push([x2, y2]);
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) add(x, y, x + 1, y);
      if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!at(x - 1, y)) add(x, y + 1, x, y);
    }
  }

  const loops = [];
  for (const [startKey, list] of edges) {
    while (list.length) {
      const [sx, sy] = startKey.split(',').map(Number);
      const loop = [[sx, sy]];
      let cur = list.pop();
      let guard = 0;
      while (cur && guard++ < 200000) {
        loop.push(cur);
        if (cur[0] === sx && cur[1] === sy) break;
        const next = edges.get(key(cur[0], cur[1]));
        if (!next || !next.length) break;
        cur = next.pop();
      }
      if (loop.length > 3) loops.push(loop);
    }
  }
  return loops;
}

/** Douglas-Peucker: kurangi titik tepi tanpa mengubah bentuk huruf. */
function simplify(pts, eps) {
  // gelung tertutup: buang titik terakhir yang sama dengan titik pertama,
  // kalau tidak, ruas awal-akhir panjangnya nol dan semua titik terbuang
  let p = pts;
  const n = p.length;
  if (n > 1 && p[0][0] === p[n - 1][0] && p[0][1] === p[n - 1][1]) p = p.slice(0, -1);
  if (p.length < 5) return p;
  const keep = new Uint8Array(p.length);
  keep[0] = 1;
  keep[p.length - 1] = 1;
  const stack = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = p[a];
    const [bx, by] = p[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let maxD = -1;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((p[i][0] - ax) * dy - (p[i][1] - ay) * dx) / len;
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > eps && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return p.filter((_, i) => keep[i]);
}

function area(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

function pointInPoly(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Gelung tepi -> Shape huruf (gelung dalam jadi lubang). */
function buildShapes(loops) {
  const sorted = loops
    .map((pts) => ({ pts, a: area(pts) }))
    .filter((l) => l.a > 4)
    .sort((a, b) => b.a - a.a);

  const outers = [];
  for (const loop of sorted) {
    const parent = outers.find((o) => pointInPoly(loop.pts[0], o.pts));
    if (parent) {
      parent.holes = parent.holes || [];
      parent.holes.push(loop.pts);
    } else {
      outers.push({ pts: loop.pts, holes: [] });
    }
  }

  return outers.map((o) => {
    const shape = new THREE.Shape(o.pts.map(([x, y]) => new THREE.Vector2(x, -y)));
    for (const h of o.holes) {
      shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, -y))));
    }
    return shape;
  });
}

/* --------------------------------------------------------------- papan 3D */

/**
 * Bangun papan nama 3D.
 * @param {object} opt
 * @param {number} opt.width  lebar kotak papan (m)
 * @param {number} opt.height tinggi kotak papan (m)
 * @param {number} opt.depth  tebal tiap huruf (m)
 * @param {number} opt.gap    celah antara dua set huruf (m)
 * @param {THREE.Material} opt.faceMat  bahan muka huruf (menyala)
 * @param {THREE.Material} opt.frameMat bahan dinding/bingkai huruf
 */
export function buildChannelSign({ width, height, depth = 0.07, gap = 0.09, faceMat, frameMat }) {
  const group = new THREE.Group();
  group.name = 'front-sign';

  const build = () => {
    while (group.children.length) {
      const child = group.children.pop();
      if (child.geometry) child.geometry.dispose();
    }

    const { mask, W, H, box } = inkMask();
    if (box.maxX < 0) return;

    const loops = traceLoops(mask, W, H)
      .map((pts) => simplify(pts, 0.9))
      .filter((pts) => pts.length > 3);
    const shapes = buildShapes(loops);
    if (!shapes.length) return;

    const inkW = box.maxX - box.minX + 1;
    const inkH = box.maxY - box.minY + 1;
    const s = Math.min(width / inkW, height / inkH);
    // bibir miring lebar: muka huruf jadi lebih kecil dari dinding luarnya,
    // sehingga bingkai gelapnya terlihat mengelilingi muka yang menyala
    const bevel = 0.016 / s;

    const geo = new THREE.ExtrudeGeometry(shapes, {
      depth: depth / s,
      bevelEnabled: true,
      bevelThickness: bevel * 0.75,
      bevelSize: bevel,
      bevelSegments: 2,
      steps: 1,
      curveSegments: 1,
    });
    geo.scale(s, s, s);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
    geo.computeBoundingBox();

    const size = geo.boundingBox.getSize(new THREE.Vector3());

    // inti huruf gelap setebal celah: menyatukan dua set huruf dan menutup
    // pandangan ke set belakang, jadi tidak ada huruf yang saling menimpa
    const coreGeo = new THREE.ExtrudeGeometry(shapes, {
      depth: gap / s,
      bevelEnabled: false,
      steps: 1,
      curveSegments: 1,
    });
    coreGeo.scale(s, s, s);
    coreGeo.computeBoundingBox();
    const cb = coreGeo.boundingBox;
    coreGeo.translate(-(cb.min.x + cb.max.x) / 2, -cb.min.y, -(cb.min.z + cb.max.z) / 2);
    const core = new THREE.Mesh(coreGeo, frameMat);
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);

    // dua set huruf kembar: satu di muka depan, satu di muka belakang
    const front = new THREE.Mesh(geo, [faceMat, frameMat]);
    front.position.z = gap / 2;
    front.castShadow = true;
    group.add(front);

    const back = new THREE.Mesh(geo, [faceMat, frameMat]);
    back.position.z = -gap / 2;
    back.rotation.y = Math.PI;
    back.castShadow = true;
    group.add(back);

    // batang penghubung tipis di dasar huruf supaya kedua set menyatu
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(size.x * 0.62, 0.026, gap + 0.02),
      frameMat,
    );
    bar.position.set(0, 0.013, 0);
    bar.castShadow = true;
    group.add(bar);
  };

  build();
  if (!logoImage.complete || !logoImage.naturalWidth) {
    logoImage.addEventListener('load', build, { once: true });
  }

  return group;
}
