import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './style.css';
import { createEnvironment } from './environment.js';
import { createMaterials, applyPalette } from './materials.js';
import { addSolarPanels } from './solar.js';
import { addLightningRod } from './lightning.js';
import { buildModel } from './geometry.js';
import { createUI } from './ui.js';
import { createLandscape } from './landscape.js';
import { createCampingArea } from './seating.js';
import { createStringLights } from './stringlights.js';
import { createAtmosphere } from './atmosphere.js';
import { createPipeline } from './pipeline.js';
import { createPlacement, createCameraRig } from './interaction.js';
import { createTour } from './tour.js';
import { createHotspots } from './hotspots.js';
import { readState, writeState } from './urlstate.js';
import { createExporter, downloadDataUrl } from './export.js';
import { fillSheet } from './sheet.js';
import { createMapPanel } from './map.js';

/* --------------------------------------------------------------- parameter */

// Ukuran kontainer sudah dipatok bersama klien. Nilai ini tidak diubah dari
// panel lagi, jadi tidak ada slider ukuran.
const params = {
  mainLength: 3.0,
  mainWidth: 1.5,
  sideWidth: 1.5,
  sideLength: 4.0,

  height: 2.0,
  wallThickness: 0.06,
  frameSize: 0.06,
};

/* ------------------------------------------------------------------ scene */

const container = document.getElementById('app');
const scene = new THREE.Scene();
const BASE_FOV = 42;
const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.05, 520);
camera.position.set(8.2, 5.2, -2.6);

const { renderer, composer, bloomPass, gradePass, setSize: resizePipeline } = createPipeline({
  container,
  scene,
  camera,
});

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.rotateSpeed = 0.75;
controls.zoomSpeed = 0.9;
controls.panSpeed = 0.8;
controls.screenSpacePanning = true;
controls.minDistance = 2.2;
controls.maxDistance = 30;
controls.minPolarAngle = 0.02;
controls.maxPolarAngle = Math.PI / 2 - 0.045; // kamera tidak bisa tembus bawah lantai
controls.target.set(1.5, 0.95, 2.75);
controls.update();

/* --------------------------------------------- material, langit & lanskap */

const materials = createMaterials();
const env = createEnvironment(renderer, scene, materials);
const landscape = createLandscape(materials);
scene.add(landscape.group);

// meja + kursi camping di halaman depan dan belakang kios
const camping = createCampingArea();
scene.add(camping);

// tiang lampu tali + kabel lampu kuning yang melintang di atas area duduk
const stringLights = createStringLights(materials);
scene.add(stringLights.group);

// atmosfer: pendar matahari/bulan, debu senja, uplight pohon
const atmosphere = createAtmosphere(scene, {
  center: new THREE.Vector3(2.2, 0, -2.6),
  sunDir: new THREE.Vector3(0.68, 0.4, 0.6).normalize(),
  trees: landscape.trees,
});

// objek yang bisa digeser: semak + setiap pair meja/kursi (pohon dipatok)
for (const pair of camping.children) pair.userData.draggable = true;

/* ------------------------------------------------------------- interaksi */

const placement = createPlacement({
  renderer,
  camera,
  controls,
  bushes: landscape.bushes,
  pairs: camping.children,
  onMoved: () => refreshBushes(),
});
placement.restore();

const cameraRig = createCameraRig({
  renderer,
  camera,
  controls,
  isLocked: () => placement.locked,
});

/* ------------------------------------------------------------------ model */

let model = null;
let roofVisible = true;
let paletteKey = 'krem';

/** Buang label kode sisi (S1..S6) dari model 3D; daftar di panel tetap ada. */
function removeSideLabels(root) {
  const labels = [];
  root.traverse((obj) => {
    if (obj.name && obj.name.startsWith('side-')) labels.push(obj);
  });
  for (const label of labels) label.removeFromParent();
}

function disposeTree(root) {
  root.traverse((obj) => {
    if (obj.isMesh) obj.geometry.dispose();
  });
}

function rebuild() {
  if (model) {
    scene.remove(model);
    disposeTree(model);
  }
  model = buildModel(params, materials);
  removeSideLabels(model);
  // panel surya masuk ke grup atap, jadi ikut tersembunyi saat atap disembunyikan
  addSolarPanels(model, materials);
  addLightningRod(model, materials);
  model.userData.roof.visible = roofVisible;
  scene.add(model);
  env.applyModel(model);
  refreshBushes();
  ui.setReadout(model.userData.metrics);
  ui.setSides(model.userData.sides);
  // bayangan ikut diperbarui segera setelah bentuk berubah
  renderer.shadowMap.needsUpdate = true;
}

