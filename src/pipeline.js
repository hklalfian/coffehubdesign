import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';

/**
 * Pipeline render: renderer + rantai post-processing (bloom, output, SMAA,
 * grading). Semua yang berhubungan dengan GPU dan ukuran layar dikumpulkan di
 * sini supaya main.js hanya mengurus scene dan interaksi.
 */

// 2x pixel ratio pada layar HiDPI menggandakan fill-rate tanpa perbedaan
// terlihat pada grain/vignette; 1,75 sudah tajam dan jauh lebih ringan.
const MAX_PIXEL_RATIO = 1.75;

// Grading sinematik: halation hangat, split-tone yang bergeser dari cahaya
// siang ke lampu malam, chromatic aberration tipis di tepi, kontras filmis,
// vignette, dan grain halus. uNight diisi dari campuran waktu.
const gradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uNight: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uNight;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 dir = vUv - 0.5;
      float d = length(dir);

      // aberasi kromatik hanya di tepi frame, makin terasa saat malam
      float ca = (0.0007 + 0.0013 * uNight) * smoothstep(0.18, 0.95, d);
      vec3 c;
      c.r = texture2D(tDiffuse, vUv + dir * ca).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv - dir * ca).b;

      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));

      // split-tone: siang = bayangan sejuk + sorot madu,
      // malam = bayangan biru-tinta + sorot amber lampu kios
      vec3 shadowDay = vec3(0.94, 0.975, 1.05);
      vec3 highDay = vec3(1.07, 1.005, 0.925);
      vec3 shadowNight = vec3(0.86, 0.94, 1.14);
      vec3 highNight = vec3(1.12, 0.99, 0.86);
      c *= mix(
        mix(shadowDay, shadowNight, uNight),
        mix(highDay, highNight, uNight),
        smoothstep(0.06, 0.84, l)
      );

      // saturasi: kaya saat senja, lebih tenang saat malam
      c = mix(vec3(l), c, mix(1.08, 0.92, uNight));

      // kontras filmis + toe lift tipis supaya malam tidak pekat
      c = clamp((c - 0.42) * mix(1.08, 1.13, uNight) + 0.42, 0.0, 1.0);
      c = c * (1.0 - 0.028 * uNight) + 0.014 * uNight * (1.0 - c);

      // vignette lembut mengarahkan mata ke kios
      c *= mix(mix(0.81, 0.68, uNight), 1.0, smoothstep(0.36, 1.02, d));

      // grain halus: hilangkan kesan render 3D yang terlalu bersih
      float g = hash(vUv * 1024.0 + fract(uTime) * 37.0) - 0.5;
      c += g * mix(0.010, 0.017, uNight);

      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

export function createPipeline({ container, scene, camera }) {
  const pixelRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  container.appendChild(renderer.domElement);

  // bloom tipis: hanya sumber terang (lampu, wordmark malam) yang mekar
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(pixelRatio);
  composer.addPass(new RenderPass(scene, camera));

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.28,
    0.6,
    0.94,
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  // SMAA menggantikan MSAA karena target composer tidak multi-sample
  composer.addPass(new SMAAPass());
  const gradePass = new ShaderPass(gradeShader);
  composer.addPass(gradePass);

  function setSize(width, height) {
    renderer.setSize(width, height);
    composer.setSize(width, height);
  }

  return { renderer, composer, bloomPass, gradePass, setSize };
}
