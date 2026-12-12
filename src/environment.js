import * as THREE from 'three';

/**
 * Lingkungan & pencahayaan fotorealistik.
 * Langit prosedural (equirectangular) dipakai sebagai background sekaligus
 * sumber IBL (PMREM). Empat waktu tersedia: pagi, siang, senja, dan malam;
 * perpindahan antar waktu dianimasikan halus (bukan potongan keras).
 */

const SUN_TARGET = new THREE.Vector3(1.5, 0, -2.6);

/* Warna pendar hologram papan nama saat malam. */
const HOLO_LIGHT = new THREE.Color(0x3fc4ff);
const HOLO_BASE = new THREE.Color(0x0d1a20);

/** Arah matahari/bulan per waktu (dari kios ke langit). */
const CELESTIAL_DIRS = {
  pagi: [0.82, 0.26, 0.42],
  siang: [0.32, 0.9, 0.28],
  senja: [0.92, 0.14, 0.3],
  malam: [0.68, 0.4, 0.6],
};

/* --------------------------------------------------------------- langit */

function equirectUv(dir) {
  const u = Math.atan2(dir.z, dir.x) / (Math.PI * 2) + 0.5;
  const v = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1)) / Math.PI + 0.5;
  return { u, v };
}

/** Palet langit tiap waktu: gradasi, awan, pendar, haze, dan bintang. */
const SKY_PRESETS = {
  pagi: {
    sky: [
      [0, '#16324f'],
      [0.32, '#30597c'],
      [0.6, '#7c99a6'],
      [0.82, '#c6c4b0'],
      [1, '#f2ddc4'],
    ],
    ground: [
      [0, '#8e947c'],
      [0.5, '#63704e'],
      [1, '#38422f'],
    ],
    clouds: { count: 38, rgb: [255, 240, 222], alpha: 0.11 },
    haze: ['rgba(255,236,212,0)', 'rgba(255,232,206,0.32)', 'rgba(255,228,200,0)'],
    sun: { color: '#fff2d8', radius: 12, halo: [255, 232, 192] },
    stars: 0,
  },
  siang: {
    sky: [
      [0, '#0f4478'],
      [0.3, '#2f6fa5'],
      [0.58, '#79a8c8'],
      [0.82, '#b6d4e2'],
      [1, '#d8e9ec'],
    ],
    ground: [
      [0, '#93a081'],
      [0.5, '#67794f'],
      [1, '#3b472f'],
    ],
    clouds: { count: 28, rgb: [255, 255, 255], alpha: 0.15 },
    haze: ['rgba(226,240,248,0)', 'rgba(226,240,248,0.26)', 'rgba(226,240,248,0)'],
    sun: { color: '#fffdf4', radius: 10, halo: [255, 250, 236] },
    stars: 0,
  },
  senja: {
    sky: [
      [0, '#221a3a'],
      [0.3, '#4b3358'],
      [0.56, '#8a5561'],
      [0.8, '#d68455'],
      [1, '#f7c184'],
    ],
    ground: [
      [0, '#6f5b48'],
      [0.5, '#4d4334'],
      [1, '#2a2520'],
    ],
    clouds: { count: 42, rgb: [255, 205, 168], alpha: 0.2 },
    haze: ['rgba(255,198,150,0)', 'rgba(255,188,140,0.4)', 'rgba(255,182,134,0)'],
    sun: { color: '#ffe6c0', radius: 14, halo: [255, 196, 138] },
    stars: 0,
  },
  malam: {
    sky: [
      [0, '#070d17'],
      [0.45, '#0d1726'],
      [0.8, '#1b2a3a'],
      [1, '#26333f'],
    ],
    ground: [
      [0, '#1a1f22'],
      [1, '#0b0d0e'],
    ],
    haze: ['rgba(255,190,120,0)', 'rgba(255,186,116,0.12)', 'rgba(255,186,116,0.2)'],
    sun: { color: 'rgba(238,244,255,0.92)', radius: 12, halo: [180, 200, 240] },
    stars: 1100,
    cityGlow: true,
  },
};

