import * as THREE from 'three';

/**
 * Titik info 3D: penanda kecil yang menempel pada bagian kios. Posisi dunia
 * diproyeksikan ke layar tiap frame, lalu diklik untuk membuka kartu
 * keterangan dan menerbangkan kamera ke sudut yang tepat.
 *
 * `facing` adalah normal dinding tempat penanda menempel: penanda disembunyikan
 * saat kamera berada di sisi belakang dinding itu, jadi tidak menembus bangunan.
 */

const POINTS = [
  {
    id: 'bar',
    label: 'Bukaan bar',
    pos: [0, 2.02, -2.7],
    facing: [-1, 0, 0],
    title: 'Bukaan bar 5,5 m',
    text: 'Dinding S6 dibuka penuh di atas counter, jadi barista bisa melayani langsung dari deck. Kanopi miring menahan panas dan hujan.',
    facts: [
      ['Counter', 'panjang 4,8 m'],
      ['Ambang bukaan', '1,2 m'],
    ],
    fly: { pos: [-3.0, 1.75, 0.2], target: [0.4, 1.5, -2.7], fov: 48 },
  },
  {
    id: 'deck',
    label: 'Deck & kanopi',
    pos: [-0.78, 0.52, -4.3],
    // hanya tampil dari sisi halaman barat, bukan dari dalam ruang bar
    facing: [-1, 0.35, 0],
    title: 'Deck kayu dan kanopi',
    text: 'Deck menonjol 1,55 m dari bukaan bar dan terangkat 30 cm di atas gravel, dengan anak tangga beton rendah di tengah.',
    facts: [
      ['Ukuran deck', '6,3 × 1,55 m'],
      ['Naik', '30 cm'],
    ],
    fly: { pos: [-2.9, 1.5, -5.6], target: [-0.4, 1.3, -3.4], fov: 46 },
  },
  {
    id: 'ppob',
    label: 'Sudut PPOB',
    pos: [3, 1.62, -0.75],
    facing: [1, 0, 0],
    title: 'Bilik layanan PPOB',
    text: 'Bilik di ujung lengan utama, dicat tosca dengan pita putih dan oranye serta logo Bank Syariah Indonesia. Jendela layanan sejajar meja kasir.',
    facts: [
      ['Warna', 'tosca · putih · oranye'],
      ['Jendela', '0,98 × 0,6 m'],
    ],
    fly: { pos: [5.8, 1.9, 2.0], target: [2.6, 1.5, -0.9], fov: 42 },
  },
  {
    id: 'dapur',
    label: 'Dapur',
    pos: [0.75, 1.62, -5.52],
    facing: [0, 0, -1],
    title: 'Dapur dan wastafel',
    text: 'Dapur di ujung belakang lengan samping, dengan wastafel luar di sisi S5 supaya cuci peralatan tidak memotong jalur barista.',
    facts: [
      ['Pintu servis', 'S4'],
      ['Wastafel', 'luar, S5'],
    ],
    fly: { pos: [-1.9, 2.3, -8.4], target: [0.7, 1.5, -5.3], fov: 44 },
  },
];

export function createHotspots({ camera, renderer, onSelect }) {
  const layer = document.getElementById('hotspots');
  const card = document.getElementById('info-card');
  const cardTitle = document.getElementById('info-title');
  const cardText = document.getElementById('info-text');
  const cardFacts = document.getElementById('info-facts');
  const cardClose = document.getElementById('info-close');
  let enabled = true;
  let openId = null;

  const buttons = POINTS.map((point) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hotspot';
    btn.dataset.id = point.id;
    btn.setAttribute('aria-label', `Info: ${point.title}`);

    const dot = document.createElement('span');
    dot.className = 'hotspot-dot';
    const label = document.createElement('span');
    label.className = 'hotspot-label';
    label.textContent = point.label;
    btn.append(dot, label);

    btn.addEventListener('click', () => {
      open(point);
      onSelect?.(point);
    });

    layer.append(btn);
    return btn;
  });

  function open(point) {
    openId = point.id;
    cardTitle.textContent = point.title;
    cardText.textContent = point.text;
    cardFacts.replaceChildren();
    for (const [key, value] of point.facts) {
      const dt = document.createElement('dt');
      dt.textContent = key;
      const dd = document.createElement('dd');
      dd.textContent = value;
      cardFacts.append(dt, dd);
    }
    card.classList.add('is-open');
    card.setAttribute('aria-hidden', 'false');
    for (const btn of buttons) btn.classList.toggle('is-open', btn.dataset.id === openId);
  }

  function close() {
    openId = null;
    card.classList.remove('is-open');
    card.setAttribute('aria-hidden', 'true');
    for (const btn of buttons) btn.classList.remove('is-open');
  }

  cardClose?.addEventListener('click', close);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });

  const projected = new THREE.Vector3();
  const world = new THREE.Vector3();
  const normal = new THREE.Vector3();

  /** Proyeksikan tiap penanda ke layar; sembunyikan bila di belakang dinding. */
  function update() {
    const width = renderer.domElement.clientWidth;
    const height = renderer.domElement.clientHeight;
    if (!width || !height) return;

    POINTS.forEach((point, i) => {
      const btn = buttons[i];
      if (!enabled) {
        btn.style.display = 'none';
        return;
      }

      normal.fromArray(point.facing);
      const behind = normal.dot(world.fromArray(point.pos).sub(camera.position)) > 0;
      projected.fromArray(point.pos).project(camera);
      const visible = !behind && projected.z < 1 && Math.abs(projected.x) < 1.15 && Math.abs(projected.y) < 1.15;
      btn.style.display = visible ? 'flex' : 'none';
      if (!visible) return;

      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (-projected.y * 0.5 + 0.5) * height;
      // skala kecil bila jauh, supaya penanda tidak mendominasi tampilan
      const depth = THREE.MathUtils.clamp(1.1 - projected.z * 0.15, 0.82, 1.06);
      btn.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${depth.toFixed(3)})`;
    });
  }

  function setEnabled(value) {
    enabled = value;
    if (!value) close();
  }

  return { update, setEnabled, close };
}
