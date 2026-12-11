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
 * Nilai di bawah ini disalin dari posisi terakhir hasil penataan manual.
 * Jarak antar pair terdekat 2,2 m, jadi tidak ada meja yang bertumpuk.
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
    { x: -7.767, z: -1.681, r: 0.06 },
    { x: -4.745, z: -1.788, r: -0.04 },
    { x: -4.9, z: -4.2, r: 0.09 },
    { x: -8.061, z: -4.108, r: -0.02 },
    { x: 4.919, z: -1.773, r: 0.12 },
    { x: 4.884, z: -4.713, r: -0.08 },
    { x: 11.617, z: -1.665, r: 0.05 },
    { x: 8.21, z: -1.874, r: -0.1 },
    { x: 8.15, z: -4.623, r: 0.07 },
    { x: 11.816, z: -4.722, r: -0.05 },
    { x: -4.9, z: -6.9, r: 0.05 },
    { x: -8.02, z: -6.727, r: -0.06 },
    { x: -4.9, z: -9.6, r: 0.08 },
    { x: -8.061, z: -9.385, r: -0.03 },
    { x: 11.771, z: -9.729, r: 0.06 },
    { x: 1.251, z: -9.487, r: -0.07 },
    { x: 11.657, z: -7.304, r: 0.04 },
    { x: 8.249, z: -7.255, r: -0.09 },
    { x: 4.877, z: -7.323, r: 0.1 },
    { x: -1.751, z: -9.684, r: -0.05 },
    { x: 4.877, z: -9.676, r: 0.03 },
    { x: 8.29, z: -9.753, r: 0.07 },
  ],
};
