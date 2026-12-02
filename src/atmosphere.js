import * as THREE from 'three';

/**
 * Atmosfer hidup: pendar matahari/bulan, debu halus yang melayang di cahaya
 * senja, kunang-kunang saat malam, dan sorot lampu dari bawah tajuk pohon.
 * Semua partikel memakai shader kecil (satu draw call per lapisan) dan
 * mengikuti nilai campuran siang/malam dari environment.js.
 */

function radialCanvas(size = 128, core = 'rgba(255,255,255,1)', mid = 'rgba(255,244,222,0.34)') {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, core);
  g.addColorStop(0.16, mid);
  g.addColorStop(0.45, 'rgba(255,238,210,0.09)');
  g.addColorStop(1, 'rgba(255,230,200,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const PARTICLE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform float uPixelRatio;
  attribute float aSeed;
  attribute float aSize;
  attribute float aAmp;
  attribute float aSpeed;
  varying float vFade;

  void main() {
    vec3 p = position;
    p.x += sin(uTime * aSpeed + aSeed) * aAmp;
    p.z += cos(uTime * aSpeed * 0.82 + aSeed * 1.7) * aAmp;
    p.y += sin(uTime * aSpeed * 0.55 + aSeed * 2.31) * aAmp * 0.65;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float depth = clamp(24.0 / max(0.001, -mv.z), 0.35, 2.6);
    gl_PointSize = aSize * uPixelRatio * depth;

    // debu memudar saat malam, kunang-kunang justru menyala & berkedip
    float twinkle = 0.55 + 0.45 * sin(uTime * (0.6 + aSpeed * 0.8) + aSeed * 5.1);
    vFade = mix(twinkle, 0.0, uNight);
  }
`;

const DUST_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vFade;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    float a = smoothstep(0.5, 0.06, d);
    gl_FragColor = vec4(uColor, a * vFade * 0.42);
  }
`;

const FIREFLY_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform float uPixelRatio;
  attribute float aSeed;
  attribute float aSize;
  attribute float aAmp;
  attribute float aSpeed;
  varying float vFade;

  void main() {
    vec3 p = position;
    p.x += sin(uTime * aSpeed + aSeed) * aAmp;
    p.z += cos(uTime * aSpeed * 0.7 + aSeed * 1.4) * aAmp;
    p.y += sin(uTime * aSpeed * 0.9 + aSeed * 2.2) * aAmp * 0.55;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float depth = clamp(26.0 / max(0.001, -mv.z), 0.4, 2.2);
    gl_PointSize = aSize * uPixelRatio * depth;

    float blink = sin(uTime * (0.7 + aSpeed * 1.4) + aSeed * 6.2831);
    vFade = uNight * smoothstep(-0.05, 0.7, blink);
  }
`;

const FIREFLY_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vFade;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    float core = smoothstep(0.5, 0.0, d);
    float halo = smoothstep(0.5, 0.12, d) * 0.5;
    gl_FragColor = vec4(uColor, (core + halo) * vFade);
  }
`;

function makeParticles({ count, geometry, material, region, size, amp, speed, name }) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const amps = new Float32Array(count);
  const speeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const p = region(i);
    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;
    seeds[i] = Math.random() * Math.PI * 2;
    sizes[i] = size[0] + Math.random() * (size[1] - size[0]);
    amps[i] = amp[0] + Math.random() * (amp[1] - amp[0]);
    speeds[i] = speed[0] + Math.random() * (speed[1] - speed[0]);
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aAmp', new THREE.BufferAttribute(amps, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.computeBoundingSphere();

  const points = new THREE.Points(geometry, material);
  points.name = name;
  points.frustumCulled = false;
  return points;
}

