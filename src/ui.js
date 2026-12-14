export function num(value, digits = 2) {
  return value.toFixed(digits).replace('.', ',');
}

/**
 * Panel kontrol: tombol sudut pandang, readout, kode sisi, toggle atap.
 * Ukuran kontainer sudah dipatok, jadi tidak ada slider ukuran di sini.
 * Modul ini hanya mengurus DOM & event; pembangunan model ada di geometry.js.
 */
export function createUI({ onView, onRoofToggle, onTime, onLock, onSave, onPalette }) {
  const sidesEl = document.getElementById('sides');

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

  // pilihan palet warna kios (PPOB tetap punya warna sendiri)
  const paletteButtons = Array.from(document.querySelectorAll('.palette-btn'));
  for (const btn of paletteButtons) {
    btn.addEventListener('click', () => {
      for (const other of paletteButtons) other.classList.toggle('is-active', other === btn);
      if (onPalette) onPalette(btn.dataset.palette);
    });
  }

  // kunci posisi semak & pair meja supaya tidak tergeser tanpa sengaja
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
      `rangka holo ${m.frameMm}×${m.frameMm} · dinding cat doff · kasir · bar · dapur · PPOB berlogo BSI · atap galvalum + panel surya + penangkal petir`;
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

  /** Dipakai saat keadaan panel dibaca dari tautan yang dibagikan. */
  function setPanelHidden(hidden) {
    panelHidden = hidden;
    syncPanel();
  }

  /** Tandai palet aktif (dipakai saat palet datang dari tautan). */
  function setPalette(key) {
    for (const btn of paletteButtons) {
      btn.classList.toggle('is-active', btn.dataset.palette === key);
    }
  }

  return {
    setReadout,
    setPalette,
    setSides,
    setViewActive,
    setPanelHidden,
    isRoofVisible: () => roofVisible,
    isLocked: () => locked,
  };
}
