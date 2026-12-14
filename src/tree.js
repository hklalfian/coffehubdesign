import * as THREE from 'three';
// Impor dari sumber paket: build siap-pakai menanam semua tekstur bark/daun
// sebagai base64 (±4 MB di bundel). Lewat sumber, Vite mengeluarkan tekstur
// sebagai file terpisah yang di-cache browser dan hanya dimuat saat dipakai.
import { Tree, TreePreset } from 'ez-tree-src';

/**
 * Pohon prosedural EZ-Tree (MIT) menggantikan pohon lama, di posisi, skala,
 * rotasi, dan jumlah yang sama. Tiap pohon punya seed, spesies, tinggi, dan
 * warna daun berbeda supaya tidak kembar. Untuk performa, tajuk jauh diganti
 * kartu daun ber-instance (LOD), dan angin diurus shader EZ-Tree.
 */

const PRESETS = ['Oak Medium', 'Oak Medium', 'Oak Medium', 'Aspen Medium'];

/** Ambil preset EZ-Tree yang sudah tersalin, aman diubah per pohon. */
function presetOptions(name) {
  const src = TreePreset[name];
  return src ? structuredClone(src) : null;
}

function randomTint(rnd, cool = 0) {
  // hijau kekuningan sampai hijau tua, sedikit variasi antar pohon
  const c = new THREE.Color();
  c.setRGB(
    0.18 + rnd() * 0.12 - cool * 0.03,
    0.36 + rnd() * 0.16,
    0.1 + rnd() * 0.08,
  );
  return c.getHex();
}

/** Skala akar batang supaya pangkal menyatu dengan tanah. */
function sinkTrunk(tree, amount) {
  tree.position.y -= amount;
}

/**
 * Satu pohon ber-EZ-Tree + LOD (kartu daun saat jauh). Grupnya dipatok di
 * tempat (tidak bisa diseret). Ukuran luar tinggi & lebar tajuk dijaga sama
 * dengan pohon lama (tinggi 6,6–9,0 m kali spot.s).
 */
