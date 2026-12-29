/**
 * Lokasi kios di OpenStreetMap.
 *
 * Data diambil dari OSM way 1598481534 (amenity=cafe, name=CoffeHub,
 * building=yes) di Jalan Universitas Malikussaleh, Reuleut Timu, Muara Batu,
 * Aceh Utara. Koordinat dan tautan peta memakai data OSM tersebut langsung.
 */
export const LOCATION = {
  name: 'CoffeHub',
  street: 'Jalan Universitas Malikussaleh',
  area: 'Reuleut Timu, Muara Batu, Aceh Utara, Aceh 23442',
  lat: 5.2357348,
  lon: 96.9875894,
  phone: '+62 856-5602-3503',
  osmWay: 1598481534,
  osmUrl: 'https://www.openstreetmap.org/way/1598481534',
  directionsUrl: 'https://www.openstreetmap.org/directions?to=5.2357348%2C96.9875894',
  tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
};

export const LOCATION_LINE = `${LOCATION.street}, ${LOCATION.area}`;
