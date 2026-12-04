import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Sumber EZ-Tree diimpor langsung supaya teksturnya jadi file terpisah
// (build siap-pakainya menanam ±4 MB base64 di bundel).
const ezTreeSource = fileURLToPath(
  new URL('./node_modules/@dgreenheck/ez-tree/src/lib/index.js', import.meta.url),
);

export default defineConfig({
  base: './',
  resolve: {
    alias: { 'ez-tree-src': ezTreeSource },
  },
  server: {
    host: '127.0.0.1',
    port: 3000,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 3000,
    strictPort: true,
  },
  build: {
    // three.js + tekstur EZ-Tree memang besar; pecah supaya bundle aplikasi
    // kecil dan vendor bisa di-cache terpisah oleh browser.
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@dgreenheck/ez-tree')) return 'vendor-eztree';
          if (id.includes('node_modules/three')) return 'vendor-three';
          return undefined;
        },
      },
    },
  },
});
