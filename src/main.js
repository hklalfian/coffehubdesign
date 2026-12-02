import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import './style.css';
import { createEnvironment } from './environment.js';
import { createMaterials } from './materials.js';
import { buildModel } from './geometry.js';
import { createUI } from './ui.js';
import { createLandscape } from './landscape.js';
import { createCampingArea } from './seating.js';
import { createAtmosphere } from './atmosphere.js';

/* --------------------------------------------------------------- parameter */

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

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.98;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.05, 520);
camera.position.set(8.2, 5.2, -2.6);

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

/* ------------------------------------------------------------ postprocess */

// bloom tipis: hanya sumber terang (lampu, wordmark malam) yang mekar
const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
    type: THREE.HalfFloatType,
    samples: 4,
  }),
);
composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.28,
  0.6,
  0.94,
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Grading sinematik: halation hangat, split-tone yang bergeser dari cahaya
// siang ke lampu malam, chromatic aberration tipis di tepi, kontras filmis,
// vignette, dan grain halus. Nilai uNight diisi dari campuran waktu.
const gradePass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uNight: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uNight;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 dir = vUv - 0.5;
      float d = length(dir);

      // aberasi kromatik hanya di tepi frame, makin terasa saat malam
      float ca = (0.0007 + 0.0013 * uNight) * smoothstep(0.18, 0.95, d);
      vec3 c;
      c.r = texture2D(tDiffuse, vUv + dir * ca).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv - dir * ca).b;

      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));

      // split-tone: siang = bayangan sejuk + sorot madu,
      // malam = bayangan biru-tinta + sorot amber lampu kios
      vec3 shadowDay = vec3(0.94, 0.975, 1.05);
      vec3 highDay = vec3(1.07, 1.005, 0.925);
      vec3 shadowNight = vec3(0.86, 0.94, 1.14);
      vec3 highNight = vec3(1.12, 0.99, 0.86);
      c *= mix(
        mix(shadowDay, shadowNight, uNight),
        mix(highDay, highNight, uNight),
        smoothstep(0.06, 0.84, l)
      );

      // saturasi: kaya saat senja, lebih tenang saat malam
      c = mix(vec3(l), c, mix(1.08, 0.92, uNight));

      // kontras filmis + toe lift tipis supaya malam tidak pekat
      c = clamp((c - 0.42) * mix(1.08, 1.13, uNight) + 0.42, 0.0, 1.0);
      c = c * (1.0 - 0.028 * uNight) + 0.014 * uNight * (1.0 - c);

      // vignette lembut mengarahkan mata ke kios
      c *= mix(mix(0.81, 0.68, uNight), 1.0, smoothstep(0.36, 1.02, d));

      // grain halus: hilangkan kesan render 3D yang terlalu bersih
      float g = hash(vUv * 1024.0 + fract(uTime) * 37.0) - 0.5;
      c += g * mix(0.010, 0.017, uNight);

      gl_FragColor = vec4(c, 1.0);
    }
  `,
});
composer.addPass(gradePass);

/* --------------------------------------------- material, langit & lanskap */

const materials = createMaterials();
const env = createEnvironment(renderer, scene, materials);
const landscape = createLandscape(materials);
scene.add(landscape.group);

// meja + kursi camping di halaman depan dan belakang kios
const camping = createCampingArea();
scene.add(camping);

// atmosfer: pendar matahari/bulan, debu senja, kunang-kunang, uplight pohon
const atmosphere = createAtmosphere(scene, {
  center: new THREE.Vector3(2.2, 0, -2.6),
  sunDir: new THREE.Vector3(0.68, 0.4, 0.6).normalize(),
  trees: landscape.trees,
});

// objek yang bisa digeser: semua pohon + setiap pair meja/kursi
for (const pair of camping.children) pair.userData.draggable = true;
const draggables = [...landscape.trees, ...landscape.bushes, ...camping.children];
let dragLocked = false;

/* ------------------------------------ simpan posisi hasil geser (localStorage) */

// Posisi yang sudah diatur pemakai disimpan di browser, jadi tetap bertahan
// setelah reload / update kode. Hanya tombol "Reset posisi" yang mengembalikan
// ke susunan awal dari kode (TREE_LAYOUT / PAIRS).
const POS_KEY = 'coffehub.posisi.v1';
let lastSave = 0;

function readStoredPositions() {
  try {
    const raw = localStorage.getItem(POS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function storePositions() {
  try {
    const snap = (list) =>
      list.map((o) => ({
        x: +o.position.x.toFixed(3),
        z: +o.position.z.toFixed(3),
        r: +o.rotation.y.toFixed(3),
      }));
    localStorage.setItem(
      POS_KEY,
      JSON.stringify({
        trees: snap(landscape.trees),
        bushes: snap(landscape.bushes),
        pairs: snap(camping.children),
      }),
    );
  } catch {
    /* localStorage diblokir: abaikan, posisi tetap jalan untuk sesi ini */
  }
}

function applyStoredPositions() {
  const saved = readStoredPositions();
  if (!saved) return;
  const apply = (list, arr, manual = false) => {
    if (!Array.isArray(arr)) return;
    list.forEach((obj, i) => {
      const s = arr[i];
      if (!s || typeof s.x !== 'number' || typeof s.z !== 'number') return;
      obj.position.x = s.x;
      obj.position.z = s.z;
      if (typeof s.r === 'number') obj.rotation.y = s.r;
      if (manual) {
        // semak yang posisinya disimpan dianggap sudah ditata pemakai, jadi
        // tidak digeser lagi oleh penempatan otomatis
        obj.userData.manual = true;
        obj.userData.base = { x: obj.position.x, z: obj.position.z };
      }
    });
  };
  apply(landscape.trees, saved.trees);
  apply(landscape.bushes, saved.bushes, true);
  apply(camping.children, saved.pairs);
}

applyStoredPositions();

/* --------------------------------------------- geser pohon (drag & drop) */

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
// Bidang seret sejajar layar lewat pangkal pohon: gerakan kursor terasa 1:1
// (bidang tanah terlalu peka karena kamera berada rendah).
const dragPlane = new THREE.Plane();
const viewDir = new THREE.Vector3();
const dragHit = new THREE.Vector3();
const grabOffset = new THREE.Vector3();
let grabbed = null;

/** Arahkan sinar raycast ke posisi kursor di canvas. */
function aimAtPointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.set(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(pointerNdc, camera);
}

/** Objek (pohon / pair meja) di bawah kursor lewat grup ber-userData.draggable. */
function pickDraggable(event) {
  aimAtPointer(event);
  for (const hit of raycaster.intersectObjects(draggables, true)) {
    let node = hit.object;
    while (node && !node.userData.draggable) node = node.parent;
    if (node) return node;
  }
  return null;
}

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || dragLocked) return;
  const tree = pickDraggable(event);
  if (!tree) return;
  camera.getWorldDirection(viewDir);
  dragPlane.setFromNormalAndCoplanarPoint(viewDir, tree.position);
  if (!raycaster.ray.intersectPlane(dragPlane, dragHit)) return;
  grabbed = tree;
  grabOffset.set(tree.position.x - dragHit.x, 0, tree.position.z - dragHit.z);
  controls.enabled = false; // jangan ikut memutar kamera saat menyeret pohon
  renderer.domElement.style.cursor = 'grabbing';
});

renderer.domElement.addEventListener('pointermove', (event) => {
  if (!grabbed) return;
  aimAtPointer(event);
  if (!raycaster.ray.intersectPlane(dragPlane, dragHit)) return;
  grabbed.position.x = dragHit.x + grabOffset.x;
  grabbed.position.z = dragHit.z + grabOffset.z;
  // simpan sambil menyeret (dibatasi) supaya posisi tidak hilang kalau
  // halaman ke-reload di tengah penataan
  const now = performance.now();
  if (now - lastSave > 150) {
    lastSave = now;
    storePositions();
  }
});

function releaseTree() {
  if (!grabbed) return;
  const moved = grabbed;
  grabbed = null;
  controls.enabled = true;
  renderer.domElement.style.cursor = '';
  // semak yang dipindah manual menetap di posisi barunya
  if (moved.userData.radius !== undefined) {
    moved.userData.manual = true;
    moved.userData.base = { x: moved.position.x, z: moved.position.z };
  }
  storePositions();
  refreshBushes();
}
renderer.domElement.addEventListener('pointerup', releaseTree);
renderer.domElement.addEventListener('pointercancel', releaseTree);
window.addEventListener('pointerup', releaseTree);

/* ------------------------------------------------ geser kamera (WASD, fokus) */

// Kamera bisa "pindah" bebas supaya enak menata pohon di area mana pun:
// W/A/S/D (atau panah) menggeser kamera + titik orbit, Q/E menurunkan /
// menaikkan, Shift mempercepat. Dobel-klik area kosong memindahkan pusat orbit
// ke titik itu (kamera mengikuti dengan jarak & arah yang sama).
const camKeys = new Set();
const CAM_KEY_SET = new Set([
  'w', 'a', 's', 'd', 'q', 'e',
  'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift',
]);

window.addEventListener('keydown', (event) => {
  const tag = event.target && event.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const key = event.key.toLowerCase();
  if (!CAM_KEY_SET.has(key)) return;
  camKeys.add(key);
  event.preventDefault();
});
window.addEventListener('keyup', (event) => camKeys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => camKeys.clear());

const camFwd = new THREE.Vector3();
const camRight = new THREE.Vector3();
const camStep = new THREE.Vector3();
const WORLD_UP = new THREE.Vector3(0, 1, 0);

function moveCamera(dt) {
  if (!camKeys.size) return;
  const fast = camKeys.has('shift');
  camera.getWorldDirection(camFwd);
  camFwd.y = 0;
  if (camFwd.lengthSq() < 1e-6) camFwd.set(0, 0, -1); // saat tampak atas persis
  camFwd.normalize();
  camRight.crossVectors(camFwd, WORLD_UP).normalize();

  camStep.set(0, 0, 0);
  if (camKeys.has('w') || camKeys.has('arrowup')) camStep.add(camFwd);
  if (camKeys.has('s') || camKeys.has('arrowdown')) camStep.sub(camFwd);
  if (camKeys.has('d') || camKeys.has('arrowright')) camStep.add(camRight);
  if (camKeys.has('a') || camKeys.has('arrowleft')) camStep.sub(camRight);
  if (camKeys.has('e')) camStep.y += 1;
  if (camKeys.has('q')) camStep.y -= 1;
  if (camStep.lengthSq() === 0) return;

  camStep.normalize().multiplyScalar((fast ? 9 : 3.5) * dt);
  camera.position.add(camStep);
  controls.target.add(camStep);
  controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.15, 6);
  camera.position.y = Math.max(camera.position.y, 0.3);
}

// dobel-klik: pindahkan pusat orbit (kamera ikut, jarak & arah tetap)
renderer.domElement.addEventListener('dblclick', (event) => {
  if (dragLocked) return;
  aimAtPointer(event);
  const ground = new THREE.Plane(WORLD_UP, 0);
  const hit = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(ground, hit)) return;
  // jaga fokus tetap di sekitar kios supaya kamera tidak melesat jauh
  const center = new THREE.Vector3(2.2, 0, -2.6);
  const maxR = 22;
  if (hit.distanceTo(center) > maxR) {
    hit.sub(center).setLength(maxR).add(center);
  }
  hit.y = 0;
  const delta = hit.clone().sub(controls.target);
  controls.target.copy(hit);
  camera.position.add(delta);
  camera.position.y = Math.max(camera.position.y, 0.6);
});

// simpan juga saat halaman ditutup / ditinggal, biar susunan terakhir aman
window.addEventListener('beforeunload', storePositions);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') storePositions();
});

/* ------------------------------------------------------------------ model */

let model = null;
let roofVisible = true;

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
  model.userData.roof.visible = roofVisible;
  scene.add(model);
  env.applyModel(model);
  refreshBushes();
  ui.setReadout(model.userData.metrics);
  ui.setSides(model.userData.sides);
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
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  const fit = Math.max(sphere.radius / Math.sin(vFov / 2), sphere.radius / Math.sin(hFov / 2));
  const dist = fit * (camera.aspect < 1.3 ? 1.04 : 0.85);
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
  const dir = (presets[name] ?? new THREE.Vector3(-1.0, 0.09, 0.82)).normalize();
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
  // layar sempit: naikkan model supaya tidak tertutup panel bawah
  if (camera.aspect < 0.95) {
    const lift = dist * 0.1;
    pos.y -= lift;
    target.y -= lift;
  }
  return { pos, target, up: new THREE.Vector3(0, 1, 0) };
}

function applyView(name, animate = true) {
  const view = computeView(name);
  currentView = name;
  if (!animate) {
    camera.position.copy(view.pos);
    camera.up.copy(view.up);
    controls.target.copy(view.target);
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
    start: performance.now(),
    duration: 900,
  };
  controls.enabled = false;
}

/* --------------------------------------------------------------------- UI */

const ui = createUI({
  params,
  onChange: () => requestRebuild(),
  onView: (name) => applyView(name, true),
  onTime: (time) => {
    env.setMode(time);
    document.body.classList.toggle('is-night', time === 'malam');
    document.body.classList.toggle('is-dusk', time === 'senja');
  },
  onRoofToggle: (visible) => {
    roofVisible = visible;
    if (model) model.userData.roof.visible = visible;
  },
  onLock: (locked) => {
    dragLocked = locked;
    releaseTree();
    renderer.domElement.style.cursor = locked ? 'default' : '';
  },
  // simpan tata letak sekarang juga (autosave tetap berjalan sebagai jaring
  // pengaman), lalu konfirmasi ditampilkan oleh tombolnya
  onSave: () => {
    storePositions();
    lastSave = performance.now();
  },
});

let rebuildQueued = false;
function requestRebuild() {
  if (rebuildQueued) return;
  rebuildQueued = true;
  requestAnimationFrame(() => {
    rebuildQueued = false;
    rebuild();
  });
}

/* ------------------------------------------------------------------ start */

rebuild();
applyView('perspective', false);
ui.setReadout(model.userData.metrics);

/* ----------------------------------------------------------------- render */

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);

let lastFrame = performance.now();

function animate(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (tween) {
    const t = Math.min(1, (now - tween.start) / tween.duration);
    const e = easeInOutCubic(t);
    camera.position.lerpVectors(tween.fromPos, tween.toPos, e);
    controls.target.lerpVectors(tween.fromTarget, tween.toTarget, e);
    camera.up.lerpVectors(tween.fromUp, tween.toUp, e).normalize();
    camera.lookAt(controls.target);
    if (t >= 1) {
      tween = null;
      controls.enabled = true;
      controls.update();
    }
  } else {
    moveCamera(dt);
    controls.update();
  }

  // pergantian waktu berjalan halus, lalu atmosfer & bloom mengikutinya
  env.update(dt);
  atmosphere.update(dt, env.night, env.sunDir);
  bloomPass.strength = 0.28 + 0.26 * env.night;
  bloomPass.threshold = 0.94 - 0.16 * env.night;
  gradePass.uniforms.uTime.value = now * 0.001;
  gradePass.uniforms.uNight.value = env.night;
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
  get model() {
    return model;
  },
  applyView,
  rebuild,
  currentView: () => currentView,
};