export function makeTreeGroup(mats, spot, rnd) {
  const g = new THREE.Group();
  g.position.set(spot.x, 0, spot.z);
  g.scale.setScalar(spot.s);
  g.rotation.y = spot.r;
  g.name = 'tree';
  // pohon dipatok di tempat: tidak ikut daftar objek yang bisa diseret
  g.userData.kind = 'tree';

  const targetH = 6.6 + rnd() * 2.4;
  const presetName = PRESETS[Math.floor(rnd() * PRESETS.length)];
  const options = presetOptions(presetName);

  options.seed = Math.floor(rnd() * 900000) + 1;
  options.leaves.tint = randomTint(rnd, presetName === 'Aspen Medium' ? 1 : 0);
  // lebih sedikit daun per titik, ukuran pas: tajuk rapat tapi tidak menelan kamera
  options.leaves.count = Math.max(8, Math.round(options.leaves.count * 0.55));
  options.leaves.size *= 0.8 + rnd() * 0.2;
  options.leaves.sizeVariance = 0.55 + rnd() * 0.25;
  options.bark.tint = 0xb8a084 + Math.floor(rnd() * 0x101010);
  options.branch.children[0] = Math.max(4, options.branch.children[0] + Math.round((rnd() - 0.5) * 2));
  // batang utama lebih tebal
  options.branch.radius[0] *= 1.45;
  options.branch.radius[1] *= 1.2;
  // percabangan lebih tegak dan mulai lebih tinggi, supaya tidak menabrak
  // kontainer di samping; tajuk di atas kontainer boleh tetap lebat
  options.branch.angle[1] = 38 + rnd() * 12;
  options.branch.angle[2] = 48 + rnd() * 10;
  options.branch.start[1] = 0.55 + rnd() * 0.1;
  options.branch.start[2] = 0.4 + rnd() * 0.1;
  options.branch.gnarliness[1] = 0.08 + rnd() * 0.09;

  const tree = new Tree();
  tree.options.copy(options);
  tree.generate();

  // normalisasi tinggi + batas lebar tajuk; akar sedikit masuk tanah
  tree.branchesMesh.geometry.computeBoundingBox();
  const box = tree.branchesMesh.geometry.boundingBox;
  const naturalH = Math.max(0.5, box.max.y - box.min.y);
  const naturalW = Math.max(
    0.5,
    Math.max(box.max.x - box.min.x, box.max.z - box.min.z),
  );
  // diameter tajuk dijaga 4,4–6,0 m supaya siluetnya sama dengan pohon lama
  const targetW = 4.4 + rnd() * 1.6;
  const k = Math.min(targetH / naturalH, targetW / (naturalW * 1.2));
  tree.scale.setScalar(k);
  sinkTrunk(tree, 0.06);

  tree.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.material) o.material.envMapIntensity = 1.15;
  });

  // translucency daun: sedikit cahaya hangat menembus tajuk saat matahari
  // berada di belakang pohon, supaya kanopi tidak jadi siluet pekat
  if (tree.leavesMesh && tree.leavesMesh.material) {
    const leaf = tree.leavesMesh.material;
    leaf.emissive = new THREE.Color(0x33461c);
    leaf.emissiveIntensity = 0.34;
    leaf.shininess = 14;
  }
  g.add(tree);

  // LOD jauh: batang tipis + gumpalan kartu daun (satu draw call)
  const crownH = targetH * 0.62;
  const crownR = Math.max(1.1, targetH * 0.31);
  const impostor = new THREE.Group();
  impostor.name = 'tree-lod';
  impostor.visible = false;

  const trunkGeo = new THREE.CylinderGeometry(0.065, 0.175, targetH * 0.46, 7);
  const trunk = new THREE.Mesh(trunkGeo, mats.bark);
  trunk.position.y = targetH * 0.23;
  trunk.castShadow = true;
  impostor.add(trunk);

  const cards = 150;
  const cardGeo = new THREE.PlaneGeometry(1, 1);
  const canopy = new THREE.InstancedMesh(cardGeo, mats.leafCard, cards);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < cards; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.pow(rnd(), 0.55) * crownR;
    const yy = targetH * 0.5 + Math.pow(rnd(), 0.7) * crownH;
    dummy.position.set(
      Math.cos(a) * rr,
      yy,
      Math.sin(a) * rr,
    );
    dummy.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
    const s = 0.34 + rnd() * 0.4;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    canopy.setMatrixAt(i, dummy.matrix);
    tint.setHex(options.leaves.tint).multiplyScalar(0.8 + rnd() * 0.5);
    canopy.setColorAt(i, tint);
  }
  canopy.instanceMatrix.needsUpdate = true;
  if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
  canopy.castShadow = true;
  impostor.add(canopy);
  g.add(impostor);

  g.userData.ezTree = tree;
  g.userData.lod = impostor;
  g.userData.crownRadius = crownR;
  return g;
}

/**
 * Semak hias ber-EZ-Tree di posisi & radius yang sama. Radius tajuk tetap
 * dipakai untuk perhitungan jarak aman ke meja/kursi.
 */
export function makeBushGroup(mats, x, z, radius, rnd) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rnd() * Math.PI * 2;
  g.name = 'bush';
  g.userData.kind = 'bush';
  g.userData.draggable = true; // semak tetap bisa digeser
  g.userData.radius = radius;

  const targetH = Math.max(0.5, radius * 0.95);
  const presetName = ['Bush 1', 'Bush 2', 'Bush 3'][Math.floor(rnd() * 3)];
  const options = presetOptions(presetName);

  options.seed = Math.floor(rnd() * 900000) + 7;
  options.leaves.tint = randomTint(rnd, 1);
  options.leaves.alphaTest = 0.42;

  const bush = new Tree();
  bush.options.copy(options);
  bush.generate();

  bush.branchesMesh.geometry.computeBoundingBox();
  const box = bush.branchesMesh.geometry.boundingBox;
  const naturalH = Math.max(0.4, box.max.y - box.min.y);
  bush.scale.setScalar(targetH / naturalH);
  bush.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
  });
  g.add(bush);

  g.userData.ezTree = bush;
  return g;
}
