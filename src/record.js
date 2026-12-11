/**
 * Rekam tur sinematik langsung dari kanvas 3D menjadi berkas video.
 *
 * Hanya piksel kanvas yang direkam. HUD, panel, dan teks tur tidak ikut, jadi
 * hasilnya bersih tanpa alat bantu layar. Format mp4 dicoba dulu (siap unggah
 * ke media sosial), lalu webm bila peramban tidak mendukung.
 */

const CANDIDATES = [
  ['video/mp4;codecs=avc1.42E01E', 'mp4'],
  ['video/webm;codecs=vp9', 'webm'],
  ['video/webm;codecs=vp8', 'webm'],
  ['video/webm', 'webm'],
];

export function createRecorder({ canvas, fps = 30, bitrate = 10_000_000, onTick, onDone } = {}) {
  const supported =
    typeof window.MediaRecorder === 'function' && typeof canvas?.captureStream === 'function';

  let recorder = null;
  let stream = null;
  let chunks = [];
  let startedAt = 0;
  let ticker = null;

  function pickType() {
    for (const [type, ext] of CANDIDATES) {
      if (window.MediaRecorder.isTypeSupported?.(type)) return { type, ext };
    }
    return null;
  }

  function stamp() {
    return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  }

  function save(blob, ext) {
    const name = `coffehub-tur-${stamp()}.${ext}`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    // beri waktu peramban memulai unduhan sebelum alamat dibuang
    window.setTimeout(() => URL.revokeObjectURL(url), 8000);
    return name;
  }

  function release() {
    window.clearInterval(ticker);
    ticker = null;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    recorder = null;
  }

  function start() {
    if (!supported || recorder) return false;
    const picked = pickType();
    if (!picked) return false;

    try {
      stream = canvas.captureStream(fps);
      recorder = new MediaRecorder(stream, {
        mimeType: picked.type,
        videoBitsPerSecond: bitrate,
      });
    } catch {
      release();
      return false;
    }

    chunks = [];
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data?.size) chunks.push(event.data);
    });
    recorder.addEventListener('stop', () => {
      const seconds = (performance.now() - startedAt) / 1000;
      const type = picked.type.split(';')[0];
      const blob = new Blob(chunks, { type });
      chunks = [];
      release();
      if (!blob.size) {
        onDone?.({ name: null, seconds });
        return;
      }
      onDone?.({ name: save(blob, picked.ext), seconds });
    });

    startedAt = performance.now();
    recorder.start(500);
    onTick?.(0);
    ticker = window.setInterval(() => {
      onTick?.(Math.floor((performance.now() - startedAt) / 1000));
    }, 500);
    return true;
  }

  function stop() {
    if (!recorder) return;
    if (recorder.state !== 'inactive') recorder.stop();
  }

  return {
    start,
    stop,
    supported,
    get isRecording() {
      return Boolean(recorder);
    },
  };
}
