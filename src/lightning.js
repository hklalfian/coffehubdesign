import * as THREE from 'three';

/**
 * Penangkal petir di sudut belakang kontainer.
 *
 * Tiang stainless setinggi ±3 m berdiri di luar dinding sudut, dijepit dua
 * braket ke tiang sudut. Ujung runcing tembaga, kabel turun di sepanjang
 * dinding, dan batang pentanahan masuk ke tanah. Tidak menyentuh panel surya.
 */
export function addLightningRod(model, mats) {
  const p = model.userData.params;
  if (!p) return null;

  const group = new THREE.Group();
  group.name = 'lightning-rod';

  const x = -0.02;
  const z = -(p.mainWidth + p.sideLength) - 0.12; // 0,12 m di luar dinding
  const baseY = 0.05;
  const topY = 3.35;

  // tiang utama, berdiri di atas pelat dasar
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.036, topY - baseY, 12),
    mats.machine,
  );
  mast.position.set(x, (baseY + topY) / 2, z);
  mast.castShadow = true;
  group.add(mast);

  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.18), mats.holo);
  basePlate.position.set(x, 0.015, z);
  basePlate.castShadow = true;
  group.add(basePlate);

  // ujung runcing tembaga
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.3, 12), mats.copper);
  tip.position.set(x, topY + 0.15, z);
  tip.castShadow = true;
  group.add(tip);

  // dua braket ke tiang sudut kontainer
  for (const y of [1.5, 1.95]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.16), mats.holo);
    arm.position.set(x, y, z + 0.08);
    arm.castShadow = true;
    group.add(arm);

    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.02), mats.holo);
    plate.position.set(x, y, z + 0.17);
    group.add(plate);
  }

  // klem uji di tiang
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.055), mats.copper);
  clamp.position.set(x, 0.55, z);
  group.add(clamp);

  // batang pentanahan yang masuk ke tanah
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.55, 10), mats.copper);
  rod.position.set(x, -0.12, z);
  group.add(rod);

  model.add(group);
  return group;
}