/** Semak menghindari meja/kursi yang sedang dipakai (termasuk setelah diseret). */
function refreshBushes() {
  if (!model) return;
  // radius = jangkauan meja + 4 kursi (kursi di x ±0,62 m + sandaran tangan)
  const obstacles = camping.children.map((pair) => ({
    x: pair.position.x,
    z: pair.position.z,
    r: 1.0,
  }));
  landscape.update(model, obstacles);
}

/* ----------------------------------------------------------------- camera */

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Layar tegak butuh lensa lebih lebar: sudut pandang mendatar sangat sempit,
// jadi tanpa ini kios hanya terlihat sebagian.
const PORTRAIT_FOV = 58;
const isPortrait = () => camera.aspect < 1.05;
const viewFov = () => (isPortrait() ? PORTRAIT_FOV : BASE_FOV);

let tween = null;
let currentView = 'perspective';

function computeView(name) {
  // hamparan gravel tidak dihitung, supaya kamera fokus ke kiosnya
  const box = new THREE.Box3();
  model.traverse((obj) => {
    if (obj.isMesh && obj.name !== 'yard-pad') box.expandByObject(obj);
  });
  const center = box.getCenter(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const vFov = THREE.MathUtils.degToRad(viewFov());
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  const fit = Math.max(sphere.radius / Math.sin(vFov / 2), sphere.radius / Math.sin(hFov / 2));
  // Layar tegak: jarak "muat penuh" akan mundur sampai ke balik pepohonan, jadi
  // jarak dibatasi. Kios tampil lebih dekat dan lebih tinggi, bukan kecil di tengah.
  const portrait = isPortrait();
  const dist = portrait ? Math.min(Math.max(fit * 0.72, 9), 15) : fit * (camera.aspect < 1.3 ? 1.04 : 0.85);
  const target = new THREE.Vector3(center.x, center.y * 0.86, center.z);

  if (name === 'top') {
    return {
      pos: new THREE.Vector3(center.x, center.y + dist, center.z + dist * 0.05),
      target,
      up: new THREE.Vector3(0, 1, 0),
    };
  }
  // arah kamera per sudut pandang: depan = S6 (bukaan bar + kanopi),
  // samping = S1 (sisi jalan), belakang = S5 (dapur). Perspektif bebas = bawaan.
  const presets = {
    front: new THREE.Vector3(-1.0, 0.3, 0.02),
    side: new THREE.Vector3(0.02, 0.3, 1.0),
    back: new THREE.Vector3(0.02, 0.3, -1.0),
  };
  // pada layar tegak, sudut perspektif diambil dari sisi PPOB yang lebih terbuka
  const dir = (
    presets[name] ??
    (portrait ? new THREE.Vector3(0.45, 0.35, 0.8) : new THREE.Vector3(-1.0, 0.09, 0.82))
  ).normalize();
  const pos = center.clone().add(dir.multiplyScalar(dist));
  // geser sedikit ke kanan layar supaya model tidak tertutup panel kiri
  const zAxis = pos.clone().sub(target).normalize();
  const screenRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), zAxis);
  if (screenRight.lengthSq() > 1e-6) {
    screenRight.normalize();
    const shift = camera.aspect > 1.2 ? 0.34 : 0;
    pos.addScaledVector(screenRight, -shift);
    target.addScaledVector(screenRight, -shift);
  }
  // layar tegak: pandangan diturunkan supaya kios berada di bagian atas layar,
  // tidak tertutup panel bawah
  if (portrait) {
    target.y -= dist * 0.2;
    pos.y = Math.max(pos.y, 2.2);
  }
  return { pos, target, up: new THREE.Vector3(0, 1, 0) };
}

function applyView(name, animate = true) {
  const view = computeView(name);
  const fov = viewFov();
  currentView = name;
  if (!animate) {
    camera.position.copy(view.pos);
    camera.up.copy(view.up);
    controls.target.copy(view.target);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.lookAt(controls.target);
    controls.update();
    return;
  }
  tween = {
    fromPos: camera.position.clone(),
    toPos: view.pos,
    fromTarget: controls.target.clone(),
    toTarget: view.target,
    fromUp: camera.up.clone(),
    toUp: view.up,
    fromFov: camera.fov,
    toFov: fov,
    start: performance.now(),
    duration: 900,
  };
  controls.enabled = false;
}

