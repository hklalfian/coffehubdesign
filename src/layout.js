/**
 * Susunan default hasil penataan manual di preview.
 *
 * Dipakai saat browser belum punya posisi tersimpan (localStorage kosong),
 * misalnya saat pertama kali membuka situs hasil deploy. Posisi hasil
 * drag-and-drop pemakai tetap menang dan disimpan di localStorage.
 *
 * Urutan array mengikuti urutan pembuatan objek:
 * - trees: TREE_LAYOUT di landscape.js (20 pohon)
 * - bushes: semak yang dibuat createLandscape (12 semak)
 * - pairs: PAIRS di seating.js (22 pair meja+kursi)
 *
 * Meja disusun dua blok lurus supaya rapi:
 * - halaman depan (sisi S6): 2 kolom × 3 baris = 6 set
 * - sisi belakang/kanan: 4 kolom × 4 baris = 16 set
 * Jarak antar kolom 2,5–3,3 m, antar baris 2,7 m; tidak ada yang bertumpuk
 * dan tidak ada yang masuk ke kontainer.
 */
export const DEFAULT_LAYOUT = {
  trees: [
    { x: -14.7, z: 18.6, r: 5.62 },
    { x: -10.5, z: 18.6, r: 3.05 },
    { x: -6.3, z: 18.6, r: 3.72 },
    { x: -2.1, z: 18.6, r: 1.73 },
    { x: 2.1, z: 18.6, r: 4.02 },
    { x: 6.3, z: 18.6, r: 4 },
    { x: 10.5, z: 18.6, r: 2.04 },
    { x: 14.7, z: 18.6, r: 1.19 },
    { x: -10.516, z: -13.546, r: 4.78 },
    { x: -5.781, z: -12.8, r: 1.25 },
    { x: -2.406, z: -13.385, r: 0.1 },
    { x: 2.1, z: -13.5, r: 4.04 },
    { x: 6.3, z: -13.5, r: 2.12 },
    { x: 10.403, z: -13.685, r: 1.01 },
    { x: 7.953, z: 2.071, r: 0.73 },
    { x: 16.367, z: -13.961, r: 2.2 },
    { x: 21.13, z: 1.813, r: 1.86 },
    { x: 15.6, z: 1.8, r: 2.9 },
    { x: -8.133, z: 1.113, r: 0.31 },
    { x: -0.528, z: 1.376, r: 3.76 },
  ],
  bushes: [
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
  ],
  pairs: [
    // halaman depan (sisi S6): 2 kolom × 3 baris
    { x: -7.4, z: -3.0, r: 0.06 },
    { x: -4.9, z: -3.0, r: -0.05 },
    { x: -7.4, z: -5.7, r: -0.03 },
    { x: -4.9, z: -5.7, r: 0.07 },
    { x: -7.4, z: -8.4, r: 0.04 },
    { x: -4.9, z: -8.4, r: -0.06 },
    // sisi belakang/kanan: 4 kolom × 4 baris
    { x: 4.9, z: -1.7, r: 0.08 },
    { x: 8.2, z: -1.7, r: -0.06 },
    { x: 11.5, z: -1.7, r: 0.05 },
    { x: 14.8, z: -1.7, r: -0.07 },
    { x: 4.9, z: -4.4, r: -0.09 },
    { x: 8.2, z: -4.4, r: 0.04 },
    { x: 11.5, z: -4.4, r: -0.03 },
    { x: 14.8, z: -4.4, r: 0.06 },
    { x: 4.9, z: -7.1, r: 0.05 },
    { x: 8.2, z: -7.1, r: -0.08 },
    { x: 11.5, z: -7.1, r: 0.09 },
    { x: 14.8, z: -7.1, r: -0.04 },
    { x: 4.9, z: -9.8, r: -0.06 },
    { x: 8.2, z: -9.8, r: 0.07 },
    { x: 11.5, z: -9.8, r: -0.05 },
    { x: 14.8, z: -9.8, r: 0.03 },
  ],
};
