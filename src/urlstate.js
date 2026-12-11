/**
 * Tautan yang bisa dibagikan.
 *
 * Keadaan tampilan (waktu, posisi kamera, panel, titik info) disimpan di query
 * string, jadi alamat halaman bisa dikirim ke orang lain dan tampilannya sama.
 * Semua nilai divalidasi dulu supaya tautan rusak tidak membuat scene error.
 */

const VALID_TIMES = ['pagi', 'siang', 'senja', 'malam'];
const VALID_VIEWS = ['perspective', 'front', 'side', 'back', 'top'];
const VALID_PALETTES = ['krem', 'hutan', 'terakota'];

export function readState() {
  const query = new URLSearchParams(window.location.search);
  const state = {};

  const time = query.get('time');
  if (VALID_TIMES.includes(time)) state.time = time;

  const view = query.get('view');
  if (VALID_VIEWS.includes(view)) state.view = view;

  const palette = query.get('palette');
  if (VALID_PALETTES.includes(palette)) state.palette = palette;

  if (query.get('panel') === '0') state.panelHidden = true;
  if (query.get('hotspots') === '0') state.hotspots = false;
  if (query.get('tour') === '1') state.autoplay = true;

  // cam = x,y,z,tx,ty,tz,fov
  const cam = query.get('cam');
  if (cam) {
    const n = cam.split(',').map(Number);
    if (n.length === 7 && n.every((v) => Number.isFinite(v)) && n[6] > 5 && n[6] < 120) {
      state.cam = { pos: n.slice(0, 3), target: n.slice(3, 6), fov: n[6] };
    }
  }

  return state;
}

export function stateToQuery(state) {
  const query = new URLSearchParams();
  if (state.time) query.set('time', state.time);
  if (state.view) query.set('view', state.view);
  if (state.cam) query.set('cam', state.cam);
  if (state.palette) query.set('palette', state.palette);
  if (state.panelHidden) query.set('panel', '0');
  if (state.hotspots === false) query.set('hotspots', '0');
  if (state.autoplay) query.set('tour', '1');
  return query.toString();
}

let lastUrl = '';

/** Tulis keadaan ke alamat tanpa menambah riwayat peramban. */
export function writeState(state) {
  const qs = stateToQuery(state);
  const url = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
  if (url === lastUrl) return;
  lastUrl = url;
  try {
    window.history.replaceState(null, '', url);
  } catch {
    /* alamat diblokir (mis. iframe): abaikan */
  }
}