/** Terbang bebas ke satu sudut (dipakai titik info 3D). */
function flyTo({ pos, target, fov = BASE_FOV, duration = 1500 }) {
  tween = {
    fromPos: camera.position.clone(),
    toPos: new THREE.Vector3(...pos),
    fromTarget: controls.target.clone(),
    toTarget: new THREE.Vector3(...target),
    fromUp: camera.up.clone(),
    toUp: new THREE.Vector3(0, 1, 0),
    fromFov: camera.fov,
    toFov: fov,
    start: performance.now(),
    duration,
  };
  controls.enabled = false;
}

/* --------------------------------------------------------------------- UI */

const ui = createUI({
  onView: (name) => {
    applyView(name, true);
    persist(1300);
  },
  onTime: (time) => {
    setTimeOfDay(time);
    persist(200);
  },
  onRoofToggle: (visible) => {
    roofVisible = visible;
    if (model) model.userData.roof.visible = visible;
  },
  onLock: (locked) => placement.setLocked(locked),
  // simpan tata letak sekarang juga (autosave tetap berjalan sebagai jaring
  // pengaman), lalu konfirmasi ditampilkan oleh tombolnya
  onSave: () => placement.save(),
  // ganti palet warna: material diganti di tempat, geometri tetap sama
  onPalette: (key) => {
    paletteKey = key;
    applyPalette(materials, key);
    persist(150);
  },
});

/** Ganti waktu tampilan (dipakai tombol waktu dan tur sinematik). */
const timeButtons = Array.from(document.querySelectorAll('.time-btn'));
function setTimeOfDay(time) {
  env.setMode(time);
  document.body.classList.toggle('is-night', time === 'malam');
  document.body.classList.toggle('is-dusk', time === 'senja');
  for (const btn of timeButtons) btn.classList.toggle('is-active', btn.dataset.time === time);
}

/* ------------------------------------------------------- tur & titik info */

let hotspots = null;

// label kode sisi (S1..S6) melayang di luar dinding: disembunyikan saat tur
// supaya layar bersih, lalu dimunculkan lagi setelah tur selesai
function setSideLabels(visible) {
  if (!model) return;
  model.traverse((obj) => {
    if (obj.name && obj.name.startsWith('side-')) obj.visible = visible;
  });
}

const mapPanel = createMapPanel({
  // peta & kartu titik info sama-sama di pojok kanan bawah; tutup salah satu
  onOpen: () => hotspots?.close(),
});

const tour = createTour({
  camera,
  controls,
  setTime: setTimeOfDay,
  onStage: (on) => {
    hotspots.setEnabled(!on);
    setSideLabels(!on);
    if (!on) {
      endPresentation();
      persist(400);
    }
  },
});

hotspots = createHotspots({
  camera,
  renderer,
  onSelect: (point) => {
    tween = null;
    flyTo(point.fly);
    if (mapPanel.isOpen()) mapPanel.close();
  },
});

document.getElementById('tour-toggle').addEventListener('click', () => {
  tween = null;
  hotspots.close();
  tour.start();
});

// penanda titik info bisa disembunyikan supaya tampilan bersih
const hotspotBtn = document.getElementById('hotspot-toggle');
let hotspotsOn = true;
hotspotBtn.addEventListener('click', () => {
  hotspotsOn = !hotspotsOn;
  hotspots.setEnabled(hotspotsOn);
  hotspotBtn.classList.toggle('is-off', !hotspotsOn);
  persist(150);
});

/* --------------------------------------------- tautan & mode presentasi */

/** Keadaan tampilan yang disimpan ke alamat halaman. */
function currentState() {
  return {
    time: env.mode,
    cam: [
      camera.position.x,
      camera.position.y,
      camera.position.z,
      controls.target.x,
      controls.target.y,
      controls.target.z,
      camera.fov,
    ]
      .map((v) => v.toFixed(2))
      .join(','),
    panelHidden: document.getElementById('panel').classList.contains('is-hidden'),
    hotspots: hotspotsOn,
    palette: paletteKey,
  };
}

let persistTimer = null;
function persist(delay = 500) {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    if (tour.isActive) return;
    writeState(currentState());
  }, delay);
}