function skyCanvas(name) {
  const W = 2048;
  const H = 1024;
  const cfg = SKY_PRESETS[name];
  const dir = new THREE.Vector3(...CELESTIAL_DIRS[name]).normalize();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const horizon = H * 0.53;

  const gradient = (stops, y0, y1) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    for (const [stop, color] of stops) g.addColorStop(stop, color);
    return g;
  };

  // langit
  ctx.fillStyle = gradient(cfg.sky, 0, horizon);
  ctx.fillRect(0, 0, W, horizon);

  // tanah / dedaunan redup
  ctx.fillStyle = gradient(cfg.ground, horizon, H);
  ctx.fillRect(0, horizon, W, H - horizon);

  if (cfg.stars) {
    for (let i = 0; i < cfg.stars; i++) {
      const sx = Math.random() * W;
      const sy = Math.random() * H * 0.5;
      const a = 0.1 + Math.random() * 0.45;
      const r = Math.random() * 0.75 + 0.18;
      ctx.fillStyle = `rgba(${210 + Math.random() * 45},${220 + Math.random() * 35},255,${a})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (cfg.clouds) {
    const { count, rgb, alpha } = cfg.clouds;
    for (let i = 0; i < count; i++) {
      const cx = Math.random() * W;
      const cy = H * (0.05 + Math.random() * 0.34);
      const rx = 120 + Math.random() * 340;
      const ry = rx * (0.1 + Math.random() * 0.15);
      const a = alpha * (0.5 + Math.random());
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      cg.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`);
      cg.addColorStop(0.55, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * 0.4})`);
      cg.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // matahari / bulan + halo
  const { u, v } = equirectUv(dir);
  const sx = u * W;
  const sy = (1 - v) * H;
  const haloRgb = cfg.sun.halo;
  const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, H * 0.55);
  halo.addColorStop(0, `rgba(${haloRgb[0]},${haloRgb[1]},${haloRgb[2]},0.95)`);
  halo.addColorStop(0.05, `rgba(${haloRgb[0]},${haloRgb[1]},${haloRgb[2]},0.62)`);
  halo.addColorStop(0.2, `rgba(${haloRgb[0]},${haloRgb[1]},${haloRgb[2]},0.28)`);
  halo.addColorStop(0.5, `rgba(${haloRgb[0]},${haloRgb[1]},${haloRgb[2]},0.1)`);
  halo.addColorStop(1, `rgba(${haloRgb[0]},${haloRgb[1]},${haloRgb[2]},0)`);
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, horizon);
  ctx.beginPath();
  ctx.arc(sx, sy, cfg.sun.radius, 0, Math.PI * 2);
  ctx.fillStyle = cfg.sun.color;
  ctx.fill();

  // kabut tipis di garis horizon
  const haze = ctx.createLinearGradient(0, H * 0.41, 0, H * 0.58);
  haze.addColorStop(0, cfg.haze[0]);
  haze.addColorStop(0.55, cfg.haze[1]);
  haze.addColorStop(1, cfg.haze[2]);
  ctx.fillStyle = haze;
  ctx.fillRect(0, H * 0.41, W, H * 0.17);

  return canvas;
}

function equirectTexture(name) {
  const tex = new THREE.CanvasTexture(skyCanvas(name));
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ---------------------------------------------------------------- preset */

const COLOR_KEYS = [
  'sunColor',
  'hemiSky',
  'hemiGround',
  'bounceColor',
  'rimColor',
  'fog',
  'signColor',
  'signBase',
];

const NUM_KEYS = [
  'exposure',
  'sun',
  'hemi',
  'bounce',
  'rim',
  'env',
  'background',
  'fogNear',
  'fogFar',
  'bulb',
  'sign',
  'lamp',
  'soffit',
  'chalk',
  'modelLights',
  'night',
];

const RAW_PRESETS = {
  pagi: {
    exposure: 1.04,
    sun: 3.6,
    sunColor: 0xffe3c2,
    hemi: 0.52,
    hemiSky: 0xa6c6e2,
    hemiGround: 0x7a6d55,
    bounce: 0.34,
    bounceColor: 0xffdcb5,
    rim: 0.72,
    rimColor: 0xb8d2f2,
    env: 1.0,
    background: 1.0,
    fog: 0xded7c8,
    fogNear: 42,
    fogFar: 175,
    bulb: 1.0,
    sign: 0.04,
    signColor: 0xffffff,
    signBase: 0xffffff,
    lamp: 0.12,
    soffit: 0.14,
    chalk: 0.04,
    modelLights: 0.8,
    night: 0,
  },
  siang: {
    exposure: 0.93,
    sun: 6.0,
    sunColor: 0xfff8ec,
    hemi: 0.5,
    hemiSky: 0xc0dcf4,
    hemiGround: 0x7f7057,
    bounce: 0.5,
    bounceColor: 0xffe9cb,
    rim: 0.85,
    rimColor: 0xb6d4f5,
    env: 1.12,
    background: 1.0,
    fog: 0xc9dde6,
    fogNear: 70,
    fogFar: 260,
    bulb: 0.8,
    sign: 0.03,
    signColor: 0xffffff,
    signBase: 0xffffff,
    lamp: 0.1,
    soffit: 0.12,
    chalk: 0.03,
    modelLights: 0.9,
    night: 0,
  },
  senja: {
    exposure: 1.1,
    sun: 3.4,
    sunColor: 0xffb479,
    hemi: 0.38,
    hemiSky: 0x90a6c8,
    hemiGround: 0x66513f,
    bounce: 0.3,
    bounceColor: 0xffb37b,
    rim: 0.9,
    rimColor: 0xa8b8e8,
    env: 0.95,
    background: 0.95,
    fog: 0xc9b3a1,
    fogNear: 40,
    fogFar: 165,
    bulb: 1.9,
    sign: 0.55,
    signColor: 0xffe0bb,
    signBase: 0xffffff,
    lamp: 0.4,
    soffit: 0.32,
    chalk: 0.14,
    modelLights: 1.2,
    night: 0.25,
  },
  malam: {
    exposure: 1.5,
    sun: 0.26,
    sunColor: 0x94b0e0,
    hemi: 0.2,
    hemiSky: 0x2f4066,
    hemiGround: 0x141014,
    bounce: 0.05,
    bounceColor: 0x6f86c4,
    rim: 0.5,
    rimColor: 0x5f80d6,
    env: 0.32,
    background: 0.75,
    fog: 0x0a1017,
    fogNear: 14,
    fogFar: 72,
    bulb: 5.6,
    sign: 2.8,
    signColor: 0xff2f22,
    signBase: 0x240807,
    lamp: 4.2,
    soffit: 0.45,
    chalk: 0.3,
    modelLights: 1.7,
    night: 1,
  },
};

function makeState(cfg, name) {
  const state = {};
  for (const key of NUM_KEYS) state[key] = cfg[key];
  for (const key of COLOR_KEYS) state[key] = new THREE.Color(cfg[key]);
  state.sunDir = new THREE.Vector3(...CELESTIAL_DIRS[name]).normalize();
  return state;
}

const PRESETS = {};
for (const [name, cfg] of Object.entries(RAW_PRESETS)) PRESETS[name] = makeState(cfg, name);

function cloneState(src) {
  const out = {};
  for (const key of NUM_KEYS) out[key] = src[key];
  for (const key of COLOR_KEYS) out[key] = src[key].clone();
  out.sunDir = src.sunDir.clone();
  return out;
}

function mixState(a, b, t) {
  const out = {};
  for (const key of NUM_KEYS) out[key] = a[key] + (b[key] - a[key]) * t;
  for (const key of COLOR_KEYS) out[key] = a[key].clone().lerp(b[key], t);
  out.sunDir = a.sunDir.clone().lerp(b.sunDir, t).normalize();
  return out;
}

/* ---------------------------------------------------------------- modul */

export function createEnvironment(renderer, scene, materials) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const names = Object.keys(PRESETS);
  const sky = {};
  const envMap = {};
  for (const name of names) {
    sky[name] = equirectTexture(name);
    envMap[name] = pmrem.fromEquirectangular(sky[name]).texture;
  }
  pmrem.dispose();

  scene.background = sky.siang;
  scene.backgroundIntensity = 1;
  scene.environment = envMap.siang;
  scene.environmentIntensity = 1.1;
  scene.fog = new THREE.Fog(0xc9dde6, 70, 260);

  /* --- matahari --- */
  const sun = new THREE.DirectionalLight(0xfff8ec, 6.0);
  sun.position.copy(PRESETS.siang.sunDir).multiplyScalar(40).add(SUN_TARGET);
  sun.target.position.copy(SUN_TARGET);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 120;
  sun.shadow.camera.left = -16;
  sun.shadow.camera.right = 16;
  sun.shadow.camera.top = 16;
  sun.shadow.camera.bottom = -16;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.028;
  sun.shadow.radius = 2.2;
  scene.add(sun, sun.target);

  /* --- cahaya langit & pantulan tanah --- */
  const hemi = new THREE.HemisphereLight(0xc0dcf4, 0x7f7057, 0.5);
  scene.add(hemi);

  const bounce = new THREE.DirectionalLight(0xffe9cb, 0.5);
  bounce.position.set(-9, 3.2, -8);
  scene.add(bounce);

  /* --- rim / backlight: memisahkan siluet kios dari latar (gaya foto produk) */
  const rim = new THREE.DirectionalLight(0xb6d4f5, 0.85);
  rim.position.set(-11, 6.5, -13);
  rim.target.position.set(1.5, 1, -2.6);
  scene.add(rim, rim.target);

  /* --- lampu luar kios yang menyala mengikuti waktu (terutama malam) --- */
  const nightLights = [];
  const addNightLight = (x, y, z, intensity, distance, color = 0xffbe78) => {
    const light = new THREE.PointLight(color, 0, distance, 2);
    light.position.set(x, y, z);
    scene.add(light);
    nightLights.push({ light, base: intensity });
  };
  // wash fasad: dinaikkan di atas bukaan bar dan digeser keluar, supaya
  // cahayanya tidak menyorot masuk ke ruang bar (dulu terasa silau di dalam)
  addNightLight(-2.6, 2.7, -1.5, 8, 8);
  addNightLight(-2.6, 2.7, -4.0, 8, 8);
  addNightLight(-1.3, 0.95, -2.7, 3.4, 6, 0xffc98f);
  addNightLight(1.6, 1.2, -3.4, 3.4, 5.5, 0xffd0a0);
  // wash lampu ke fasad & papan nama
  addNightLight(-1.9, 2.45, -1.3, 6, 8, 0xffb066);
  addNightLight(-1.9, 2.45, -4.2, 6, 8, 0xffb066);
  // kolam cahaya lampu jalan di aspal, dua tiang terdekat kios
  addNightLight(-4, 4.4, 8.5, 16, 17, 0xffca8a);
  addNightLight(11, 4.4, 8.5, 16, 17, 0xffca8a);

  let mode = 'siang';
  let modelLights = [];
  let activeSky = 'siang';
  let state = cloneState(PRESETS.siang);
  let anim = null;

  /** Terapkan seluruh kondisi pencahayaan dari satu state waktu. */
  function applyState(s) {
    if (!materials) return;

    renderer.toneMappingExposure = s.exposure;

    scene.backgroundIntensity = s.background;
    scene.environmentIntensity = s.env;
    scene.fog.color.copy(s.fog);
    scene.fog.near = s.fogNear;
    scene.fog.far = s.fogFar;

    sun.intensity = s.sun;
    sun.color.copy(s.sunColor);
    sun.position.copy(s.sunDir).multiplyScalar(40).add(SUN_TARGET);

    hemi.intensity = s.hemi;
    hemi.color.copy(s.hemiSky);
    hemi.groundColor.copy(s.hemiGround);
    bounce.intensity = s.bounce;
    bounce.color.copy(s.bounceColor);
    rim.intensity = s.rim;
    rim.color.copy(s.rimColor);

    for (const item of nightLights) item.light.intensity = item.base * s.night;
    for (const item of modelLights) item.light.intensity = item.base * s.modelLights;

    // pendar material: lampu bohlam, wordmark, lampu jalan, soffit, papan menu
    if (materials.bulb) materials.bulb.emissiveIntensity = s.bulb;
    // pita LED dinding menyala lebih pelan dari bohlam, supaya tidak silau
    if (materials.ledStrip) materials.ledStrip.emissiveIntensity = 0.08 + s.bulb * 0.1;
    if (materials.streetLamp) materials.streetLamp.emissiveIntensity = s.lamp;
    if (materials.soffit) materials.soffit.emissiveIntensity = s.soffit;
    if (materials.chalk) materials.chalk.emissiveIntensity = s.chalk;
    if (materials.sign) {
      materials.sign.emissiveIntensity = s.sign;
      materials.sign.emissive.copy(s.signColor);
      materials.sign.color.copy(s.signBase);
    }
    // papan nama 3D: muka huruf menyala mengikuti waktu, bingkai tetap gelap.
    // Saat malam pendarnya bergeser ke sian dingin seperti hologram; nilai
    // dasarnya disimpan supaya bisa dikedipkan halus di main.js.
    if (materials.signFace) {
      const face = materials.signFace;
      face.emissive.copy(s.signColor).lerp(HOLO_LIGHT, s.night);
      face.color.copy(s.signBase).lerp(HOLO_BASE, s.night);
      face.userData.baseEmissive = 0.1 + s.sign * 0.26;
      face.emissiveIntensity = face.userData.baseEmissive;
    }
    if (materials.signHalo) {
      materials.signHalo.color.copy(HOLO_LIGHT);
      materials.signHalo.userData.baseOpacity = 0.02 + s.night * 0.17;
      materials.signHalo.opacity = materials.signHalo.userData.baseOpacity;
    }
  }

  /** Tukar tekstur langit & IBL (dipanggil di tengah transisi). */
  function swapSky(name) {
    if (name === activeSky || !sky[name]) return;
    activeSky = name;
    scene.background = sky[name];
    scene.environment = envMap[name];
  }

  /**
   * Ganti waktu: 'pagi' | 'siang' | 'senja' | 'malam'.
   * `snap: true` dipakai saat pertama kali memuat halaman.
   */
  function setMode(next, { snap = false } = {}) {
    if (!PRESETS[next]) return mode;
    mode = next;

    if (snap) {
      state = cloneState(PRESETS[next]);
      anim = null;
      swapSky(next);
      applyState(state);
      return mode;
    }

    anim = { from: state, to: PRESETS[next], t: 0, dur: 1.5 };
    return mode;
  }

  /** Majukan transisi waktu. Dipanggil tiap frame dari main.js. */
  function update(dt) {
    if (!anim) return;
    anim.t = Math.min(1, anim.t + dt / anim.dur);
    const t = anim.t;
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    state = mixState(anim.from, anim.to, ease);
    if (t >= 0.5) swapSky(mode);
    if (t >= 1) {
      state = cloneState(anim.to);
      anim = null;
    }
    applyState(state);
  }

  /** Lampu bawaan model (pendant, lampu kanopi, PPOB) ikut campuran waktu. */
  function applyModel(model) {
    modelLights = [];
    if (!model) return;
    model.traverse((obj) => {
      if (obj.isPointLight) modelLights.push({ light: obj, base: obj.intensity });
    });
    applyState(state);
  }

  state = cloneState(PRESETS.siang);
  applyState(state);

  return {
    sun,
    setMode,
    applyModel,
    update,
    get night() {
      return state.night;
    },
    get exposure() {
      return state.exposure;
    },
    get mode() {
      return mode;
    },
    get sunDir() {
      return state.sunDir;
    },
  };
}
