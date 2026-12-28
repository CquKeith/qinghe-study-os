import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Register after page load as before. Cache lazy chunks without executing them or
// adding preload tags to the entry page.
const offlineBundle: Plugin = {
  name: 'qinghe-offline-bundle',
  apply: 'build',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      if (process.env.VITE_BUILD_TARGET !== 'web') return;
      const worker = readFileSync(resolve(__dirname, 'public/sw.js'), 'utf8');
      const files: Record<string, string> = {};
      for (const name of Object.keys(bundle).sort()) {
        if (!/\.(?:html|m?js|css|woff2)$/.test(name)) continue;
        const file = bundle[name];
        const bytes = file.type === 'chunk' ? file.code : file.source;
        files[name] = 'sha256-' + createHash('sha256').update(bytes).digest('base64');
      }
      if (!files['index.html']) this.error('Missing workbench HTML for offline install');
      const revision = createHash('sha256')
        .update(worker)
        .update(JSON.stringify(files))
        .digest('hex')
        .slice(0, 16);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `self.__QH_PRECACHE = ${JSON.stringify({ revision, files })};\n${worker}`,
      });
    },
  },
};

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), offlineBundle],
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
          // Preserve strict Three.js lazy isolation
          if (normalized.includes('/node_modules/three/')) {
            return 'vendor-three';
          }
          // Preserve strict 6-pack Arsenal lazy isolation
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
          if (normalized.includes('/src/data/eng1SmallThree')) {
            return 'arsenal-eng1-small3';
          }
          if (normalized.includes('/src/data/mockYearPapers')) {
            return 'arsenal-mock-papers';
          }
          // Fine-grained vendor chunks (acyclic dependency graph -> zero circular warnings)
          if (normalized.includes('/node_modules/pdfjs-dist/')) {
            return 'vendor-pdfjs';
          }
          if (normalized.includes('/node_modules/katex/')) {
            return 'vendor-katex';
          }
          if (normalized.includes('/node_modules/@phosphor-icons/react/')) {
            return 'vendor-icons';
          }
          if (
            /\/node_modules\/(?:motion|framer-motion|motion-dom|motion-utils|tslib)\//.test(
              normalized
            )
          ) {
            return 'vendor-motion';
          }
          if (
            /\/node_modules\/(?:recharts|recharts-scale|victory-vendor|d3-[^/]+|internmap|react-smooth|lodash|decimal\.js-light|eventemitter3|fast-equals|tiny-invariant|react-is|clsx)\//.test(
              normalized
            )
          ) {
            return 'vendor-recharts';
          }
          if (
            /\/node_modules\/(?:react|react-dom|scheduler)\//.test(normalized)
          ) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
});
