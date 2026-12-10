const SLIDERS = [
  { key: 'mainLength', label: 'Lengan utama · panjang', min: 2.4, max: 6, step: 0.05, digits: 2 },
  { key: 'mainWidth', label: 'Lengan utama · lebar', min: 1.2, max: 2.6, step: 0.05, digits: 2 },
  { key: 'sideLength', label: 'Lengan samping · panjang', min: 2, max: 6, step: 0.05, digits: 2 },
  { key: 'sideWidth', label: 'Lengan samping · lebar', min: 1, max: 2, step: 0.05, digits: 2 },
  { key: 'height', label: 'Tinggi', min: 1.8, max: 3.4, step: 0.05, digits: 2 },
  { key: 'wallThickness', label: 'Tebal dinding', min: 0.03, max: 0.12, step: 0.005, digits: 3 },
  { key: 'frameSize', label: 'Tebal rangka', min: 0.04, max: 0.12, step: 0.005, digits: 3 },
];

export function num(value, digits = 2) {
  return value.toFixed(digits).replace('.', ',');
}

/**
 * Panel kontrol: slider parameter, tombol sudut pandang, readout, toggle atap.
 * Modul ini hanya mengurus DOM & event; pembangunan model ada di geometry.js.
 */
export function createUI({ params, onChange, onView, onRoofToggle, onTime, onLock, onSave }) {
  const slidersEl = document.getElementById('sliders');
  const sidesEl = document.getElementById('sides');
  const inputs = new Map();

  for (const def of SLIDERS) {
    const row = document.createElement('label');
    row.className = 'slider-row';

    const head = document.createElement('span');
    head.className = 'slider-head';

    const name = document.createElement('span');
    name.className = 'slider-name';
    name.textContent = def.label;

    const value = document.createElement('b');
    value.className = 'slider-value';
    value.textContent = `${num(params[def.key], def.digits)} m`;

    head.append(name, value);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(def.min);
    input.max = String(def.max);
    input.step = String(def.step);
    input.value = String(params[def.key]);
    input.setAttribute('aria-label', def.label);

    input.addEventListener('input', () => {
      const v = Number(input.value);
      params[def.key] = v;
      value.textContent = `${num(v, def.digits)} m`;
      onChange();
    });

    inputs.set(def.key, { input, value, def });
    row.append(head, input);
    slidersEl.append(row);
  }

  const viewButtons = Array.from(document.querySelectorAll('.view-btn'));
  for (const btn of viewButtons) {
    btn.addEventListener('click', () => {
      setViewActive(btn.dataset.view);
      onView(btn.dataset.view);
    });
  }

  const roofBtn = document.getElementById('roof-toggle');
  let roofVisible = true;
  roofBtn.addEventListener('click', () => {
    roofVisible = !roofVisible;
    roofBtn.textContent = roofVisible ? 'Sembunyikan atap' : 'Tampilkan atap';
    roofBtn.classList.toggle('is-off', !roofVisible);
    onRoofToggle(roofVisible);
  });

  // pilihan waktu tampilan: pagi, siang, senja, malam
  const timeButtons = Array.from(document.querySelectorAll('.time-btn'));
  for (const btn of timeButtons) {
    btn.addEventListener('click', () => {
      for (const other of timeButtons) other.classList.toggle('is-active', other === btn);
      if (onTime) onTime(btn.dataset.time);
    });
  }

  // kunci posisi pohon & pair meja supaya tidak tergeser tanpa sengaja
  const lockBtn = document.getElementById('lock-toggle');
  let locked = false;
  if (lockBtn) {
    lockBtn.addEventListener('click', () => {
      locked = !locked;
      lockBtn.textContent = locked ? 'Buka kunci posisi' : 'Kunci posisi';
      lockBtn.classList.toggle('is-off', locked);
      if (onLock) onLock(locked);
    });
  }

  // simpan tata letak pohon & meja, dengan konfirmasi singkat di tombolnya
  const saveBtn = document.getElementById('save-toggle');
  let saveTimer = null;
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      if (!onSave) return;
      onSave();
      saveBtn.textContent = 'Tersimpan ✓';
      saveBtn.classList.add('is-saved');
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saveBtn.textContent = 'Simpan perubahan';
        saveBtn.classList.remove('is-saved');
      }, 1800);
    });
  }

  // sembunyikan / munculkan panel: view 3D bisa dinikmati penuh tanpa panel
  const panelEl = document.getElementById('panel');
  const panelBtn = document.getElementById('panel-toggle');
  let panelHidden = false;
  // syncPanel dipakai juga oleh setPanelHidden (keadaan dari tautan), jadi
  // diletakkan di lingkup modul, bukan di dalam blok if.
  const syncPanel = () => {
    if (!panelEl || !panelBtn) return;
    panelEl.classList.toggle('is-hidden', panelHidden);
    panelEl.toggleAttribute('inert', panelHidden);
    panelBtn.textContent = panelHidden ? 'Munculkan panel' : 'Sembunyikan panel';
    panelBtn.setAttribute('aria-expanded', String(!panelHidden));
    panelBtn.classList.toggle('is-off', panelHidden);
  };
  if (panelBtn) {
    panelBtn.addEventListener('click', () => {
      panelHidden = !panelHidden;
      syncPanel();
    });
  }

  function setViewActive(name) {
    for (const btn of viewButtons) {
      btn.classList.toggle('is-active', btn.dataset.view === name);
    }
  }

  function setReadout(m) {
    document.getElementById('m-size').textContent =
      `${num(m.width)} × ${num(m.depth)} × ${num(m.height)} m`;
    document.getElementById('m-area').textContent = `${num(m.area)} m²`;
    document.getElementById('m-vol').textContent = `${num(m.volume)} m³`;
    document.getElementById('m-spec').textContent =
      `rangka holo ${m.frameMm}×${m.frameMm} · hitam doff / sage doff · kasir · bar · dapur · PPOB tosca-putih-oranye berlogo BSI · atap galvalum`;
  }

  /** Daftar kode sisi (S1..S6) supaya mudah dipakai saat minta perubahan. */
  function setSides(sides) {
    sidesEl.replaceChildren();

    const title = document.createElement('p');
    title.className = 'sides-title';
    title.textContent = 'Kode sisi';
    sidesEl.append(title);

    for (const side of sides) {
      const row = document.createElement('div');
      row.className = 'side-row';

      const code = document.createElement('b');
      code.className = 'side-code';
      code.textContent = side.code;

      const name = document.createElement('span');
      name.className = 'side-name';
      name.textContent = side.name;

      const len = document.createElement('i');
      len.className = 'side-len';
      len.textContent = `${num(side.length)} m`;

      row.append(code, name, len);
      sidesEl.append(row);
    }
  }

  function syncParams(p) {
    for (const [key, entry] of inputs) {
      entry.input.value = String(p[key]);
      entry.value.textContent = `${num(p[key], entry.def.digits)} m`;
    }
  }

  /** Dipakai saat keadaan panel dibaca dari tautan yang dibagikan. */
  function setPanelHidden(hidden) {
    panelHidden = hidden;
    syncPanel();
  }

  return {
    setReadout,
    setSides,
    setViewActive,
    setPanelHidden,
    syncParams,
    isRoofVisible: () => roofVisible,
    isLocked: () => locked,
  };
}
