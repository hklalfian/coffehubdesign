import * as THREE from 'three';

/**
 * Tur sinematik: kamera berjalan sendiri melewati sebelas sudut pandang, sambil
 * waktu (pagi → siang → senja → malam) ikut berganti. Variasinya sengaja
 * dibuat lebar: luar kios, detail fasad dengan lensa panjang, interior,
 * atap dengan panel surya, sampai malam dari trotoar.
 *
 * Tiap tembakan bergerak dengan easing lalu melayang pelan (drift) dan bisa
 * naik sedikit (`rise`) supaya tidak terasa sama semua. Desain model tidak
 * diubah: modul ini hanya mengatur kamera dan UI tur.
 */

const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

// `via` = titik antara untuk jalur kamera. Dipakai supaya kamera berbelok
// mengelilingi bangunan, bukan menembus dinding atau counter.
const SHOTS = [
  {
    // pembuka: kios utuh dari seberang trotoar, jalan dan pepohonan ikut masuk
    pos: [4.6, 2.4, 8.8],
    target: [1.5, 1.4, -1.6],
    fov: 38,
    dur: 7,
    sway: 0.16,
    time: 'pagi',
    title: 'Kios dari jalan',
    text: 'Kontainer 5,5 × 4,0 m dengan denah L berdiri di taman. Dari trotoar, fasad kayu dan papan nama langsung terbaca.',
  },
  {
    // lensa panjang: fasad dirapatkan, latar jadi padat
    pos: [2.4, 1.75, 7.2],
    target: [1.9, 1.5, -1.3],
    fov: 30,
    dur: 6.5,
    sway: 0.1,
    time: 'pagi',
    title: 'Papan nama',
    text: 'Lensa 30 mm membuat fasad terasa dekat: papan nama, jendela bulat, dan kanal lampu di dinding samping.',
  },
  {
    // dekat dengan bukaan bar: counter memenuhi setengah bawah frame
    pos: [-2.6, 1.45, -5.2],
    target: [0.45, 1.55, -2.4],
    fov: 44,
    dur: 7,
    sway: 0.2,
    rise: 0.12,
    via: [[-1.4, 1.6, 0.6]],
    time: 'siang',
    title: 'Bukaan bar',
    text: 'Bukaan bar 5,5 m dibiarkan terbuka penuh di atas counter, jadi tamu dilayani langsung dari deck.',
  },
  {
    // mundur ke ujung deck: bar, deck, dan planter masuk satu frame
    pos: [-2.9, 1.55, -6.4],
    target: [0.3, 1.5, -1.6],
    fov: 44,
    dur: 7,
    sway: 0.22,
    time: 'siang',
    title: 'Deck dan kanopi',
    text: 'Kanopi miring 2 m menaungi deck kayu yang menonjol 1,55 m, cukup untuk tamu yang menunggu pesanan.',
  },
  {
    // pintu masuk di sisi timur; kamera memutari ujung belakang kios dulu
    pos: [4.2, 1.55, -3.2],
    target: [1.5, 1.4, -3.4],
    fov: 40,
    dur: 6.5,
    sway: 0.14,
    via: [[2.0, 1.7, -6.8]],
    time: 'siang',
    title: 'Pintu masuk',
    text: 'Pintu geser di sisi masuk, di ujung deck. Dinding dalam lengan samping dilapisi kayu hangat.',
  },
  {
    // sudut PPOB di sisi timur, dilihat dari halaman
    pos: [5.2, 1.9, 1.2],
    target: [2.95, 1.55, -0.9],
    fov: 44,
    dur: 7,
    sway: 0.2,
    grade: { exposure: 0.9, bloom: 0.55, threshold: 0.05 },
    time: 'senja',
    title: 'Sudut PPOB',
    text: 'Bilik layanan di ujung lengan utama: dinding tosca dengan pita putih dan oranye, jendela layanan sejajar meja kasir.',
  },
  {
    // barisan meja dari sisi kanan, kios jadi latar
    pos: [13.4, 1.5, -6.6],
    target: [4.2, 1.1, -4.4],
    fov: 44,
    dur: 7,
    sway: 0.24,
    rise: 0.1,
    via: [[8.4, 2.3, -1.8]],
    grade: { exposure: 0.95, bloom: 0.5, threshold: 0.05 },
    time: 'senja',
    title: 'Halaman meja',
    text: 'Dua puluh dua set meja dan kursi lipat tersebar di halaman, cukup untuk rombongan besar.',
  },
  {
    // naik ke atap: panel surya dan kemiringannya terlihat jelas
    pos: [-4.6, 3.6, -8.4],
    target: [1.0, 2.2, -3.2],
    fov: 46,
    dur: 7.5,
    sway: 0.18,
    via: [[3.0, 3.6, -9.4]],
    grade: { exposure: 0.92, bloom: 0.5, threshold: 0.05 },
    time: 'senja',
    title: 'Panel surya',
    text: 'Sepuluh modul surya 0,68 × 1,28 m memenuhi atap dengan kemiringan 20°, menghadap ke fasad depan.',
  },
  {
    // detail tiang penangkal petir di sudut belakang, dilihat dari bawah
    pos: [-3.6, 2.7, -9.4],
    target: [-0.05, 2.9, -5.65],
    fov: 34,
    dur: 6,
    sway: 0.12,
    grade: { exposure: 0.85, bloom: 0.45, threshold: 0.06 },
    time: 'senja',
    title: 'Penangkal petir',
    text: 'Tiang tembaga 3,35 m di sudut belakang, lengkap dengan dua penjepit, klem, dan pentanahan di tanah.',
  },
  {
    // malam dari trotoar: lampu tumblr dan papan nama menyala
    pos: [-3.6, 1.7, 6.2],
    target: [1.3, 1.4, -1.0],
    fov: 38,
    dur: 7.5,
    sway: 0.14,
    rise: 0.1,
    grade: { exposure: 0.8, bloom: 0.4, threshold: 0.1 },
    time: 'malam',
    title: 'Malam di trotoar',
    text: 'Saat lampu jalan dan lampu tumblr menyala, kios jadi titik terang di tepi jalan.',
  },
  {
    // dari balik bar, mata kamera berada di jalur barista; masuk lewat atas
    // counter lalu turun, jadi tidak menembus counter atau dinding
    pos: [0.95, 1.72, -2.6],
    target: [0.42, 1.3, -4.5],
    fov: 56,
    dur: 8,
    sway: 0.2,
    grade: { exposure: 0.78, bloom: 0.4, threshold: 0.1 },
    via: [
      [-1.0, 1.9, 5.0],
      [4.6, 2.2, 2.2],
      [5.6, 2.2, -3.4],
      [1.6, 2.1, -7.9],
      [-1.4, 1.75, -6.6],
      [-1.5, 1.7, -1.0],
      [-0.4, 1.7, -0.35],
      [0.8, 1.72, -0.55],
    ],
    time: 'malam',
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

    // drift: kamera menggeser sedikit mengelilingi target supaya hidup.
    // Tiap tembakan punya besar geser sendiri (`sway`) plus opsi naik (`rise`).
    offset.subVectors(posV, targetV);
    const drift = (shot.sway ?? 0.2) * t * t;
    const cos = Math.cos(drift);
    const sin = Math.sin(drift);
    const x = offset.x * cos - offset.z * sin;
    const z = offset.x * sin + offset.z * cos;
    offset.x = x;
    offset.z = z;
    offset.multiplyScalar(1 - 0.035 * t * t);
    posV.copy(targetV).add(offset);
    if (shot.rise) posV.y += shot.rise * t * t;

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
