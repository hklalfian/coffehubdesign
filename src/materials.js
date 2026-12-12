import * as THREE from 'three';
import logoUrl from './assets/coffeehub-logo.webp';
import bsiLogoUrl from './assets/bsi-logo.svg';

/**
 * Modul material & tekstur prosedural.
 * Semua tekstur dibuat lewat CanvasTexture supaya aplikasi tetap offline.
 * UV pada geometri ditulis dalam satuan METER, sehingga repeat tekstur = 1 / ukuran tile.
 */

export const SHEET_TILE = 0.9; // 1 tile = 0.9 m (9 rusuk @ 10 cm)

/* ------------------------------------------------- wordmark (berkas logo) */

const logoImage = new Image();
logoImage.src = logoUrl;

/** Bbox tinta logo di dalam berkas, untuk membuang margin krem. */
function logoInkBox(img) {
  const c = createCanvas(img.naturalWidth, img.naturalHeight);
  const cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  const { data } = cx.getImageData(0, 0, c.width, c.height);
  let x0 = c.width;
  let y0 = c.height;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4;
      const lum = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
      if (lum < 170) {
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    }
  }
  return { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Wordmark CoffeeHub. sebagai HURUF PUTIH solid di atas latar transparan:
 * tanpa papan, tanpa bingkai, tanpa teks tambahan. Huruf diambil dari berkas
 * logo (latar krem dibuang lewat alpha luminansi) lalu diwarnai putih rata.
 */
function drawWordmark(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // cadangan: block font tebal kalau berkas logo belum termuat
  if (!logoImage.complete || !logoImage.naturalWidth) {
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 176px "Arial Black", Impact, ui-sans-serif, Arial, sans-serif';
    ctx.fillText('CoffeeHub.', W / 2, H / 2 + 4);
    return false;
  }

  const box = logoInkBox(logoImage);
  if (box.w <= 0 || box.h <= 0) return false;

  const pad = 4;
  const s = Math.min((W - pad * 2) / box.w, (H - pad * 2) / box.h);
  const dw = Math.round(box.w * s);
  const dh = Math.round(box.h * s);

  const tmp = createCanvas(dw, dh);
  const tctx = tmp.getContext('2d', { willReadFrequently: true });
  tctx.drawImage(logoImage, box.x0, box.y0, box.w, box.h, 0, 0, dw, dh);
  const px = tctx.getImageData(0, 0, dw, dh);
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722;
    d[i] = 255;
    d[i + 1] = 255;
    d[i + 2] = 255;
    d[i + 3] = Math.round(255 * Math.min(1, Math.max(0, (232 - lum) / 110)));
  }
  tctx.putImageData(px, 0, 0);

  ctx.drawImage(tmp, Math.round((W - dw) / 2), Math.round((H - dh) / 2));
  return true;
}

/* --------------------------------------- brand PPOB (logo BSI, berkas SVG) */

const bsiImage = new Image();
bsiImage.src = bsiLogoUrl;
let bsiInk = null;

/** Bbox tinta logo BSI (dari alpha) supaya margin kosong di dalam SVG terbuang. */
function bsiInkBox() {
  if (bsiInk) return bsiInk;
  const W = bsiImage.naturalWidth || 960;
  const H = bsiImage.naturalHeight || 540;
  const c = createCanvas(W, H);
  const cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bsiImage, 0, 0, W, H);
  const { data } = cx.getImageData(0, 0, W, H);
  let x0 = W;
  let y0 = H;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    }
  }
  bsiInk =
    x1 >= x0 && y1 >= y0
      ? { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
      : { x0: 0, y0: 0, w: W, h: H };
  return bsiInk;
}

