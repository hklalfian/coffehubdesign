# CoffeHub — Preview 3D

Situs preview 3D kios kopi kontainer CoffeHub (denah L). Dibuat dengan Vite dan
three.js. Semua aset digambar prosedural di dalam aplikasi.

- Live: <https://coffehubdesign.vercel.app>
- Skala: 1 unit = 1 m
- Target: 60 fps, tekstur maksimal 2K

## Menjalankan

```bash
npm install
npm run dev      # http://127.0.0.1:3000
npm run build    # hasil di dist/
npm run preview  # cek hasil build
```

## Isi folder `src/`

| Berkas | Tugas |
| --- | --- |
| `main.js` | Merangkai scene, parameter, animasi, dan tombol panel |
| `pipeline.js` | Renderer, bloom, SMAA, grading (warna film) |
| `environment.js` | Langit, lampu, waktu (pagi/siang/senja/malam), papan hologram |
| `materials.js` | Semua material dan tekstur canvas |
| `geometry.js` | Bangunan kontainer: dinding, atap, bukaan bar, papan nama |
| `solar.js`, `lightning.js` | Panel surya dan penangkal petir |
| `sign.js` | Papan nama huruf timbul (muka + pelat punggung + halo) |
| `landscape.js` | Pohon tetap, semak, rumput, jalan, parit + pipa, dan pengecekan tabrakan |
| `tree.js` | Pembuat pohon/semak EZ-Tree |
| `seating.js` | Meja lipat + kursi Kermit (22 pair) |
| `stringlights.js` | Tiang lampu tali + kabel lampu kuning di atas area duduk |
| `layout.js` | Susunan default semak |
| `interaction.js` | Seret objek, simpan posisi, kamera WASD |
| `tour.js`, `hotspots.js` | Tur sinematik dan titik info |
| `ui.js`, `style.css` | Panel, tombol, dan tampilan |
| `export.js`, `sheet.js` | Unduh gambar dan lembar PDF |
| `urlstate.js` | Keadaan tampilan di alamat halaman |
| `location.js` | Ambil alamat, telepon, dan koordinat kios dari API Nominatim OpenStreetMap (cadangan lokal di berkas yang sama) |
| `map.js` | Panel &ldquo;Peta lokasi&rdquo; dengan Leaflet + ubin OpenStreetMap |

Koordinat pasti dari pemilik kios dapat diisi di `EXACT_COORDINATES` pada
`src/location.js`. Bila diisi `{ lat, lon }`, nilai itu menimpa titik tengah
dari OSM untuk pin peta dan tautan petunjuk arah.

## Aturan yang dipakai

- Pohon dipatok di `TREE_LAYOUT` (`landscape.js`) dan tidak bisa digeser.
- Semak dan meja+kursi bisa digeser. Posisinya disimpan di `localStorage`
  (kunci `coffehub.posisi.v4`).
- Susunan default ada di `layout.js` (semak) dan `seating.js` (meja).
- Dinding beton rendah 65 cm di halaman depan dibangun dari `GARDEN_WALL`
  (`landscape.js`): dari pohon di samping kios ke pohon sebelah kirinya,
  sejajar jalan, dan ujungnya berjarak 1 m dari tiap batang pohon.
- Geometri dibangun ulang hanya saat palet atau atap berubah; pergeseran objek
  tidak membangun ulang model.

## Deploy

Push ke `master` di <https://github.com/hklalfian/coffehubdesign>. Vercel
membangun otomatis dari repositori itu.

## Kredit

Lihat [CREDITS.md](CREDITS.md).