export function createAtmosphere(scene, { center = new THREE.Vector3(), sunDir, trees = [] } = {}) {
  const group = new THREE.Group();
  group.name = 'atmosphere';
  scene.add(group);

  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  const glowTex = radialCanvas(192, 'rgba(255,255,255,1)', 'rgba(255,240,214,0.5)');

  /* --- pendar matahari & bulan di langit --- */
  const sunGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffd6a0,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  sunGlow.position.copy(sunDir).multiplyScalar(300).add(new THREE.Vector3(center.x, 0, center.z));
  sunGlow.scale.setScalar(78);
  sunGlow.name = 'sun-glow';
  group.add(sunGlow);

  const moonGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xa8c4f2,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  moonGlow.position.copy(sunGlow.position);
  moonGlow.scale.setScalar(44);
  moonGlow.name = 'moon-glow';
  group.add(moonGlow);

  /* --- debu halus di udara (siang/senja) --- */
  const dustMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uColor: { value: new THREE.Color(0xffe8c6) },
    },
    vertexShader: PARTICLE_VERT,
    fragmentShader: DUST_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const dust = makeParticles({
    count: 520,
    geometry: new THREE.BufferGeometry(),
    material: dustMat,
    name: 'dust',
    size: [1.1, 2.8],
    amp: [0.25, 1.1],
    speed: [0.12, 0.42],
    region: () => {
      const a = Math.random() * Math.PI * 2;
      const r = 2 + Math.pow(Math.random(), 0.65) * 20;
      return {
        x: center.x + Math.cos(a) * r,
        y: 0.25 + Math.pow(Math.random(), 0.8) * 7.5,
        z: center.z + Math.sin(a) * r,
      };
    },
  });
  group.add(dust);

  /* --- kunang-kunang di rumput (malam) --- */
  const fireflyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uColor: { value: new THREE.Color(0xffc978) },
    },
    vertexShader: FIREFLY_VERT,
    fragmentShader: FIREFLY_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const fireflies = makeParticles({
    count: 84,
    geometry: new THREE.BufferGeometry(),
    material: fireflyMat,
    name: 'fireflies',
    size: [7, 15],
    amp: [0.35, 1.4],
    speed: [0.14, 0.5],
    region: () => {
      const a = Math.random() * Math.PI * 2;
      const r = 5 + Math.pow(Math.random(), 0.6) * 16;
      return {
        x: center.x + Math.cos(a) * r,
        y: 0.25 + Math.random() * 1.5,
        z: center.z + Math.sin(a) * r,
      };
    },
  });
  group.add(fireflies);

  /* --- sorot lampu hangat dari bawah tajuk pohon depan (malam) --- */
  const uplights = [];
  for (const tree of trees.slice(-2)) {
    const spot = new THREE.SpotLight(0xffab63, 0, 13, Math.PI * 0.34, 0.78, 1.55);
    spot.position.set(0.35, 0.18, 0.35);
    spot.target.position.set(0, 4.6, 0);
    spot.name = 'tree-uplight';
    tree.add(spot, spot.target);
    uplights.push(spot);
  }

  let time = 0;
  let night = 0;
  const glowAnchor = new THREE.Vector3(center.x, 0, center.z);
  const glowPos = new THREE.Vector3();

  /** Ikuti arah matahari/bulan supaya pendar selalu di tempat yang benar. */
  function update(dt, blend = 0, dir = null) {
    time += dt;
    night = THREE.MathUtils.clamp(blend, 0, 1);

    if (dir) {
      glowPos.copy(dir).multiplyScalar(300).add(glowAnchor);
      sunGlow.position.copy(glowPos);
      moonGlow.position.copy(glowPos);
    }

    dustMat.uniforms.uTime.value = time;
    dustMat.uniforms.uNight.value = night;
    fireflyMat.uniforms.uTime.value = time;
    fireflyMat.uniforms.uNight.value = night;

    dust.visible = night < 0.985;
    fireflies.visible = night > 0.015;
    sunGlow.visible = night < 0.985;
    moonGlow.visible = night > 0.015;

    sunGlow.material.opacity = 0.5 * (1 - night);
    moonGlow.material.opacity = 0.55 * night;

    for (const light of uplights) light.intensity = 40 * night;
  }

  return { group, update };
}