function endPresentation() {
  document.body.classList.remove('is-presenting');
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

// presentasi: layar penuh, panel menyingkir, tur langsung jalan
document.getElementById('present-toggle').addEventListener('click', () => {
  document.body.classList.add('is-presenting');
  const root = document.documentElement;
  if (!document.fullscreenElement && root.requestFullscreen) {
    root.requestFullscreen().catch(() => {});
  }
  window.setTimeout(() => tour.start(), 380);
});

document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) document.body.classList.remove('is-presenting');
});

// peta lokasi: tutup panelnya saat presentasi/tur dimulai supaya layar bersih
document.getElementById('tour-toggle').addEventListener('click', () => mapPanel.close());
document.getElementById('present-toggle').addEventListener('click', () => mapPanel.close());

// bagikan: alamat sudah memuat keadaan sekarang, jadi cukup salin
const shareBtn = document.getElementById('share-toggle');
let shareTimer = null;
shareBtn.addEventListener('click', () => {
  clearTimeout(persistTimer);
  writeState(currentState());
  const url = window.location.href;

  // umpan balik tampil langsung; izin clipboard tidak menahan tombol
  shareBtn.textContent = 'Tautan disalin ✓';
  shareBtn.classList.add('is-saved');
  clearTimeout(shareTimer);
  shareTimer = window.setTimeout(() => {
    shareBtn.textContent = 'Bagikan tautan';
    shareBtn.classList.remove('is-saved');
  }, 1800);

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url).catch(() => window.prompt('Salin tautan ini:', url));
  } else {
    window.prompt('Salin tautan ini:', url);
  }
});

/* ------------------------------------ unduh gambar & lembar spesifikasi */

const exporter = createExporter({ renderer, composer, camera });

function flashButton(btn, label, restore) {
  btn.textContent = label;
  btn.classList.add('is-saved');
  window.setTimeout(() => {
    btn.textContent = restore;
    btn.classList.remove('is-saved');
  }, 1800);
}

// gambar 2560 px: cukup tajam untuk brosur dan media sosial
document.getElementById('shot-toggle').addEventListener('click', (event) => {
  const btn = event.currentTarget;
  const { data } = exporter.capture({ width: 2560, type: 'image/png' });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  downloadDataUrl(data, `coffehub-${env.mode}-${stamp}.png`);
  flashButton(btn, 'Gambar tersimpan ✓', 'Unduh gambar');
});

// lembar spesifikasi: gambar + angka model, lalu dialog cetak (simpan PDF)
document.getElementById('sheet-toggle').addEventListener('click', () => {
  const { data } = exporter.capture({ width: 1600, type: 'image/jpeg', quality: 0.9 });
  fillSheet({
    image: data,
    metrics: model.userData.metrics,
    sides: model.userData.sides,
    spec: document.getElementById('m-spec').textContent,
    time: env.mode,
    url: window.location.href,
  });
  const shot = document.getElementById('sheet-shot');
  if (shot.complete) window.print();
  else shot.addEventListener('load', () => window.print(), { once: true });
});

controls.addEventListener('end', () => persist());
document.getElementById('panel-toggle').addEventListener('click', () => persist(150));

rebuild();
applyView('perspective', false);
ui.setReadout(model.userData.metrics);

/* ------------------------------------------- keadaan awal dari tautan */

const initial = readState();
if (initial.palette) {
  paletteKey = initial.palette;
  applyPalette(materials, paletteKey);
  ui.setPalette(paletteKey);
}
if (initial.time) setTimeOfDay(initial.time);
if (initial.cam) {
  camera.position.fromArray(initial.cam.pos);
  controls.target.fromArray(initial.cam.target);
  camera.fov = initial.cam.fov;
  camera.updateProjectionMatrix();
  controls.update();
} else if (initial.view) {
  ui.setViewActive(initial.view);
  applyView(initial.view, false);
}
if (initial.panelHidden) ui.setPanelHidden(true);
if (initial.hotspots === false) {
  hotspotsOn = false;
  hotspots.setEnabled(false);
  hotspotBtn.classList.add('is-off');
}
if (initial.autoplay) window.setTimeout(() => tour.start(), 700);

/* ----------------------------------------------------------------- render */

