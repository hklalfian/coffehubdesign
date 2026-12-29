import 'leaflet/dist/leaflet.css';
import { LOCATION, LOCATION_LINE } from './location.js';

/**
 * Panel peta lokasi kios dengan ubin OpenStreetMap.
 *
 * Leaflet diimpor saat peta pertama kali dibuka supaya bundel awal tidak
 * membesar. Semua teks alamat, penanda, dan tautan berasal dari location.js.
 */
export function createMapPanel({ onOpen } = {}) {
  const panel = document.getElementById('map-panel');
  const canvas = document.getElementById('map-canvas');
  const toggle = document.getElementById('map-toggle');
  const closeBtn = document.getElementById('map-close');
  const addressEl = document.getElementById('map-address');
  const osmLink = document.getElementById('map-osm');
  const routeLink = document.getElementById('map-route');
  if (!panel || !canvas || !toggle) return { open: () => {}, close: () => {}, isOpen: () => false };

  addressEl.textContent = `${LOCATION.name} · ${LOCATION_LINE} · ${LOCATION.phone}`;
  osmLink.href = LOCATION.osmUrl;
  routeLink.href = LOCATION.directionsUrl;

  let map = null;
  let loading = null;
  let open = false;

  async function ensureMap() {
    if (map) return map;
    if (!loading) {
      loading = (async () => {
        const L = await import('leaflet');
        map = L.map(canvas, {
          center: [LOCATION.lat, LOCATION.lon],
          zoom: 17,
          minZoom: 4,
          maxZoom: 19,
          scrollWheelZoom: true,
        });
        L.tileLayer(LOCATION.tileUrl, {
          maxZoom: 19,
          attribution: LOCATION.attribution,
        }).addTo(map);

        // Pin sendiri supaya tidak bergantung pada gambar marker bawaan Leaflet.
        const pin = L.divIcon({
          className: 'map-pin',
          html: '<span></span>',
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          popupAnchor: [0, -14],
        });
        L.marker([LOCATION.lat, LOCATION.lon], { icon: pin, title: LOCATION.name })
          .addTo(map)
          .bindPopup(`<strong>${LOCATION.name}</strong><br>${LOCATION.street}<br>${LOCATION.area}`);
        return map;
      })();
    }
    return loading;
  }

  async function openPanel() {
    if (open) return;
    open = true;
    onOpen?.();
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    toggle.classList.add('is-off');
    toggle.setAttribute('aria-expanded', 'true');
    await ensureMap();
    // Ukuran panel baru terlihat setelah kelas is-open diterapkan.
    requestAnimationFrame(() => map?.invalidateSize());
  }

  function closePanel() {
    if (!open) return;
    open = false;
    panel.classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true');
    toggle.classList.remove('is-off');
    toggle.setAttribute('aria-expanded', 'false');
  }

  toggle.addEventListener('click', () => (open ? closePanel() : openPanel()));
  closeBtn?.addEventListener('click', closePanel);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && open) closePanel();
  });

  return { open: openPanel, close: closePanel, isOpen: () => open };
}
