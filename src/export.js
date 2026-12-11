/**
 * Ekspor gambar resolusi tinggi dari scene yang sedang tampil.
 *
 * Composer dirender sekali pada ukuran besar, piksel dibaca langsung dari
 * kanvas, lalu semuanya dikembalikan ke ukuran layar. Semua langkah berjalan
 * dalam satu tugas, jadi layar tidak berkedip.
 */

export function createExporter({ renderer, composer, camera }) {
  function capture({ width = 2560, type = 'image/png', quality = 0.92 } = {}) {
    const prev = {
      ratio: renderer.getPixelRatio(),
      w: window.innerWidth,
      h: window.innerHeight,
      aspect: camera.aspect,
    };

    const height = Math.max(1, Math.round(width * (prev.h / prev.w)));

    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(1);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    composer.render();

    const data =
      type === 'image/jpeg'
        ? renderer.domElement.toDataURL(type, quality)
        : renderer.domElement.toDataURL(type);

    renderer.setPixelRatio(prev.ratio);
    renderer.setSize(prev.w, prev.h, false);
    composer.setPixelRatio(prev.ratio);
    composer.setSize(prev.w, prev.h);
    camera.aspect = prev.aspect;
    camera.updateProjectionMatrix();
    composer.render();

    return { data, width, height };
  }

  return { capture };
}

export function downloadDataUrl(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
}
