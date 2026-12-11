/**
 * Lembar spesifikasi untuk dicetak / disimpan sebagai PDF.
 *
 * Lembar ini hanya terlihat saat mencetak (lihat aturan @media print di
 * style.css). Isinya diambil dari model yang sedang tampil supaya angkanya
 * selalu sama dengan preview.
 */

const num = (v, digits = 2) => v.toFixed(digits).replace('.', ',');

const TIME_LABEL = { pagi: 'Pagi', siang: 'Siang', senja: 'Senja', malam: 'Malam' };

export function fillSheet({ image, metrics, sides, spec, time, url }) {
  document.getElementById('sheet-shot').src = image;

  const facts = document.getElementById('sheet-facts');
  const rows = [
    ['Ukuran luar', `${num(metrics.width)} × ${num(metrics.depth)} × ${num(metrics.height)} m`],
    ['Luas lantai', `${num(metrics.area)} m²`],
    ['Volume ruang', `${num(metrics.volume)} m³`],
    ['Rangka', `holo ${metrics.frameMm}×${metrics.frameMm} mm`],
    ['Tebal dinding', `${metrics.wallMm} mm`],
    ['Waktu tampilan', TIME_LABEL[time] ?? time],
  ];

  facts.replaceChildren(
    ...rows.map(([key, value]) => {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = key;
      const dd = document.createElement('dd');
      dd.textContent = value;
      row.append(dt, dd);
      return row;
    }),
  );

  document.getElementById('sheet-sides').replaceChildren(
    ...sides.map((side) => {
      const tr = document.createElement('tr');
      const code = document.createElement('td');
      code.textContent = side.code;
      const name = document.createElement('td');
      name.textContent = side.name;
      const len = document.createElement('td');
      len.textContent = `${num(side.length)} m`;
      tr.append(code, name, len);
      return tr;
    }),
  );

  document.getElementById('sheet-note').textContent = `Material dan finishing: ${spec}`;

  const printed = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  document.getElementById('sheet-foot').textContent =
    `Dicetak ${printed} · ${url || window.location.href}`;
}
