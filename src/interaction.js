import * as THREE from 'three';
import { DEFAULT_LAYOUT } from './layout.js';

/**
 * Interaksi scene: menyeret objek (pohon, semak, meja/kursi) dan menggerakkan
 * kamera (WASD/QE, dobel-klik fokus). Semua state sementara (raycaster, bidang
 * seret, tombol yang ditekan) hidup di dalam modul masing-masing, jadi main.js
 * tidak perlu menyimpan variabel global untuk itu.
 */

// v2: susunan hasil penataan dibekukan di layout.js; snapshot v1 yang lama
// (mis. dari kunjungan sebelum tata letak dibekukan) tidak dipakai lagi.
const POS_KEY = 'coffehub.posisi.v2';
const CENTER = new THREE.Vector3(2.2, 0, -2.6);
const WORLD_UP = new THREE.Vector3(0, 1, 0);

function readStored() {
  try {
    const raw = localStorage.getItem(POS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Penempatan objek: drag & drop yang tersimpan di localStorage.
 * `onMoved` dipanggil setelah objek dilepas supaya semak bisa ditata ulang.
 */
export function createPlacement({ renderer, camera, controls, trees, bushes, pairs, onMoved }) {
  const items = [...trees, ...bushes, ...pairs];
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  // Bidang seret sejajar layar lewat pangkal objek: gerakan kursor terasa 1:1
  // (bidang tanah terlalu peka karena kamera berada rendah).
  const dragPlane = new THREE.Plane();
  const viewDir = new THREE.Vector3();
  const hit = new THREE.Vector3();
  const grabOffset = new THREE.Vector3();

  let grabbed = null;
  let locked = false;
  let lastSave = 0;

  const snapshot = (list) =>
    list.map((o) => ({
      x: +o.position.x.toFixed(3),
      z: +o.position.z.toFixed(3),
      r: +o.rotation.y.toFixed(3),
    }));

  function save() {
    try {
      localStorage.setItem(
        POS_KEY,
        JSON.stringify({
          trees: snapshot(trees),
          bushes: snapshot(bushes),
          pairs: snapshot(pairs),
        }),
      );
    } catch {
      /* localStorage diblokir: abaikan, posisi tetap jalan untuk sesi ini */
    }
  }

  /** Terapkan susunan yang tersimpan; semak yang pernah digeser jadi manual. */
  function restore() {
    // susunan tersimpan di browser menang; kalau belum ada (mis. situs baru
    // dibuka di perangkat lain), pakai susunan hasil penataan yang dibekukan
    // di layout.js supaya tampilannya sama dengan lokal.
    const saved = readStored() || DEFAULT_LAYOUT;
    const apply = (list, arr, manual = false) => {
      if (!Array.isArray(arr)) return;
      list.forEach((obj, i) => {
        const s = arr[i];
        if (!s || typeof s.x !== 'number' || typeof s.z !== 'number') return;
        obj.position.x = s.x;
        obj.position.z = s.z;
        if (typeof s.r === 'number') obj.rotation.y = s.r;
        if (manual) {
          obj.userData.manual = true;
          obj.userData.base = { x: obj.position.x, z: obj.position.z };
        }
      });
    };
    apply(trees, saved.trees);
    apply(bushes, saved.bushes, true);
    apply(pairs, saved.pairs);
  }

  function aim(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
  }

  function pick(event) {
    aim(event);
    for (const item of raycaster.intersectObjects(items, true)) {
      let node = item.object;
      while (node && !node.userData.draggable) node = node.parent;
      if (node) return node;
    }
    return null;
  }

  function release() {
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
    save();
    onMoved?.();
  }

  function onDown(event) {
    if (event.button !== 0 || locked) return;
    const item = pick(event);
    if (!item) return;
    camera.getWorldDirection(viewDir);
    dragPlane.setFromNormalAndCoplanarPoint(viewDir, item.position);
    if (!raycaster.ray.intersectPlane(dragPlane, hit)) return;
    grabbed = item;
    grabOffset.set(item.position.x - hit.x, 0, item.position.z - hit.z);
    controls.enabled = false; // jangan ikut memutar kamera saat menyeret
    renderer.domElement.style.cursor = 'grabbing';
  }

  function onMove(event) {
    if (!grabbed) return;
    aim(event);
    if (!raycaster.ray.intersectPlane(dragPlane, hit)) return;
    grabbed.position.x = hit.x + grabOffset.x;
    grabbed.position.z = hit.z + grabOffset.z;
    // simpan sambil menyeret (dibatasi) supaya posisi tidak hilang kalau
    // halaman ke-reload di tengah penataan
    const now = performance.now();
    if (now - lastSave > 150) {
      lastSave = now;
      save();
    }
  }

  function setLocked(value) {
    locked = value;
    release();
    renderer.domElement.style.cursor = value ? 'default' : '';
  }

  const el = renderer.domElement;
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  window.addEventListener('pointerup', release);
  window.addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save();
  });

  return {
    restore,
    save,
    setLocked,
    get locked() {
      return locked;
    },
    get dragging() {
      return grabbed !== null;
    },
  };
}

/**
 * Kamera bebas: W/A/S/D (atau panah) menggeser kamera + titik orbit, Q/E
 * menurunkan / menaikkan, Shift mempercepat. Dobel-klik area kosong memindahkan
 * pusat orbit ke titik itu (kamera mengikuti dengan jarak & arah yang sama).
 */
export function createCameraRig({ renderer, camera, controls, isLocked }) {
  const keys = new Set();
  const CAM_KEYS = new Set([
    'w', 'a', 's', 'd', 'q', 'e',
    'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift',
  ]);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const step = new THREE.Vector3();

  window.addEventListener('keydown', (event) => {
    const tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const key = event.key.toLowerCase();
    if (!CAM_KEYS.has(key)) return;
    keys.add(key);
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  function move(dt) {
    if (!keys.size) return;
    const fast = keys.has('shift');
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1); // saat tampak atas persis
    forward.normalize();
    right.crossVectors(forward, WORLD_UP).normalize();

    step.set(0, 0, 0);
    if (keys.has('w') || keys.has('arrowup')) step.add(forward);
    if (keys.has('s') || keys.has('arrowdown')) step.sub(forward);
    if (keys.has('d') || keys.has('arrowright')) step.add(right);
    if (keys.has('a') || keys.has('arrowleft')) step.sub(right);
    if (keys.has('e')) step.y += 1;
    if (keys.has('q')) step.y -= 1;
    if (step.lengthSq() === 0) return;

    step.normalize().multiplyScalar((fast ? 9 : 3.5) * dt);
    camera.position.add(step);
    controls.target.add(step);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.15, 6);
    camera.position.y = Math.max(camera.position.y, 0.3);
  }

  renderer.domElement.addEventListener('dblclick', (event) => {
    if (isLocked()) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    const target = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(new THREE.Plane(WORLD_UP, 0), target)) return;
    // jaga fokus tetap di sekitar kios supaya kamera tidak melesat jauh
    if (target.distanceTo(CENTER) > 22) {
      target.sub(CENTER).setLength(22).add(CENTER);
    }
    target.y = 0;
    const delta = target.clone().sub(controls.target);
    controls.target.copy(target);
    camera.position.add(delta);
    camera.position.y = Math.max(camera.position.y, 0.6);
  });

  return { move };
}