// Saat ponsel diputar (tegak ↔ mendatar), bingkai kamera disusun ulang. Ukuran
// layar yang berubah sedikit (bilah alamat) tidak mengubah pandangan pengguna.
let wasPortrait = isPortrait();

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  resizePipeline(window.innerWidth, window.innerHeight);

  const nowPortrait = isPortrait();
  if (nowPortrait === wasPortrait) return;
  wasPortrait = nowPortrait;
  camera.fov = viewFov();
  camera.updateProjectionMatrix();
  if (!tour.isActive && !tween) applyView(currentView, false);
}
window.addEventListener('resize', onResize);

// Bayangan pohon (dedaunan bergoyang) cukup diperbarui 30 kali/detik: separuh
// biaya shadow map hilang tanpa perbedaan yang terlihat.
renderer.shadowMap.autoUpdate = false;
let shadowTick = 0;

// Tembakan malam di tur memakai lampu sangat dekat dengan kamera. Bloom dan
// eksposurnya diturunkan bertahap (bukan dipotong keras) supaya counter dan
// bohlam tetap punya detail, tidak menjadi blok putih.
let exposureMul = 1;
let bloomMul = 1;
let thresholdAdd = 0;

function applyGrade(dt) {
  const grade = tour.grade;
  const k = 1 - Math.exp(-dt * 5);
  exposureMul += ((grade?.exposure ?? 1) - exposureMul) * k;
  bloomMul += ((grade?.bloom ?? 1) - bloomMul) * k;
  thresholdAdd += ((grade?.threshold ?? 0) - thresholdAdd) * k;

  renderer.toneMappingExposure = env.exposure * exposureMul;
  bloomPass.strength = (0.28 + 0.26 * env.night) * bloomMul;
  bloomPass.threshold = 0.94 - 0.16 * env.night + thresholdAdd;
}

let lastFrame = performance.now();

function animate(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (tour.isActive) {
    tour.update(dt);
  } else if (tween) {
    const t = Math.min(1, (now - tween.start) / tween.duration);
    const e = easeInOutCubic(t);
    camera.position.lerpVectors(tween.fromPos, tween.toPos, e);
    controls.target.lerpVectors(tween.fromTarget, tween.toTarget, e);
    camera.up.lerpVectors(tween.fromUp, tween.toUp, e).normalize();
    camera.lookAt(controls.target);
    const fov = tween.fromFov + (tween.toFov - tween.fromFov) * e;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (t >= 1) {
      tween = null;
      controls.enabled = true;
      controls.update();
    }
  } else {
    cameraRig.move(dt);
    controls.update();
  }

  // angin & LOD pohon; pergantian waktu berjalan halus, lalu atmosfer,
  // bloom, dan grading mengikutinya
  landscape.updateWind(now * 0.001);
  landscape.updateLod(camera.position);
  env.update(dt);
  atmosphere.update(dt, env.night, env.sunDir);
  stringLights.setNight(env.night);
  landscape.setNight(env.night);
  // layar menu bar: baris promosi berjalan + pergantian menu
  model.userData.updateScreens(now * 0.001);
  hotspots.update();
  applyGrade(dt);
  gradePass.uniforms.uTime.value = now * 0.001;
  gradePass.uniforms.uNight.value = env.night;

  // efek hologram papan nama: garis pindai bergerak pelan + pendar berdenyut
  if (materials.signFace) {
    const t = now * 0.001;
    const shimmer = 0.94 + 0.05 * Math.sin(t * 5.1) + 0.03 * Math.sin(t * 13.3);
    materials.signFace.emissiveIntensity =
      (materials.signFace.userData.baseEmissive || 0.1) * shimmer;
    if (materials.signFace.emissiveMap) {
      materials.signFace.emissiveMap.offset.y = (t * 0.05) % 1;
    }
    if (materials.signHalo) {
      materials.signHalo.opacity =
        (materials.signHalo.userData.baseOpacity || 0) * shimmer;
    }
  }

  if ((shadowTick++ & 1) === 0) renderer.shadowMap.needsUpdate = true;
  composer.render();
}

renderer.setAnimationLoop(animate);

// ekspos untuk debugging di console
window.__kopi = {
  scene,
  env,
  camera,
  controls,
  renderer,
  composer,
  gradePass,
  atmosphere,
  params,
  placement,
  materials,
  applyPalette: (key) => {
    paletteKey = key;
    applyPalette(materials, key);
    ui.setPalette(key);
  },
  palette: () => paletteKey,
  get model() {
    return model;
  },
  applyView,
  flyTo,
  tour,
  hotspots,
  mapPanel,
  exporter,
  rebuild,
  currentView: () => currentView,
};
