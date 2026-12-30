import 'leaflet/dist/leaflet.css';
import {
  MAP_ATTRIBUTION,
  MAP_TILE_URL,
  defaultLocation,
  fetchOsmLocation,
} from './location.js';

/**
 * Panel peta lokasi kios dengan ubin OpenStreetMap.
 *
 * Leaflet diimpor saat peta pertama kali dibuka supaya bundel awal tidak
 * membesar. Alamat, telepon, dan koordinat diambil dari API Nominatim OSM
 * saat panel dibuka, dengan data cadangan dari location.js bila jaringan
 * gagal.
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

  let location = defaultLocation();
  let map = null;
  let marker = null;
  let loading = null;
  let open = false;
  let fetchedAt = 0;

  function applyLocation(next) {
    location = next;
    addressEl.textContent = `${next.name} · ${next.line} · ${next.phone}`;
    osmLink.href = next.osmUrl;
    routeLink.href = next.directionsUrl;
    if (map && marker) {
      const point = [next.lat, next.lon];
      marker.setLatLng(point);
      marker.setPopupContent(
        `<strong>${next.name}</strong><br>${next.street}<br>${next.area}`,
      );
      map.setView(point, map.getZoom());
    }
  }

  function refreshLocation() {
    if (Date.now() - fetchedAt < 60_000) return Promise.resolve();
    return fetchOsmLocation()
      .then((next) => {
        fetchedAt = Date.now();
        applyLocation(next);
      })
      .catch(() => {
        // jaringan gagal: tetap tampilkan cadangan dari location.js
      });
  }

  async function ensureMap() {
    if (map) return map;
    if (!loading) {
      loading = (async () => {
        const L = await import('leaflet');
        applyLocation(location);
        map = L.map(canvas, {
          center: [location.lat, location.lon],
          zoom: 17,
          minZoom: 4,
          maxZoom: 19,
          scrollWheelZoom: true,
        });
        L.tileLayer(MAP_TILE_URL, {
          maxZoom: 19,
          attribution: MAP_ATTRIBUTION,
        }).addTo(map);

        // Pin sendiri supaya tidak bergantung pada gambar marker bawaan Leaflet.
        const pin = L.divIcon({
          className: 'map-pin',
          html: '<span></span>',
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          popupAnchor: [0, -14],
        });
        marker = L.marker([location.lat, location.lon], { icon: pin, title: location.name }).addTo(map);
        marker.bindPopup(
          `<strong>${location.name}</strong><br>${location.street}<br>${location.area}`,
        );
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
    await refreshLocation();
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

  return { open: openPanel, close: closePanel, isOpen: () => open, fetchLocation: refreshLocation };
}
