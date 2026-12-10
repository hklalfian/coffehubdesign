import * as THREE from 'three';

/**
 * Tur sinematik: kamera berjalan sendiri melewati enam sudut pandang, sambil
 * waktu (pagi → siang → senja → malam) ikut berganti. Tiap tembakan bergerak
 * dengan easing lalu melayang pelan (drift) supaya tidak terasa kaku.
 * Desain model tidak diubah: modul ini hanya mengatur kamera dan UI tur.
 */

const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

// `via` = titik antara untuk jalur kamera. Dipakai supaya kamera berbelok
// mengelilingi bangunan, bukan menembus dinding atau counter.
const SHOTS = [
  {
    // dekat dengan bukaan bar: counter memenuhi setengah bawah frame
    pos: [-2.6, 1.45, -5.2],
    target: [0.45, 1.55, -2.4],
    fov: 44,
    dur: 7.5,
    time: 'pagi',
    title: 'Bukaan bar',
    text: 'Kontainer 5,5 × 4,0 m dengan denah L. Bukaan bar 5,5 m dibiarkan terbuka penuh di atas counter.',
  },
  {
    // mundur ke ujung deck: bar, deck, dan planter masuk satu frame
    pos: [-2.9, 1.55, -6.4],
    target: [0.3, 1.5, -1.6],
    fov: 44,
    dur: 7,
    time: 'siang',
    title: 'Deck dan kanopi',
    text: 'Kanopi miring 2 m menaungi deck kayu yang menonjol 1,55 m, cukup untuk tamu yang menunggu pesanan.',
  },
  {
    // detail counter: cangkir, mesin, lampu tumblr, jendela bulat
    pos: [-2.4, 1.55, -4.9],
    target: [0.45, 1.5, -2.6],
    fov: 46,
    dur: 7,
    time: 'senja',
    // lampu dekat kamera: bloom ditekan supaya kayu & bohlam tetap bertekstur
    grade: { exposure: 0.9, bloom: 0.55, threshold: 0.05 },
    title: 'Detail bar',
    text: 'Susunan kerja barista: cangkir, mesin espresso, dan lampu tumblr yang menggantung di bawah soffit kayu.',
  },
  {
    // sudut PPOB di sisi timur; kamera memutari ujung belakang kios dulu
    pos: [5.2, 1.9, 1.2],
    target: [2.95, 1.55, -0.9],
    fov: 44,
    dur: 8,
    time: 'senja',
    grade: { exposure: 0.9, bloom: 0.55, threshold: 0.05 },
    via: [
      [-2.4, 1.9, -6.9],
      [1.6, 2.3, -8.0],
      [5.6, 2.2, -3.6],
    ],
    title: 'Sudut PPOB',
    text: 'Bilik layanan di ujung lengan utama: dinding tosca dengan pita putih dan oranye, jendela layanan sejajar meja kasir.',
  },
  {
    // dari balik bar, mata kamera berada di jalur barista; masuk lewat atas
    // counter lalu turun, jadi tidak menembus counter atau dinding
    pos: [0.95, 1.72, -2.6],
    target: [0.42, 1.3, -4.5],
    fov: 56,
    dur: 9,
    time: 'malam',
    grade: { exposure: 0.78, bloom: 0.4, threshold: 0.1 },
    via: [
      [5.6, 2.2, -3.4],
      [1.6, 2.1, -7.9],
      [-1.4, 1.75, -6.6],
      [-1.5, 1.7, -1.0],
      [-0.4, 1.7, -0.35],
      [0.8, 1.72, -0.55],
    ],
    title: 'Dari balik bar',
    text: 'Jalur barista selebar 1,1 m: mesin espresso, rak cangkir, dan dapur di ujungnya. Tur selesai — kamera bebas dipakai lagi.',
  },
];

