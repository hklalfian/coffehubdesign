/**
 * Susunan default semak hias.
 *
 * Dipakai saat browser belum punya posisi tersimpan (localStorage kosong),
 * misalnya saat pertama kali membuka situs hasil deploy. Posisi hasil
 * drag-and-drop pemakai tetap menang dan disimpan di localStorage.
 *
 * Urutan array mengikuti urutan pembuatan semak di `createLandscape`
 * (12 semak). Pohon tidak ada di sini karena posisinya dipatok di
 * `TREE_LAYOUT` (landscape.js), dan meja di `PAIRS` (seating.js).
 */
export const BUSH_LAYOUT = [
  { x: 5.023, z: 0.866, r: 0 },
  { x: 10.196, z: 1.317, r: 0 },
  { x: 8.488, z: 3.531, r: 0 },
  { x: 6.364, z: 5.019, r: 0 },
  { x: 13.038, z: 1.729, r: 0 },
  { x: 11.224, z: 3.797, r: 0 },
  { x: -7.484, z: 2.14, r: 0 },
  { x: -3.313, z: 1.072, r: 0 },
  { x: 1.303, z: 1.816, r: 0 },
  { x: -7.284, z: 5.209, r: 0 },
  { x: 3.16, z: 3.557, r: 0 },
  { x: 8.297, z: 5.887, r: 0 },
];
