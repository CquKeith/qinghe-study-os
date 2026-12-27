import path, { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  optimizeDeps: {
    entries: ['index.html', 'landing.html'],
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        landing: resolve(__dirname, 'landing.html'),
      },
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (normalized.includes('/node_modules/three/')) {
            return 'vendor-three';
          }
          if (normalized.includes('/src/data/arsenal/eng1Vocab1200')) {
            return 'arsenal-eng1-vocab';
          }
          if (normalized.includes('/src/data/arsenal/eng1Readings14')) {
            return 'arsenal-eng1-readings';
          }
          if (normalized.includes('/src/data/arsenal/math2Mother40')) {
            return 'arsenal-math2-mother';
          }
          if (normalized.includes('/src/data/arsenal/njuBio500Cards')) {
            return 'arsenal-nju-bio-cards';
          }
          if (normalized.includes('/src/data/arsenal/njuBioExp20')) {
            return 'arsenal-nju-bio-exp';
          }
          if (normalized.includes('/src/data/arsenal/politicsTraps150')) {
            return 'arsenal-politics-traps';
          }
          return undefined;
        },
      },
    },
  },
});
