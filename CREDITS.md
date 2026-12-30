# Kredit & Sumber Aset

Semua aset di `src/` dibuat secara **prosedural** di dalam aplikasi (canvas
texture, geometri, dan shader sendiri), kecuali pohon/semak yang memakai
library EZ-Tree beserta tekstur bawaan paketnya. Tidak ada tekstur atau model
yang diunduh dari internet, jadi tidak ada lisensi aset eksternal yang perlu
dipatuhi selain lisensi library di bawah.

## Library

| Paket | Versi | Lisensi | Dipakai untuk |
| --- | --- | --- | --- |
| [three.js](https://threejs.org) | ^0.180.0 | MIT | Renderer, post-processing pass (bloom, SMAA, output), kontrol orbit, pemuatan tekstur. |
| [Leaflet](https://leafletjs.com) | ^1.9.4 | BSD-2-Clause | Peta lokasi interaktif di panel &ldquo;Peta lokasi&rdquo;. |
| [@dgreenheck/ez-tree](https://github.com/dgreenheck/ez-tree) | ^1.1.0 | MIT | Pohon & semak prosedural (batang meruncing, cabang, daun, angin) beserta tekstur kulit kayu & daun 1K di dalam paket. |
| [Vite](https://vite.dev) | ^7.0.0 | MIT | Dev server & build. |

## Aset & tekstur

- Tekstur aspal, paving, beton, seng bergelombang (albedo/normal/roughness),
  kayu deck, rumput, tanah, dan kulit kayu kontainer: dibuat prosedural lewat
  canvas di `src/materials.js`.
- Kulit kayu & daun pohon/semak: tekstur 1K bawaan paket EZ-Tree (MIT),
  dimuat oleh `@dgreenheck/ez-tree`.
- Langit/HDRI: dibuat prosedural sebagai peta equirectangular di
  `src/environment.js`, lalu diubah menjadi environment map (PMREM) oleh
  three.js. Tidak ada file HDRI eksternal.
- Partikel atmosfer (debu dan pendar matahari/bulan): shader sendiri di
  `src/atmosphere.js`.
- Logo Bank Syariah Indonesia (`src/assets/bsi-logo.svg`) dipasang sebagai
  hiasan area PPOB atas permintaan pemilik proyek. Logo dan merek tersebut
  milik PT Bank Syariah Indonesia Tbk. dan bukan aset berlisensi bebas.
- Grading foto (split-tone, chromatic aberration, vignette, grain): shader
  sendiri di `src/pipeline.js`.
- Peta lokasi memuat ubin peta dari server OpenStreetMap
  (`tile.openstreetmap.org`) dan data objek CoffeHub dari OSM way
  `1598481534` (&copy; kontributor OpenStreetMap, ODbL). Peta dan data lokasi
  terbaru (API Nominatim `nominatim.openstreetmap.org`) hanya dimuat saat
  panel &ldquo;Peta lokasi&rdquo; dibuka.

## Catatan performa

- Payload pohon: 20 pohon (`TREE_LAYOUT`) dan 12 semak (`makeBushGroup`) dengan
  LOD kartu daun di atas 26 m, serta 6.400 rumpun rumput ber-instance yang
  bergoyang lewat shader.
- AO layar-penuh dari N8AO/SSAO/GTAO Three tidak dipakai karena menghasilkan
  frame hitam total pada setup composer proyek ini; kedalaman bentuk tetap
  dibantu bayangan lembut PCF, `envMapIntensity`, dan grading.
- Struktur: `main.js` hanya mengorkestrasi scene; renderer + rantai pass ada di
  `src/pipeline.js`, drag/simpan posisi dan kontrol kamera di
  `src/interaction.js`. Vite memecah bundel menjadi `vendor-three` dan
  `vendor-eztree`, dan tekstur EZ-Tree dimuat sebagai file terpisah (hanya Oak/
  Aspen yang dipakai yang benar-benar diunduh).
- Shadow map diperbarui 30 kali/detik (dedaunan bergoyang tetap terlihat
  hidup), rasio piksel dibatasi 1,75, dan 6.400 helai rumput tetap satu draw
  call.