export function createTour({ camera, controls, setTime, onStage }) {
  const root = document.getElementById('tour');
  const caption = document.getElementById('tour-caption');
  const kicker = document.getElementById('tour-kicker');
  const titleEl = document.getElementById('tour-title');
  const textEl = document.getElementById('tour-text');
  const dotsEl = document.getElementById('tour-dots');
  const exitBtn = document.getElementById('tour-exit');

  const dots = SHOTS.map((shot, i) => {
    const dot = document.createElement('span');
    dot.className = 'tour-dot';
    dot.title = shot.title;
    dotsEl.append(dot);
    return dot;
  });

  let active = false;
  let index = -1;
  let t = 0;
  let from = null;
  let saved = null;
  let path = null;

  const toPos = new THREE.Vector3();
  const toTarget = new THREE.Vector3();
  const posV = new THREE.Vector3();
  const targetV = new THREE.Vector3();
  const offset = new THREE.Vector3();

  function showCaption(shot, i) {
    kicker.textContent = `Tembakan ${i + 1} / ${SHOTS.length} · ${shot.time}`;
    titleEl.textContent = shot.title;
    textEl.textContent = shot.text;
    caption.classList.remove('is-in');
    // restart animasi masuk tanpa memaksa reflow di setiap frame
    void caption.offsetWidth;
    caption.classList.add('is-in');
    dots.forEach((dot, n) => {
      dot.classList.toggle('is-active', n === i);
      dot.classList.toggle('is-done', n < i);
    });
  }

  function nextShot() {
    index += 1;
    if (index >= SHOTS.length) {
      finish();
      return;
    }
    const shot = SHOTS[index];
    from = {
      pos: camera.position.clone(),
      target: controls.target.clone(),
      fov: camera.fov,
    };
    // jalur halus melewati titik `via`: kamera berbelok mengelilingi kios
    const points = [camera.position.clone()];
    for (const p of shot.via ?? []) points.push(new THREE.Vector3(...p));
    points.push(new THREE.Vector3(...shot.pos));
    path = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    t = 0;
    setTime?.(shot.time);
    showCaption(shot, index);
  }

  function start() {
    if (active) return;
    active = true;
    saved = {
      pos: camera.position.clone(),
      target: controls.target.clone(),
      fov: camera.fov,
    };
    controls.enabled = false;
    document.body.classList.add('is-touring');
    root.classList.add('is-active');
    root.setAttribute('aria-hidden', 'false');
    onStage?.(true);
    index = -1;
    nextShot();
  }

  function stop({ restore = true } = {}) {
    if (!active) return;
    active = false;
    document.body.classList.remove('is-touring');
    root.classList.remove('is-active');
    root.setAttribute('aria-hidden', 'true');
    caption.classList.remove('is-in');
    controls.enabled = true;
    if (restore && saved) {
      camera.position.copy(saved.pos);
      controls.target.copy(saved.target);
      camera.fov = saved.fov;
      camera.updateProjectionMatrix();
      controls.update();
    }
    saved = null;
    from = null;
    onStage?.(false);
  }

  /** Lompat langsung ke satu tembakan (dipakai untuk memeriksa tampilan). */
  function jump(i) {
    start();
    index = Math.max(0, Math.min(SHOTS.length - 1, i)) - 1;
    nextShot();
  }

  function finish() {
    // selesai: kamera tetap di tembakan terakhir, kontrol dikembalikan
    active = false;
    document.body.classList.remove('is-touring');
    root.classList.remove('is-active');
    caption.classList.remove('is-in');
    root.setAttribute('aria-hidden', 'true');
    controls.enabled = true;
    controls.update();
    saved = null;
    from = null;
    onStage?.(false);
  }

  function update(dt) {
    if (!active || !from) return;
    const shot = SHOTS[index];
    t = Math.min(1, t + dt / shot.dur);

    // gerak utama selesai di 62% durasi, sisanya melayang pelan
    const k = easeInOutSine(Math.min(1, t / 0.62));
    toTarget.fromArray(shot.target);
    path.getPoint(k, posV);
    targetV.lerpVectors(from.target, toTarget, k);

    // drift: kamera menggeser sedikit mengelilingi target supaya hidup
    offset.subVectors(posV, targetV);
    const drift = 0.20 * t * t;
    const cos = Math.cos(drift);
    const sin = Math.sin(drift);
    const x = offset.x * cos - offset.z * sin;
    const z = offset.x * sin + offset.z * cos;
    offset.x = x;
    offset.z = z;
    offset.multiplyScalar(1 - 0.035 * t * t);
    posV.copy(targetV).add(offset);

    camera.position.copy(posV);
    controls.target.copy(targetV);
    camera.up.set(0, 1, 0);
    camera.lookAt(targetV);

    const fov = from.fov + (shot.fov - from.fov) * k;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    if (t >= 1) nextShot();
  }

  exitBtn?.addEventListener('click', () => stop());
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') stop();
  });

  return {
    start,
    stop,
    jump,
    update,
    get isActive() {
      return active;
    },
    /** Penyesuaian bloom/eksposur untuk tembakan yang sedang jalan. */
    get grade() {
      return active ? SHOTS[index].grade ?? null : null;
    },
    get debug() {
      return { index, t, active, shots: SHOTS.length };
    },
    /** Sampel jalur kamera satu tembakan (untuk memeriksa tabrakan). */
    samplePath(i, n = 48) {
      const shot = SHOTS[i];
      const prev = i > 0 ? SHOTS[i - 1].pos : shot.pos;
      const points = [new THREE.Vector3(...prev)];
      for (const p of shot.via ?? []) points.push(new THREE.Vector3(...p));
      points.push(new THREE.Vector3(...shot.pos));
      const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
      return curve.getSpacedPoints(n).map((p) => p.toArray());
    },
  };
}