/** Tempel lockup BSI (logo + tulisan) di dalam kotak, rasio dijaga. */
function drawBsiLockup(ctx, dx, dy, dw, dh) {
  if (!bsiImage.complete || !bsiImage.naturalWidth) {
    // cadangan teks kalau berkas logo belum termuat
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(dh * 0.26)}px "Arial Black", Impact, ui-sans-serif, Arial, sans-serif`;
    ctx.fillText('bank syariah', dx + dw / 2, dy + dh * 0.42);
    ctx.fillText('indonesia', dx + dw / 2, dy + dh * 0.66);
    ctx.restore();
    return;
  }
  const box = bsiInkBox();
  const s = Math.min(dw / box.w, dh / box.h);
  const w = box.w * s;
  const h = box.h * s;
  ctx.drawImage(
    bsiImage,
    box.x0,
    box.y0,
    box.w,
    box.h,
    dx + (dw - w) / 2,
    dy + (dh - h) / 2,
    w,
    h,
  );
}

/* ------------------------------------------------------------ palet warna */

/**
 * Varian palet kios. Hanya warna yang berubah, bentuk & tata letak tetap.
 * Setiap palet punya warna PPOB sendiri yang berbeda dari dinding utama.
 */
export const PALETTES = {
  krem: {
    label: 'Krem',
    wall: { bottom: '#ddd2bd', top: '#221b15' },
    ppob: {
      wall: '#0f4a44',
      sign: ['#05413c', '#0a655e', '#0d7a72'],
      emblem: ['#08564f', '#0e837b'],
      amber: '#e0a04b',
    },
    trim: '#c9a468',
    roof: '#767c80',
    plinth: '#565751',
    counterBody: '#221d18',
    counterTop: '#946f45',
    floor: '#b08a61',
    deck: '#cbbeb0',
    seat: '#6b4229',
    accent: '#b08a4e',
  },
  hutan: {
    label: 'Hijau',
    wall: { bottom: '#cfc6ae', top: '#17332a' },
    ppob: {
      wall: '#122a48',
      sign: ['#0a2440', '#153b63', '#1d4d7d'],
      emblem: ['#0b2949', '#17456f'],
      amber: '#d7b26a',
    },
    trim: '#b8945a',
    roof: '#5f6b64',
    plinth: '#4f544d',
    counterBody: '#1b2620',
    counterTop: '#8a6a44',
    floor: '#a98c62',
    deck: '#c3c0ac',
    seat: '#5d4230',
    accent: '#b8945a',
  },
  terakota: {
    label: 'Terakota',
    wall: { bottom: '#d9b79b', top: '#2a1a13' },
    ppob: {
      wall: '#123c3a',
      sign: ['#0a3b34', '#0f5c52', '#137a6c'],
      emblem: ['#0d4a41', '#14806f'],
      amber: '#e2a45a',
    },
    trim: '#c08552',
    roof: '#6e625a',
    plinth: '#5a5149',
    counterBody: '#261914',
    counterTop: '#a0713f',
    floor: '#b58a5d',
    deck: '#d0bfa9',
    seat: '#6f3d26',
    accent: '#c08552',
  },
};

export const PALETTE_LIST = Object.entries(PALETTES).map(([key, p]) => ({
  key,
  label: p.label,
}));

let activePalette = PALETTES.krem;

/** Lightbox papan PPOB: tosca bergradasi, logo BSI putih, aksen oranye. */
function paintPpobSign(canvas) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d');
  const ppob = activePalette.ppob;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, ppob.sign[0]);
  bg.addColorStop(0.6, ppob.sign[1]);
  bg.addColorStop(1, ppob.sign[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const sheen = ctx.createLinearGradient(0, 0, 0, H);
  sheen.addColorStop(0, 'rgba(255,255,255,0.18)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = ppob.amber;
  ctx.fillRect(0, 0, W, 14);
  ctx.fillStyle = '#fbf6ea';
  ctx.fillRect(0, H - 12, W, 12);

  drawBsiLockup(ctx, 44, 46, 296, 228);

  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.fillRect(366, 58, 3, H - 126);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 116px "Arial Black", Impact, ui-sans-serif, Arial, sans-serif';
  ctx.fillText('PPOB', 404, 164);

  ctx.fillStyle = ppob.amber;
  ctx.font = '700 29px ui-sans-serif, system-ui, Arial, sans-serif';
  spacedText(ctx, 'BAYAR TAGIHAN', 404, 206, 4);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '500 21px ui-sans-serif, system-ui, Arial, sans-serif';
  ctx.fillText('pulsa · paket data · token listrik', 404, 250);
}

/** Emblem dinding: logo BSI di plakat tosca berbingkai putih + garis oranye. */
function paintPpobEmblem(canvas) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d');
  const ppob = activePalette.ppob;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, ppob.emblem[0]);
  bg.addColorStop(1, ppob.emblem[1]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 7;
  ctx.strokeRect(13, 13, W - 26, H - 26);

  drawBsiLockup(ctx, 66, 38, W - 132, H - 168);

  ctx.fillStyle = ppob.amber;
  ctx.fillRect(104, H - 100, W - 208, 6);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 40px ui-sans-serif, system-ui, Arial, sans-serif';
  spacedText(ctx, 'PPOB', W / 2, H - 42, 12);
}

/**
 * Stiker kaca jendela layanan: lockup BSI putih transparan (seperti stiker
 * cutting vinyl) supaya terbaca dari luar tanpa menutupi pandangan ke dalam.
 */
function paintPpobSticker(canvas) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // pendar tipis supaya huruf putih tetap terbaca di kaca terang
  ctx.save();
  ctx.shadowColor = 'rgba(8,52,50,0.55)';
  ctx.shadowBlur = 10;
  drawBsiLockup(ctx, 24, 34, W - 48, H - 68);
  ctx.restore();

  ctx.fillStyle = activePalette.ppob.amber;
  ctx.fillRect(W * 0.3, H - 26, W * 0.4, 6);
}

/** Material papan brand: canvas digambar ulang begitu logo BSI selesai dimuat. */
function brandPlateMaterial(paint, w, h, emissive = 0) {
  const canvas = createCanvas(w, h);
  paint(canvas);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xffffff,
    emissiveIntensity: emissive,
    roughness: 0.5,
    metalness: 0.06,
  });
  const refresh = () => {
    paint(canvas);
    tex.needsUpdate = true;
  };
  mat.userData.repaint = refresh;
  if (bsiImage.complete && bsiImage.naturalWidth) refresh();
  else bsiImage.addEventListener('load', refresh, { once: true });
  return mat;
}

let seed = 20260501;
function rnd() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}

function createCanvas(w, h = w) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/** Teks dengan jarak antar-huruf; titik acuan tetap tengah. */
function spacedText(ctx, text, x, y, spacing = 3) {
  const chars = [...text];
  let total = 0;
  for (const ch of chars) total += ctx.measureText(ch).width + spacing;
  total -= spacing;

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  let cursor = x - total / 2;
  for (const ch of chars) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + spacing;
  }
  ctx.textAlign = prevAlign;
}

/** Normal map ala Sobel dari luminansi canvas (untuk detail PBR halus). */
function normalFromCanvas(canvas, strength = 1.1) {
  const W = canvas.width;
  const H = canvas.height;
  const src = canvas.getContext('2d').getImageData(0, 0, W, H).data;
  const height = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    height[i] = (src[o] * 0.299 + src[o + 1] * 0.587 + src[o + 2] * 0.114) / 255;
  }

  const out = new Uint8ClampedArray(W * H * 4);
  const at = (x, y) => height[((y + H) % H) * W + ((x + W) % W)];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength * 2.2;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength * 2.2;
      const nx = -dx;
      const ny = -dy;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      const o = (y * W + x) * 4;
      out[o] = ((nx / len) * 0.5 + 0.5) * 255;
      out[o + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      out[o + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      out[o + 3] = 255;
    }
  }

  const nc = createCanvas(W, H);
  nc.getContext('2d').putImageData(new ImageData(out, W, H), 0, 0);
  return nc;
}

/** Peta roughness dari luminansi albedo (pengotor menyebar, bukan seragam). */
function roughnessFromCanvas(canvas, base = 0.82, spread = 0.16) {
  const W = canvas.width;
  const H = canvas.height;
  const src = canvas.getContext('2d').getImageData(0, 0, W, H).data;
  const nc = createCanvas(W, H);
  const ctx = nc.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    const lum = (src[o] * 0.299 + src[o + 1] * 0.587 + src[o + 2] * 0.114) / 255;
    const v = Math.max(0, Math.min(1, base + (lum - 0.5) * spread)) * 255;
    img.data[o] = v;
    img.data[o + 1] = v;
    img.data[o + 2] = v;
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return nc;
}

/* ------------------------------------------------------------------ seng */

const RIBS = 9; // 1 tile 0.9 m -> pitch 10 cm (seng gelombang standar)
const PAN_RATIO = 0.58; // porsi lembah datar dalam satu pitch

/** Warna dua varian seng atap: galvanis (abu gelap berbutir) & galvalum (silver). */
const SHEET_TONES = {
  galvanis: {
    pan: ['#555b5e', '#6d7478', '#7c8387'],
    rib: ['#4a5053', '#868d91', '#5a6164'],
    seam: 0.55,
    spangle: 0.13,
    streak: 0.13,
  },
  galvalum: {
    pan: ['#a7aeb1', '#bec5c8', '#cfd5d7'],
    rib: ['#99a1a4', '#d6dcde', '#a4acaf'],
    seam: 0.3,
    spangle: 0,
    streak: 0.08,
  },
};

/** Warna pita dinding mengikuti palet yang sedang aktif (lihat PALETTES). */
const WALL_PAINT = () => activePalette.wall;

function shadeHex(hex, k) {
  const c = parseInt(hex.slice(1), 16);
  const clamp8 = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp8(((c >> 16) & 255) * k);
  const g = clamp8(((c >> 8) & 255) * k);
  const b = clamp8((c & 255) * k);
  return `rgb(${r},${g},${b})`;
}

/** Tone seng dicat: warna dasar + sorot/bayangan rusuk, tanpa spangle. */
function paintedTone(base) {
  return {
    pan: [shadeHex(base, 0.82), base, shadeHex(base, 1.14)],
    rib: [shadeHex(base, 0.74), shadeHex(base, 1.12), shadeHex(base, 0.86)],
    seam: 0.5,
    spangle: 0,
    streak: 0.09,
  };
}

/** profil gelombang: lembah lebar + rusuk trapezoid dengan sorot & bayangan. */
function drawCorrugatedBase(ctx, S, tone) {
  const pitch = S / RIBS;
  const panW = pitch * PAN_RATIO;

  for (let i = 0; i < RIBS; i++) {
    const x = i * pitch;

    const pan = ctx.createLinearGradient(x, 0, x + panW, 0);
    pan.addColorStop(0, tone.pan[0]);
    pan.addColorStop(0.5, tone.pan[1]);
    pan.addColorStop(1, tone.pan[2]);
    ctx.fillStyle = pan;
    ctx.fillRect(x, 0, panW + 1, S);

    const rib = ctx.createLinearGradient(x + panW, 0, x + pitch, 0);
    rib.addColorStop(0, tone.rib[0]);
    rib.addColorStop(0.24, tone.rib[1]);
    rib.addColorStop(0.62, tone.rib[1]);
    rib.addColorStop(1, tone.rib[2]);
    ctx.fillStyle = rib;
    ctx.fillRect(x + panW, 0, pitch - panW + 1, S);

    // sisi rusuk: sorot tipis di kiri, bayangan di kanan
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x + panW + 1, 0, 2, S);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(x + pitch - 2, 0, 2, S);
  }
}

function corrugatedAlbedo(toneOrName) {
  const S = 512;
  const tone =
    typeof toneOrName === 'string' ? SHEET_TONES[toneOrName] : toneOrName;
  const canvas = createCanvas(S);
  const ctx = canvas.getContext('2d');
  drawCorrugatedBase(ctx, S, tone);

  // spangle: butiran kristal zinc khas seng galvanis
  if (tone.spangle > 0) {
    for (let i = 0; i < 1400; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const w = 3 + rnd() * 11;
      const h = 3 + rnd() * 8;
      const v = 96 + Math.floor(rnd() * 120);
      ctx.fillStyle = `rgba(${v},${v + 2},${v + 3},${tone.spangle})`;
      ctx.fillRect(x, y, w, h);
    }
  }

  // belang memanjang arah rib (kesan roll sheet)
  ctx.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 30; i++) {
    const x = rnd() * S;
    const w = 2 + rnd() * 9;
    const v = 210 + Math.floor(rnd() * 40);
    ctx.fillStyle = `rgba(${v},${v},${v},${tone.streak})`;
    ctx.fillRect(x, 0, w, S);
  }
  ctx.globalCompositeOperation = 'source-over';

  // sambungan panel: garis vertikal & horizontal tiap tile
  ctx.fillStyle = `rgba(28,32,34,${tone.seam * 0.8})`;
  ctx.fillRect(0, 0, 3, S);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(3, 0, 2, S);
  ctx.fillStyle = `rgba(28,32,34,${tone.seam * 0.55})`;
  ctx.fillRect(0, 0, S, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(0, 3, S, 2);

  // grain halus
  const img = ctx.getImageData(0, 0, S, S);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 10;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function corrugatedBump() {
  const S = 512;
  const canvas = createCanvas(S);
  const ctx = canvas.getContext('2d');
  const pitch = S / RIBS;
  const panW = pitch * PAN_RATIO;

  ctx.fillStyle = '#2c2c2c';
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < RIBS; i++) {
    const x = i * pitch;
    const g = ctx.createLinearGradient(x + panW, 0, x + pitch, 0);
    g.addColorStop(0, '#0e0e0e');
    g.addColorStop(0.22, '#f0f0f0');
    g.addColorStop(0.72, '#f0f0f0');
    g.addColorStop(1, '#0e0e0e');
    ctx.fillStyle = g;
    ctx.fillRect(x + panW, 0, pitch - panW + 1, S);
  }

  // cekungan pada sambungan panel
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, 4, S);
  ctx.fillRect(0, 0, S, 4);
  return canvas;
}

/* ------------------------------------------------------------------ kayu */

function woodAlbedo({ light = '#a9784a', dark = '#6c4526', planks = 6, seam = true } = {}) {
  const S = 512;
  const canvas = createCanvas(S);
  const ctx = canvas.getContext('2d');
  const pw = S / planks;
  for (let p = 0; p < planks; p++) {
    const x = p * pw;
    const g = ctx.createLinearGradient(x, 0, x + pw, 0);
    g.addColorStop(0, dark);
    g.addColorStop(0.35, light);
    g.addColorStop(0.65, light);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, pw + 1, S);

    // serat
    ctx.strokeStyle = 'rgba(60,38,20,0.20)';
    for (let i = 0; i < 14; i++) {
      ctx.lineWidth = 0.6 + rnd() * 1.4;
      ctx.beginPath();
      const gx = x + rnd() * pw;
      ctx.moveTo(gx, 0);
      for (let y = 0; y <= S; y += 32) {
        ctx.lineTo(gx + Math.sin((y / S) * Math.PI * 2 + p) * 2.2, y);
      }
      ctx.stroke();
    }
    if (seam) {
      ctx.fillStyle = 'rgba(40,24,12,0.55)';
      ctx.fillRect(x, 0, 2, S);
      ctx.fillStyle = 'rgba(255,235,205,0.10)';
      ctx.fillRect(x + 2, 0, 2, S);
    }
  }
  return canvas;
}

/* --------------------------------------------------------------- rumput */

function grassAlbedo() {
  const S = 512;
  const canvas = createCanvas(S);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3b4d28';
  ctx.fillRect(0, 0, S, S);

  // bercak warna; digambar berulang di tepi supaya tile tanpa sambungan
  for (let i = 0; i < 90; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 24 + rnd() * 76;
    const dark = rnd() > 0.5;
    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) {
        const cx = x + dx;
        const cy = y + dy;
        if (cx + r < 0 || cx - r > S || cy + r < 0 || cy - r > S) continue;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, dark ? 'rgba(34,48,25,0.6)' : 'rgba(84,104,54,0.45)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // helai rumput (dibungkus di tepi tile)
  for (let i = 0; i < 3200; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const len = 3 + rnd() * 10;
    const lean = (rnd() - 0.5) * 5;
    const shade = 40 + Math.floor(rnd() * 50);
    ctx.strokeStyle = `rgba(${Math.floor(shade * 0.72)},${shade + 22},${Math.floor(shade * 0.55)},0.5)`;
    ctx.lineWidth = 0.9 + rnd() * 0.9;

    const xs = x < 18 ? [0, S] : x > S - 18 ? [0, -S] : [0];
    const ys = y < 18 ? [0, S] : y > S - 18 ? [0, -S] : [0];
    for (const dx of xs) {
      for (const dy of ys) {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.quadraticCurveTo(x + dx + lean * 0.4, y + dy - len * 0.55, x + dx + lean, y + dy - len);
        ctx.stroke();
      }
    }
  }

  // sisa daun / tanah kering
  for (let i = 0; i < 80; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    ctx.fillStyle = `rgba(${110 + Math.floor(rnd() * 40)},${96 + Math.floor(rnd() * 30)},${56 + Math.floor(rnd() * 24)},0.3)`;
    const w = 1 + rnd() * 3;
    const hh = 1 + rnd() * 2;
    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) {
        ctx.fillRect(x + dx, y + dy, w, hh);
      }
    }
  }

  return canvas;
}

/* ------------------------------------------------------------ panel surya */

/** Sel surya: kisi sel biru gelap dengan garis busbar tipis dan bingkai silver. */
function solarPanelCanvas() {
  const W = 256;
  const H = 512;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0a1420';
  ctx.fillRect(0, 0, W, H);

  const cols = 6;
  const rows = 11;
  const pad = 9;
  const cw = (W - pad * 2) / cols;
  const ch = (H - pad * 2) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = pad + c * cw;
      const y = pad + r * ch;
      const g = ctx.createLinearGradient(x, y, x + cw, y + ch);
      g.addColorStop(0, '#122741');
      g.addColorStop(0.5, '#0b1a2e');
      g.addColorStop(1, '#06101d');
      ctx.fillStyle = g;
      ctx.fillRect(x + 1.4, y + 1.4, cw - 2.8, ch - 2.8);

      // busbar halus di tiap sel
      ctx.fillStyle = 'rgba(168,192,212,0.16)';
      ctx.fillRect(x + cw * 0.33, y + 2, 1, ch - 4);
      ctx.fillRect(x + cw * 0.66, y + 2, 1, ch - 4);
    }
  }

  // bingkai modul
  ctx.strokeStyle = '#b6c1c8';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, W - 6, H - 6);

  // kilau kaca miring
  const sheen = ctx.createLinearGradient(0, 0, W, H);
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.02)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  return canvas;
}

/* ------------------------------------------------------- soffit & gravel */

/** Langit-langit kayu di bawah kanopi: papan sempit hangat dengan celah gelap. */
function soffitAlbedo() {
  const S = 512;
  const canvas = createCanvas(S);
  const ctx = canvas.getContext('2d');
  const slats = 7;
  const sw = S / slats;

  ctx.fillStyle = '#3a1f10';
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < slats; i++) {
    const x = i * sw;
    const g = ctx.createLinearGradient(x, 0, x + sw, 0);
    g.addColorStop(0, '#5e3f1e');
    g.addColorStop(0.22, '#a2763f');
    g.addColorStop(0.6, '#8a602f');
    g.addColorStop(1, '#4d3217');
    ctx.fillStyle = g;
    ctx.fillRect(x + 2, 0, sw - 4, S);

    // serat kayu searah papan
    ctx.strokeStyle = 'rgba(70,38,16,0.22)';
    for (let k = 0; k < 10; k++) {
      ctx.lineWidth = 0.6 + rnd() * 1.2;
      const gx = x + 6 + rnd() * (sw - 12);
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      for (let y = 0; y <= S; y += 40) {
        ctx.lineTo(gx + Math.sin((y / S) * Math.PI * 2 + i) * 1.6, y);
      }
      ctx.stroke();
    }

    // celah antar papan
    ctx.fillStyle = 'rgba(24,12,4,0.85)';
    ctx.fillRect(x, 0, 2, S);
  }

  return canvas;
}

/**
 * Kerikil individual (batu tidak beraturan, berbagai ukuran & warna): albedo
 * plus height untuk normal map dan bayangan kontak antar batu.
 */
function gravelMaps() {
  const S = 1024;
  const albedo = createCanvas(S);
  const height = createCanvas(S);
  const a = albedo.getContext('2d');
  const h = height.getContext('2d');

  a.fillStyle = '#2c2a25';
  a.fillRect(0, 0, S, S);
  h.fillStyle = '#141414';
  h.fillRect(0, 0, S, S);

  const stones = 1500;
  for (let i = 0; i < stones; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 3.4 + Math.pow(rnd(), 1.9) * 15;
    const sides = 6 + Math.floor(rnd() * 5);
    const pts = [];
    for (let k = 0; k < sides; k++) {
      const ang = (k / sides) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
      const rr = r * (0.6 + rnd() * 0.5);
      pts.push([Math.cos(ang) * rr, Math.sin(ang) * rr]);
    }
    const tone = 42 + Math.floor(rnd() * 84);
    const warm = Math.floor(rnd() * 16);
    const rot = rnd() * Math.PI;

    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) {
        const cx = x + dx;
        const cy = y + dy;
        if (cx < -r || cx > S + r || cy < -r || cy > S + r) continue;

        a.save();
        a.translate(cx, cy);
        a.rotate(rot);
        a.beginPath();
        pts.forEach(([px, py], k) => (k ? a.lineTo(px, py) : a.moveTo(px, py)));
        a.closePath();
        const g = a.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, `rgb(${tone + 46 + warm},${tone + 42},${tone + 30})`);
        g.addColorStop(0.5, `rgb(${tone + warm},${tone - 2},${tone - 10})`);
        g.addColorStop(1, `rgb(${Math.max(14, tone - 34)},${Math.max(12, tone - 36)},${Math.max(10, tone - 38)})`);
        a.fillStyle = g;
        a.fill();
        a.strokeStyle = 'rgba(12,10,8,0.5)';
        a.lineWidth = 1.2;
        a.stroke();
        a.restore();

        h.save();
        h.translate(cx, cy);
        h.rotate(rot);
        h.beginPath();
        pts.forEach(([px, py], k) => (k ? h.lineTo(px, py) : h.moveTo(px, py)));
        h.closePath();
        const hg = h.createRadialGradient(-r * 0.2, -r * 0.25, 0, 0, 0, r);
        hg.addColorStop(0, '#f2f2f2');
        hg.addColorStop(0.65, '#b0b0b0');
        hg.addColorStop(1, '#242424');
        h.fillStyle = hg;
        h.fill();
        h.restore();
      }
    }
  }

  return { albedo, height };
}

/* ------------------------------------------------------------ vegetasi */

/** Kulit kayu: alur vertikal + bercak lumut. */
/** Aspal: abu-abu gelap dengan bercak tambalan, agregat halus, dan retak tipis. */
function asphaltAlbedo() {
  const S = 512;
  const canvas = createCanvas(S);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#2f3134';
  ctx.fillRect(0, 0, S, S);

  // bercak aus / tambalan, digambar berulang di tepi agar tile tanpa sambungan
  for (let i = 0; i < 40; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 26 + rnd() * 110;
    const dark = rnd() > 0.42;
    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, dark ? 'rgba(23,24,26,0.55)' : 'rgba(88,88,86,0.3)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // butiran agregat
  for (let i = 0; i < 16000; i++) {
    const t = 46 + Math.floor(rnd() * 74);
    ctx.fillStyle = `rgba(${t},${t + 1},${t + 3},${0.12 + rnd() * 0.42})`;
    const w = 0.7 + rnd() * 1.9;
    ctx.fillRect(rnd() * S, rnd() * S, w, w);
  }

  // retak halus
  for (let i = 0; i < 16; i++) {
    let x = rnd() * S;
    let y = rnd() * S;
    ctx.strokeStyle = 'rgba(16,16,17,0.5)';
    ctx.lineWidth = 0.8 + rnd() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 9; k++) {
      x += (rnd() - 0.5) * 26;
      y += (rnd() - 0.5) * 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  return canvas;
}

/** Trotoar: paving blok abu-abu dengan nat gelap. */
function pavementAlbedo() {
  const S = 512;
  const canvas = createCanvas(S);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#6f6c64';
  ctx.fillRect(0, 0, S, S);

  const cols = 4;
  const rows = 8;
  const bw = S / cols;
  const bh = S / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const off = r % 2 ? bw / 2 : 0;
      const x = c * bw + off;
      const y = r * bh;
      const t = 128 + Math.floor(rnd() * 36);
      ctx.fillStyle = `rgb(${t},${t - 3},${t - 11})`;
      ctx.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
      for (let k = 0; k < 24; k++) {
        const g = 92 + Math.floor(rnd() * 86);
        ctx.fillStyle = `rgba(${g},${g},${g - 6},${0.1 + rnd() * 0.2})`;
        ctx.fillRect(x + rnd() * bw, y + rnd() * bh, 1 + rnd() * 2, 1 + rnd() * 2);
      }
    }
  }

  return canvas;
}

/** Kulit kayu: alur vertikal + bercak lumut. */
function barkCanvas() {
  const S = 512;
  const canvas = createCanvas(S);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#4b3b2c';
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 230; i++) {
    const x = rnd() * S;
    const w = 1 + rnd() * 8;
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, 'rgba(22,14,8,0.6)');
    g.addColorStop(0.45, 'rgba(30,20,12,0.22)');
    g.addColorStop(1, 'rgba(128,98,66,0.22)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= S; y += 24) ctx.lineTo(x + Math.sin(y * 0.03 + i) * 3, y);
    for (let y = S; y >= 0; y -= 24) ctx.lineTo(x + w + Math.sin(y * 0.03 + i) * 3, y);
    ctx.closePath();
    ctx.fill();
  }

  for (let i = 0; i < 800; i++) {
    const g = 130 + Math.floor(rnd() * 60);
    ctx.fillStyle = `rgba(${g},${g - 12},${g - 36},${0.03 + rnd() * 0.08})`;
    ctx.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 12, 1 + rnd() * 3);
  }

  return canvas;
}

/** Sekumpulan daun (alpha) untuk kartu foliage ber-instance. */
function leafClusterCanvas() {
  const S = 512;
  const canvas = createCanvas(S);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  for (let i = 0; i < 36; i++) {
    const cx = S / 2 + (rnd() - 0.5) * S * 0.74;
    const cy = S / 2 + (rnd() - 0.5) * S * 0.78;
    const len = S * (0.07 + rnd() * 0.075);
    const wid = len * (0.34 + rnd() * 0.2);
    const ang = rnd() * Math.PI * 2;
    const hue = 74 + rnd() * 36;
    const light = 20 + rnd() * 20;
    const sat = 24 + rnd() * 24;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.bezierCurveTo(wid, -len * 0.45, wid * 0.85, len * 0.45, 0, len);
    ctx.bezierCurveTo(-wid * 0.85, len * 0.45, -wid, -len * 0.45, 0, -len);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -len, 0, len);
    g.addColorStop(0, `hsl(${hue} ${sat}% ${light + 11}%)`);
    g.addColorStop(1, `hsl(${hue - 8} ${sat}% ${Math.max(11, light - 7)}%)`);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = `hsla(${hue - 10} ${sat}% ${light + 20}% / 0.45)`;
    ctx.lineWidth = Math.max(0.6, len * 0.02);
    ctx.beginPath();
    ctx.moveTo(0, -len * 0.92);
    ctx.lineTo(0, len * 0.92);
    ctx.stroke();
    ctx.restore();
  }

  return canvas;
}

/** Rumpun rumput liar untuk kontak tanah. */
function tuftCanvas() {
  const W = 256;
  const H = 256;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = 'round';

  for (let i = 0; i < 16; i++) {
    const x = W * 0.5 + (rnd() - 0.5) * W * 0.72;
    const hgt = H * (0.35 + rnd() * 0.58);
    const lean = (rnd() - 0.5) * W * 0.4;
    ctx.strokeStyle = `hsl(${72 + rnd() * 32} ${26 + rnd() * 22}% ${16 + rnd() * 16}%)`;
    ctx.lineWidth = 1.6 + rnd() * 2.6;
    ctx.beginPath();
    ctx.moveTo(x, H);
    ctx.quadraticCurveTo(x + lean * 0.4, H - hgt * 0.6, x + lean, H - hgt);
    ctx.stroke();
  }

  return canvas;
}

/**
 * Kanvas wordmark transparan: hanya huruf putih (tanpa papan/bingkai/teks lain).
 * Huruf digambar ulang otomatis saat berkas logo selesai dimuat.
 */
let redrawSign = null;

function signCanvas() {
  const canvas = createCanvas(1024, 256);
  redrawSign = () => drawWordmark(canvas);
  redrawSign();
  return canvas;
}

/* --------------------------------------------------------------- hologram */

/**
 * Peta pendar hologram: garis pindai tipis mendatar di atas dasar putih.
 * Dipakai sebagai emissiveMap muka huruf, lalu digeser pelan tiap frame
 * (lihat main.js) supaya terlihat seperti pindai hologram.
 */
function holoScanCanvas() {
  const S = 256;
  const canvas = createCanvas(S);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, S, S);

  const step = 8;
  for (let y = 0; y < S; y += step) {
    const g = ctx.createLinearGradient(0, y, 0, y + step);
    g.addColorStop(0, 'rgba(52,52,52,0.9)');
    g.addColorStop(0.4, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(160,160,160,0.95)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, S, step);
  }

  return canvas;
}

/** Halo lembut (elips putih pudar) di belakang huruf: pendar khas hologram. */
function holoHaloCanvas() {
  const S = 256;
  const canvas = createCanvas(S);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.42, 'rgba(255,255,255,0.34)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.09)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return canvas;
}

/* -------------------------------------------------------------- kode sisi */

const sideLabelCache = new Map();

function sideLabelCanvas(code, sizeText) {
  const W = 340;
  const H = 200;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(10,13,16,0.88)';
  ctx.fillRect(6, 6, W - 12, H - 12);

  ctx.strokeStyle = 'rgba(216,161,93,0.95)';
  ctx.lineWidth = 6;
  ctx.strokeRect(9, 9, W - 18, H - 18);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6d7a6';
  ctx.font = '700 104px ui-sans-serif, system-ui, Arial, sans-serif';
  ctx.fillText(code, W / 2, 122);

  ctx.fillStyle = '#9fb0ba';
  ctx.font = '600 34px ui-sans-serif, system-ui, Arial, sans-serif';
  ctx.fillText(sizeText, W / 2, 168);

  return canvas;
}

/** SpriteMaterial per kode sisi (di-cache, dipakai ulang tiap rebuild). */
export function sideLabelMaterial(code, sizeText) {
  const key = `${code}|${sizeText}`;
  const cached = sideLabelCache.get(key);
  if (cached) return cached;

  const tex = new THREE.CanvasTexture(sideLabelCanvas(code, sizeText));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  sideLabelCache.set(key, mat);
  return mat;
}

const zoneCache = new Map();

function zonePlateCanvas(text) {
  const W = 384;
  const H = 152;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#efe2c6';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#b07d2b';
  ctx.lineWidth = 5;
  ctx.strokeRect(9, 9, W - 18, H - 18);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#2b2115';
  ctx.font = '700 66px ui-sans-serif, system-ui, Arial, sans-serif';
  spacedText(ctx, text, W / 2, H / 2 + 24, 8);

  return canvas;
}

/** Papan penanda zona (DAPUR / BAR / KASIR) di muka counter. */
export function zonePlateMaterial(text) {
  const cached = zoneCache.get(text);
  if (cached) return cached;

  const tex = new THREE.CanvasTexture(zonePlateCanvas(text));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.66, metalness: 0.04 });
  zoneCache.set(text, mat);
  return mat;
}

/* --------------------------------------------------------------- material */

function repeatTexture(canvas, { srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / SHEET_TILE, 1 / SHEET_TILE);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createMaterials() {
  const galvalumCanvas = corrugatedAlbedo('galvalum');
  const galvalumMap = repeatTexture(galvalumCanvas);
  const wall = WALL_PAINT();
  const paintBottomCanvas = corrugatedAlbedo(paintedTone(wall.bottom));
  const paintTopCanvas = corrugatedAlbedo(paintedTone(wall.top));
  const paintBottomMap = repeatTexture(paintBottomCanvas);
  const paintTopMap = repeatTexture(paintTopCanvas);

  // normal map profil seng (menggantikan bump lama, lebih akurat terhadap cahaya)
  const sheetNormal = repeatTexture(normalFromCanvas(corrugatedBump(), 1.45), { srgb: false });

  const woodCanvas = woodAlbedo();
  const woodMap = repeatTexture(woodCanvas);
  const woodNormal = repeatTexture(normalFromCanvas(woodCanvas, 0.75), { srgb: false });
  const woodRough = repeatTexture(roughnessFromCanvas(woodCanvas, 0.6, 0.3), { srgb: false });

  const deckCanvas = woodAlbedo({ light: '#8a7156', dark: '#453426', planks: 5 });
  const deckMap = repeatTexture(deckCanvas);
  const deckNormal = repeatTexture(normalFromCanvas(deckCanvas, 0.9), { srgb: false });
  const deckRough = repeatTexture(roughnessFromCanvas(deckCanvas, 0.72, 0.26), { srgb: false });

  const soffitCanvas = soffitAlbedo();
  const soffitMap = repeatTexture(soffitCanvas);
  soffitMap.repeat.set(1 / 0.9, 1 / 0.9);
  const soffitNormal = repeatTexture(normalFromCanvas(soffitCanvas, 1.2), { srgb: false });
  soffitNormal.repeat.set(1 / 0.9, 1 / 0.9);

  const gravel = gravelMaps();
  const gravelMap = repeatTexture(gravel.albedo);
  gravelMap.repeat.set(1 / 0.5, 1 / 0.5);
  const gravelNormal = repeatTexture(normalFromCanvas(gravel.height, 2.4), { srgb: false });
  gravelNormal.repeat.set(1 / 0.5, 1 / 0.5);
  const gravelRough = repeatTexture(roughnessFromCanvas(gravel.albedo, 0.87, 0.22), { srgb: false });
  gravelRough.repeat.set(1 / 0.5, 1 / 0.5);

  const barkTexCanvas = barkCanvas();
  const barkMap = repeatTexture(barkTexCanvas);
  barkMap.repeat.set(1 / 0.55, 1 / 0.55);
  const barkNormal = repeatTexture(normalFromCanvas(barkTexCanvas, 1.7), { srgb: false });
  barkNormal.repeat.set(1 / 0.55, 1 / 0.55);

  const paintedSheet = (map, roughMap) =>
    new THREE.MeshPhysicalMaterial({
      map,
      normalMap: sheetNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: roughMap,
      roughness: 0.72,
      metalness: 0.05,
      clearcoat: 0.16,
      clearcoatRoughness: 0.62,
      color: 0xffffff,
      envMapIntensity: 0.7,
    });

  // dinding kontainer 2 warna: pita bawah hitam doff, pita atas hijau sage doff
  const sheetBottom = paintedSheet(
    paintBottomMap,
    repeatTexture(roughnessFromCanvas(paintBottomCanvas, 0.6, 0.34), { srgb: false }),
  );
  const sheetTop = paintedSheet(
    paintTopMap,
    repeatTexture(roughnessFromCanvas(paintTopCanvas, 0.64, 0.3), { srgb: false }),
  );

  // cat area PPOB: seng bergelombang yang sama, tema hijau-tosca + les putih & oranye
  const paintedWall = (hex, rough) => {
    const canvas = corrugatedAlbedo(paintedTone(hex));
    return paintedSheet(
      repeatTexture(canvas),
      repeatTexture(roughnessFromCanvas(canvas, rough, 0.3), { srgb: false }),
    );
  };
  // sudut PPOB memakai warna dinding utama (espresso + krem + kuningan), supaya
  // kios terbaca satu warna. Warna BSI tetap muncul di papan brand yang menyala.
  const sheetPpob = paintedWall(activePalette.ppob.wall, 0.56);
  const sheetPpobWhite = paintedWall(activePalette.wall.bottom, 0.5);
  const sheetPpobAccent = paintedWall(activePalette.trim, 0.44);

  // atap & kanopi: seng atap galvalum (silver terang, lebih mengkilap)
  const roofSheet = new THREE.MeshStandardMaterial({
    map: galvalumMap,
    normalMap: sheetNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: repeatTexture(roughnessFromCanvas(galvalumCanvas, 0.42, 0.3), { srgb: false }),
    // atap seng dibuat lebih gelap (grafit) supaya tidak menyilaukan dan terlihat rapi
    color: new THREE.Color(activePalette.roof),
    metalness: 0.62,
    roughness: 0.5,
    envMapIntensity: 1.05,
  });

  const holo = new THREE.MeshStandardMaterial({
    color: 0x23272b,
    metalness: 0.92,
    roughness: 0.34,
    envMapIntensity: 1.15,
  });

  // muka atas kanopi: hitam doff, tidak memantulkan langit
  const canopy = new THREE.MeshStandardMaterial({
    color: 0x1a1c1e,
    metalness: 0.16,
    roughness: 0.84,
    envMapIntensity: 0.3,
  });

  const holoLight = new THREE.MeshStandardMaterial({
    color: 0x3a4045,
    metalness: 0.85,
    roughness: 0.42,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xe4f1f4,
    metalness: 0.0,
    roughness: 0.035,
    transparent: true,
    opacity: 0.14,
    ior: 1.52,
    reflectivity: 0.55,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.6,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const plinth = new THREE.MeshStandardMaterial({
    color: new THREE.Color(activePalette.plinth),
    roughness: 0.88,
    metalness: 0.05,
  });

  const floor = new THREE.MeshStandardMaterial({
    map: woodMap,
    color: new THREE.Color(activePalette.floor),
    normalMap: woodNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: woodRough,
    roughness: 0.72,
    metalness: 0.02,
  });

  const deck = new THREE.MeshStandardMaterial({
    map: deckMap,
    color: new THREE.Color(activePalette.deck),
    normalMap: deckNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: deckRough,
    roughness: 0.74,
    metalness: 0.02,
  });

  const counterTop = new THREE.MeshPhysicalMaterial({
    map: woodMap,
    color: new THREE.Color(activePalette.counterTop),
    normalMap: woodNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.52,
    metalness: 0.04,
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
  });

  const counterBody = new THREE.MeshStandardMaterial({
    color: new THREE.Color(activePalette.counterBody),
    roughness: 0.66,
    metalness: 0.2,
  });

  const machine = new THREE.MeshStandardMaterial({
    color: 0xa9b2b7,
    metalness: 1.0,
    roughness: 0.26,
    envMapIntensity: 1.3,
  });

  // aksen kuningan: baki, gagang, dan detail kecil di bar
  const accent = new THREE.MeshStandardMaterial({
    color: new THREE.Color(activePalette.accent),
    metalness: 0.72,
    roughness: 0.32,
  });

  const cup = new THREE.MeshStandardMaterial({
    color: 0xf1e9dc,
    roughness: 0.72,
    metalness: 0.0,
  });

  const seat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(activePalette.seat),
    roughness: 0.8,
    metalness: 0.06,
  });

  const grassMap = repeatTexture(grassAlbedo());
  grassMap.repeat.set(92 / 4.5, 92 / 4.5); // tile rumput ~4,5 m pada hamparan 92 m
  const grassNormal = repeatTexture(normalFromCanvas(grassMap.image, 0.85), { srgb: false });
  grassNormal.repeat.copy(grassMap.repeat);

  const grass = new THREE.MeshStandardMaterial({
    map: grassMap,
    normalMap: grassNormal,
    normalScale: new THREE.Vector2(0.6, 0.6),
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0.0,
  });

  const bark = new THREE.MeshStandardMaterial({
    map: barkMap,
    normalMap: barkNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    color: 0xd8c4ac,
    roughness: 0.94,
    metalness: 0.0,
  });

  const leaf = new THREE.MeshStandardMaterial({
    color: 0x4f6b37,
    roughness: 0.88,
    metalness: 0.0,
    flatShading: true,
  });

  const leafDark = new THREE.MeshStandardMaterial({
    color: 0x3b5329,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
  });

  // garis kuningan tipis di antara dua pita dinding
  const trim = new THREE.MeshStandardMaterial({
    color: new THREE.Color(activePalette.trim),
    roughness: 0.34,
    metalness: 0.55,
  });

  const signPlate = signCanvas();
  const signTex = new THREE.CanvasTexture(signPlate);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.anisotropy = 8;
  if (!logoImage.complete || !logoImage.naturalWidth) {
    logoImage.addEventListener(
      'load',
      () => {
        if (redrawSign && redrawSign()) signTex.needsUpdate = true;
      },
      { once: true },
    );
  }
  // huruf putih solid, latar transparan; saat malam menyala merah (lihat environment.js)
  const sign = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.06,
    transparent: true,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.5,
    metalness: 0.05,
  });

  // papan nama 3D: muka huruf yang menyala + dinding huruf gelap (bingkai).
  // Saat malam muka huruf menyala seperti hologram: pendar sian dingin dengan
  // garis pindai tipis yang bergerak pelan (digeser di main.js).
  const holoTex = new THREE.CanvasTexture(holoScanCanvas());
  holoTex.wrapS = THREE.RepeatWrapping;
  holoTex.wrapT = THREE.RepeatWrapping;
  // UV huruf masih dalam satuan piksel mask (960 px ≈ 2 m), jadi repeat kecil
  // supaya jarak garis pindai ±1,5 cm
  holoTex.repeat.set(0.0045, 0.0045);
  holoTex.anisotropy = 8;
  const signFace = new THREE.MeshStandardMaterial({
    color: 0xf7f2e8,
    emissive: 0xffffff,
    emissiveMap: holoTex,
    emissiveIntensity: 0.06,
    roughness: 0.32,
    metalness: 0.08,
    envMapIntensity: 0.7,
  });
  // halo aditif di belakang huruf: pendar lembut di sekeliling tulisan
  const haloTex = new THREE.CanvasTexture(holoHaloCanvas());
  haloTex.colorSpace = THREE.SRGBColorSpace;
  const signHalo = new THREE.MeshBasicMaterial({
    map: haloTex,
    color: 0x9fe3ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const signFrame = new THREE.MeshStandardMaterial({
    color: 0x15171b,
    roughness: 0.42,
    metalness: 0.55,
  });
  // punggung papan: hitam doff, tanpa pantulan langit, jadi dari belakang
  // hanya terlihat siluet gelap (bukan huruf yang terbaca terbalik)
  const signBack = new THREE.MeshStandardMaterial({
    color: 0x08090b,
    roughness: 0.96,
    metalness: 0.05,
  });

  // panel surya di atap: kaca sel biru gelap + rangka aluminium
  const solarTex = new THREE.CanvasTexture(solarPanelCanvas());
  solarTex.colorSpace = THREE.SRGBColorSpace;
  solarTex.anisotropy = 8;
  const solarPanel = new THREE.MeshPhysicalMaterial({
    map: solarTex,
    metalness: 0.12,
    roughness: 0.42,
    clearcoat: 0.3,
    clearcoatRoughness: 0.3,
    envMapIntensity: 0.55,
  });
  // tembaga untuk ujung penangkal petir dan klem pentanahan
  const copper = new THREE.MeshStandardMaterial({
    color: 0xb87333,
    metalness: 0.9,
    roughness: 0.3,
    envMapIntensity: 1.2,
  });

  const solarFrame = new THREE.MeshStandardMaterial({
    color: 0x7d868c,
    metalness: 0.8,
    roughness: 0.44,
    envMapIntensity: 0.9,
  });

  const lampShade = new THREE.MeshStandardMaterial({
    color: 0x2b2b2a,
    metalness: 0.7,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });

  const bulb = new THREE.MeshStandardMaterial({
    color: 0xfff2d8,
    emissive: 0xffbe78,
    emissiveIntensity: 3.2,
    roughness: 0.4,
  });

  // pita LED di kanal dinding: terang, tapi tidak sepanas bohlam terbuka
  const ledStrip = new THREE.MeshStandardMaterial({
    color: 0xffe9c8,
    emissive: 0xffd2a0,
    emissiveIntensity: 0.6,
    roughness: 0.5,
  });

  const ground = new THREE.MeshStandardMaterial({
    color: 0x1a2024,
    roughness: 0.94,
    metalness: 0.04,
  });

  // langit-langit kayu kanopi: dipanaskan sedikit supaya terasa lampu kuning
  const soffit = new THREE.MeshStandardMaterial({
    map: soffitMap,
    normalMap: soffitNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: 0xd6c0a0,
    roughness: 0.8,
    metalness: 0.02,
    emissive: 0x2a1206,
    emissiveIntensity: 0.28,
  });

  const gravelMat = new THREE.MeshStandardMaterial({
    map: gravelMap,
    normalMap: gravelNormal,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: gravelRough,
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0.0,
  });

  // daun & rumput liar: kartu alpha untuk instancing
  const leafTex = new THREE.CanvasTexture(leafClusterCanvas());
  leafTex.colorSpace = THREE.SRGBColorSpace;
  leafTex.anisotropy = 8;
  const leafCard = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.7,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });

  const tuftTex = new THREE.CanvasTexture(tuftCanvas());
  tuftTex.colorSpace = THREE.SRGBColorSpace;
  tuftTex.anisotropy = 4;
  const grassTuft = new THREE.MeshStandardMaterial({
    map: tuftTex,
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.5,
  });

  const planter = new THREE.MeshStandardMaterial({
    color: 0x24272a,
    roughness: 0.62,
    metalness: 0.35,
  });

  // baja stainless untuk dapur (counter, hood, kompor, bak cuci)
  const steel = new THREE.MeshStandardMaterial({
    color: 0xc9d0d5,
    metalness: 0.92,
    roughness: 0.34,
    envMapIntensity: 1.1,
  });

  // krom mengkilap untuk kran air (lebih terang & lebih halus dari steel)
  const chrome = new THREE.MeshStandardMaterial({
    color: 0xe4e8ea,
    metalness: 1,
    roughness: 0.14,
    envMapIntensity: 1.5,
  });

  // layar monitor (kasir & PPOB): kaca gelap dengan pendar biru
  const screen = new THREE.MeshStandardMaterial({
    color: 0x101a2a,
    emissive: 0x2f6bd6,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.2,
  });

  // papan putih (meja PPOB, kertas)
  const board = new THREE.MeshStandardMaterial({
    color: 0xeae3d6,
    roughness: 0.62,
    metalness: 0.04,
  });

  // --- jalan raya: aspal, trotoar paving, kanstin, dan cat marka
  const asphaltCanvas = asphaltAlbedo();
  const asphaltMap = repeatTexture(asphaltCanvas);
  asphaltMap.repeat.set(1, 1); // UV geometri sudah dihitung per 4 m
  const asphaltNormal = repeatTexture(normalFromCanvas(asphaltCanvas, 0.9), { srgb: false });
  asphaltNormal.repeat.set(1, 1);
  const asphalt = new THREE.MeshStandardMaterial({
    map: asphaltMap,
    normalMap: asphaltNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.03,
  });

  const pavementCanvas = pavementAlbedo();
  const pavementMap = repeatTexture(pavementCanvas);
  pavementMap.repeat.set(1, 1);
  const pavementNormal = repeatTexture(normalFromCanvas(pavementCanvas, 0.8), { srgb: false });
  pavementNormal.repeat.set(1, 1);
  const pavement = new THREE.MeshStandardMaterial({
    map: pavementMap,
    normalMap: pavementNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.02,
  });

  const curb = new THREE.MeshStandardMaterial({
    color: 0xb7b2a6,
    roughness: 0.88,
    metalness: 0.02,
  });

  const roadLine = new THREE.MeshStandardMaterial({
    color: 0xe6e3d8,
    roughness: 0.66,
    metalness: 0.02,
  });

  // lampu jalan di pembatas median: nyala hangat saat malam (lihat environment.js)
  const streetLamp = new THREE.MeshStandardMaterial({
    color: 0xfff4dc,
    emissive: 0xffe7b4,
    emissiveIntensity: 0.25,
    roughness: 0.4,
    metalness: 0.05,
  });

  // papan menu A-frame: papan tulis gelap bertulisan kapur
  const menuBoard = (() => {
    const W = 384;
    const H = 576;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1d2a24';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(240,235,220,0.5)';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, W - 32, H - 32);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2ebda';
    ctx.font = '700 46px Georgia, serif';
    ctx.fillText('MENU', W / 2, 90);
    ctx.font = 'italic 21px Georgia, serif';
    ctx.fillStyle = 'rgba(242,235,218,0.72)';
    ctx.fillText('coffee · eats', W / 2, 122);

    ctx.setLineDash([6, 8]);
    ctx.strokeStyle = 'rgba(240,235,220,0.32)';
    ctx.beginPath();
    ctx.moveTo(48, 146);
    ctx.lineTo(W - 48, 146);
    ctx.stroke();
    ctx.setLineDash([]);

    const items = [
      ['Espresso', '12'],
      ['Americano', '15'],
      ['Kopi Susu', '18'],
      ['Cappuccino', '20'],
      ['Matcha Latte', '22'],
      ['Croissant', '15'],
    ];
    let y = 194;
    for (const [name, price] of items) {
      ctx.textAlign = 'left';
      ctx.font = '500 24px Georgia, serif';
      ctx.fillStyle = '#efe7d5';
      ctx.fillText(name, 52, y);
      ctx.textAlign = 'right';
      ctx.fillText(price + 'k', W - 52, y);
      y += 46;
    }

    ctx.textAlign = 'center';
    ctx.font = '600 19px Georgia, serif';
    ctx.fillStyle = 'rgba(242,235,218,0.78)';
    ctx.fillText('PPOB · BAYAR TAGIHAN', W / 2, H - 56);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.84, metalness: 0.02 });
  })();

  // --- papan brand area PPOB: lightbox, emblem dinding, papan muka konter
  const ppobSign = brandPlateMaterial(paintPpobSign, 900, 320, 0.62);
  const ppobEmblem = brandPlateMaterial(paintPpobEmblem, 640, 360, 0.28);
  const ppobSticker = brandPlateMaterial(paintPpobSticker, 640, 360, 0.1);
  ppobSticker.transparent = true;
  ppobSticker.alphaTest = 0.28;
  ppobSticker.roughness = 0.34;
  ppobSticker.polygonOffset = true;
  ppobSticker.polygonOffsetFactor = -2;

  return {
    sheetBottom,
    sheetTop,
    canopy,
    roofSheet,
    trim,
    holo,
    holoLight,
    glass,
    plinth,
    floor,
    deck,
    counterTop,
    counterBody,
    machine,
    accent,
    cup,
    seat,
    sign,
    lampShade,
    ledStrip,
    bulb,
    ground,
    grass,
    bark,
    leaf,
    leafDark,
    soffit,
    gravel: gravelMat,
    leafCard,
    grassTuft,
    planter,
    steel,
    chrome,
    signFace,
    signFrame,
    signBack,
    signHalo,
    screen,
    board,
    asphalt,
    pavement,
    curb,
    roadLine,
    streetLamp,
    menuBoard,
    solarPanel,
    solarFrame,
    copper,
    sheetPpob,
    sheetPpobWhite,
    sheetPpobAccent,
    ppobSign,
    ppobEmblem,
    ppobSticker,
    zonePlate: (text) => zonePlateMaterial(text),
    sideLabel: (code, sizeText) => sideLabelMaterial(code, sizeText),
  };
}

/* ------------------------------------------------------- ganti palet warna */

/** Cat ulang seng bergelombang satu material tanpa membuat material baru. */
function repaintSheet(mat, hex, rough) {
  const canvas = corrugatedAlbedo(paintedTone(hex));
  const map = repeatTexture(canvas);
  const roughMap = repeatTexture(roughnessFromCanvas(canvas, rough, 0.3), { srgb: false });
  mat.map?.dispose();
  mat.roughnessMap?.dispose();
  mat.map = map;
  mat.roughnessMap = roughMap;
  mat.needsUpdate = true;
}

/**
 * Ganti palet pada material yang sudah ada. Geometri tidak disentuh, jadi
 * model tidak dibangun ulang dan kamera tetap di tempatnya.
 */
export function applyPalette(mats, key) {
  const p = PALETTES[key] ?? PALETTES.krem;
  activePalette = p;

  repaintSheet(mats.sheetBottom, p.wall.bottom, 0.6);
  repaintSheet(mats.sheetTop, p.wall.top, 0.64);
  repaintSheet(mats.sheetPpob, p.ppob.wall, 0.56);
  repaintSheet(mats.sheetPpobWhite, p.wall.bottom, 0.5);
  repaintSheet(mats.sheetPpobAccent, p.trim, 0.44);

  mats.roofSheet.color.set(p.roof);
  mats.trim.color.set(p.trim);
  mats.plinth.color.set(p.plinth);
  mats.floor.color.set(p.floor);
  mats.deck.color.set(p.deck);
  mats.counterTop.color.set(p.counterTop);
  mats.counterBody.color.set(p.counterBody);
  mats.seat.color.set(p.seat);
  mats.accent.color.set(p.accent);

  for (const plate of [mats.ppobSign, mats.ppobEmblem, mats.ppobSticker]) {
    plate.userData.repaint?.();
  }
  return p;
}
