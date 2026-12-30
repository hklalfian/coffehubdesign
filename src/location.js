/**
 * Lokasi kios di OpenStreetMap.
 *
 * Data dasar berasal dari OSM way 1598481534 (amenity=cafe, name=CoffeHub,
 * building=yes) di Jalan Universitas Malikussaleh, Reuleut Timu, Muara Batu,
 * Aceh Utara. Saat peta dibuka, alamat, telepon, dan titik tengah bangunan
 * diambil ulang dari API Nominatim OpenStreetMap supaya mengikuti data OSM
 * terbaru. Nilai di bawah dipakai sebagai cadangan bila jaringan gagal.
 */

export const OSM_WAY_ID = 1598481534;

/** Koordinat pasti dari pemilik kios (opsional). Isi { lat, lon } untuk
 *  menimpa titik tengah OSM pada pin peta dan tautan arah.
 *  Sumber: tautan Google Maps https://maps.app.goo.gl/91E9fGo7gG9TXY4LA */
export const EXACT_COORDINATES = { lat: 5.235693, lon: 96.987747 };

export const LOCATION = {
  name: 'CoffeHub',
  street: 'Jalan Universitas Malikussaleh',
  area: 'Reuleut Timu, Muara Batu, Aceh Utara, Aceh 23442',
  lat: 5.2357348,
  lon: 96.9875894,
  phone: '+62 856-5602-3503',
};

export const LOCATION_LINE = `${LOCATION.street}, ${LOCATION.area}`;

export const MAP_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';

export function osmUrl(lat, lon) {
  return {
    way: `https://www.openstreetmap.org/way/${OSM_WAY_ID}`,
    directions: `https://www.openstreetmap.org/directions?to=${lat}%2C${lon}`,
  };
}

function formatPhone(raw) {
  const digits = String(raw ?? '').replace(/[^\d+]/g, '');
  const match = digits.match(/^\+62(\d{3})(\d{4})(\d+)$/);
  return match ? `+62 ${match[1]}-${match[2]}-${match[3]}` : digits;
}

function fromAddress(address = {}) {
  const street = address.road || LOCATION.street;
  const area =
    [
      address.village || address.suburb || address.town || address.city,
      address.municipality,
      address.county,
      address.state,
      address.postcode,
    ]
      .filter(Boolean)
      .join(', ') || LOCATION.area;
  return { street, area };
}

/**
 * Ambil data lokasi terbaru dari Nominatim (API OpenStreetMap).
 * Mengembalikan objek dengan bentuk yang sama seperti LOCATION plus
 * `line`, `osmUrl`, dan `directionsUrl`; melempar galat bila gagal.
 */
export async function fetchOsmLocation() {
  const endpoint =
    `https://nominatim.openstreetmap.org/lookup?osm_ids=W${OSM_WAY_ID}` +
    '&format=json&addressdetails=1&extratags=1&accept-language=id';
  const response = await fetch(endpoint, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Nominatim ${response.status}`);
  const [hit] = await response.json();
  if (!hit || hit.osm_type !== 'way') throw new Error('OSM way tidak ditemukan');

  const lat = Number(hit.lat);
  const lon = Number(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error('Koordinat OSM tidak valid');

  const { street, area } = fromAddress(hit.address);
  const phone = formatPhone(hit.extratags?.phone) || LOCATION.phone;
  const point = EXACT_COORDINATES ?? { lat, lon };
  const links = osmUrl(point.lat, point.lon);

  return {
    name: hit.name || LOCATION.name,
    street,
    area,
    lat: point.lat,
    lon: point.lon,
    phone,
    line: `${street}, ${area}`,
    osmUrl: links.way,
    directionsUrl: links.directions,
  };
}

/** Data awal tanpa jaringan (cadangan + koordinat pasti bila diisi). */
export function defaultLocation() {
  const point = EXACT_COORDINATES ?? LOCATION;
  const links = osmUrl(point.lat, point.lon);
  return {
    ...LOCATION,
    lat: point.lat,
    lon: point.lon,
    line: LOCATION_LINE,
    osmUrl: links.way,
    directionsUrl: links.directions,
  };
}
