#!/usr/bin/env node
/**
 * Automated v3.0.0 Verification Suite:
 * 1. Blender 3D Asset Integrity (`public/assets/3d/*.glb`):
 *    - All 5 `.glb` models exist, start with glTF binary magic (`0x46546C67`), version 2, <= 500 KB each
 *    - Embedded glTF JSON contains all expected named anatomical/stage sub-meshes
 * 2. Mechanism Micro-Animations & Showcase Video Integrity (`public/assets/media/*.webm` + demo MP4):
 *    - All 3 looping mechanism `.webm` files exist, valid EBML header, <= 1.5 MB each, pass `ffprobe`
 *    - `public/assets/media/qinghe-showcase.webm` exists, <= 2.5 MB, passes `ffprobe`
 *    - Local `qinghe-v30-demo.mp4` showcase deliverable exists & passes `ffprobe` (video/h264)
 * 3. Packaging Hygiene, Chunk Isolation & Zero Blender/FFmpeg Leakage:
 *    - `electron-builder.yml` uses allowlist excluding `scripts/blender` & `scripts/media` and preserves `publish: null`
 *    - Zero Blender/FFmpeg binaries or helper Python scripts exist in `dist/`, `dist-electron/`, or `dist-web/`
 *    - `vite.config.ts` splits `three` into lazy `vendor-three` chunk (verified against `dist/` & `dist-web/` when built)
 *    - `package.json`, `package-lock.json`, and `src/services/updateChecker.ts` align on semver `>= 3.0.0` with 0 `byted.org` URLs
 * 4. `lab3dData.ts` KaTeX Strict Compilation & `render3dEnabled` / `greenhouseViewMode` Storage Hydration:
 *    - All KaTeX expressions (Rule A prose `$...$`/`$$...$$` + Rule B raw `.latex`) pass `katex.renderToString({ throwOnError: true })`
 *    - Every `Bio3dHotspot.meshKeyword` matches a real sub-mesh node inside its `.glb`
 *    - `render3dEnabled` & `greenhouseViewMode` default cleanly and survive `migrateAndHydrateState` across reloads
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';
import katex from 'katex';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function installLightBrowserGlobals() {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.BroadcastChannel = undefined;
  globalThis.window = {
    localStorage: mockStorage,
    sessionStorage: mockStorage,
    addEventListener: () => {},
    removeEventListener: () => {},
    location: { hash: '', href: 'http://localhost/' },
  };
  globalThis.document = {
    compatMode: 'CSS1Compat',
    visibilityState: 'visible',
    title: '青禾学律 · QingHe StudyOS',
    addEventListener: () => {},
    removeEventListener: () => {},
    documentElement: { dataset: { theme: 'light' } },
  };
}

function findFfprobeBinary() {
  const candidates = [
    process.env.FFPROBE_PATH,
    '/opt/homebrew/bin/ffprobe',
    '/usr/local/bin/ffprobe',
    'ffprobe',
  ].filter(Boolean);

  for (const bin of candidates) {
    try {
      execFileSync(bin, ['-version'], { stdio: 'pipe' });
      return bin;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function probeMediaFile(ffprobeBin, filePath) {
  const raw = execFileSync(
    ffprobeBin,
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration,size,format_name:stream=codec_type,codec_name,width,height',
      '-of',
      'json',
      filePath,
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  );
  return JSON.parse(raw);
}

function parseGlbNodeNames(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.ok(buf.length >= 20, `GLB ${path.basename(filePath)} is unexpectedly small (${buf.length} bytes)`);

  // Binary glTF header: magic (uint32 LE = 0x46546C67 'glTF'), version (uint32 LE = 2), length (uint32 LE)
  const magic = buf.readUInt32LE(0);
  assert.equal(
    magic,
    0x46546c67,
    `GLB ${path.basename(filePath)} invalid magic: 0x${magic.toString(16)} (expected 0x46546c67)`
  );
  const version = buf.readUInt32LE(4);
  assert.equal(version, 2, `GLB ${path.basename(filePath)} expected glTF v2, got v${version}`);
  const totalLength = buf.readUInt32LE(8);
  assert.equal(
    totalLength,
    buf.length,
    `GLB ${path.basename(filePath)} header length (${totalLength}) != file size (${buf.length})`
  );

  // Chunk 0 must be JSON (0x4E4F534A)
  const chunk0Length = buf.readUInt32LE(12);
  const chunk0Type = buf.readUInt32LE(16);
  assert.equal(
    chunk0Type,
    0x4e4f534a,
    `GLB ${path.basename(filePath)} chunk 0 must be JSON (0x4e4f534a), got 0x${chunk0Type.toString(16)}`
  );
  const jsonText = buf.subarray(20, 20 + chunk0Length).toString('utf8').replace(/\0+$/, '');
  const gltf = JSON.parse(jsonText);
  const names = new Set();
  for (const node of gltf.nodes || []) {
    if (typeof node?.name === 'string' && node.name.trim()) names.add(node.name.trim());
  }
  for (const mesh of gltf.meshes || []) {
    if (typeof mesh?.name === 'string' && mesh.name.trim()) names.add(mesh.name.trim());
  }
  return { sizeBytes: buf.length, names };
}

function locateDemoMp4Path() {
  if (process.env.QINGHE_DEMO_MP4_PATH && fs.existsSync(process.env.QINGHE_DEMO_MP4_PATH)) {
    return process.env.QINGHE_DEMO_MP4_PATH;
  }
  const localReleaseCandidate = path.join(projectRoot, 'release', 'qinghe-v30-demo.mp4');
  if (fs.existsSync(localReleaseCandidate)) {
    return localReleaseCandidate;
  }
  const brainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
  if (fs.existsSync(brainDir)) {
    const entries = fs.readdirSync(brainDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const candidate = path.join(brainDir, entry.name, 'qinghe-v30-demo.mp4');
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}

function walkFilesRecursive(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFilesRecursive(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

function validateInlineMathProse(text, label) {
  assert.equal(typeof text, 'string', `${label} must be a string`);
  assert.ok(!/\*\*[^*]+\*\*/.test(text), `${label} contains raw Markdown ** asterisks`);

  let count = 0;
  let i = 0;
  while (i < text.length) {
    if (text[i] === '\\' && text[i + 1] === '$') {
      i += 2;
      continue;
    }
    if (text[i] === '$') {
      const isDisplay = text[i + 1] === '$';
      const delim = isDisplay ? '$$' : '$';
      const start = i + delim.length;
      const end = text.indexOf(delim, start);
      assert.ok(end !== -1, `${label} has unclosed ${delim} math delimiter`);
      const expr = text.slice(start, end).trim();
      assert.ok(expr.length > 0, `${label} has empty math delimiter ${delim}${delim}`);
      katex.renderToString(expr, { throwOnError: true, displayMode: isDisplay });
      count += 1;
      i = end + delim.length;
      continue;
    }
    i += 1;
  }
  return count;
}

function validateRawLatexRuleB(latex, label) {
  assert.equal(typeof latex, 'string', `${label} must be a string`);
  const trimmed = latex.trim();
  assert.ok(trimmed.length > 0, `${label} must not be empty`);
  assert.ok(
    !trimmed.startsWith('$') && !trimmed.endsWith('$'),
    `${label} violates KaTeX Rule B (must not have outer $ or $$): ${trimmed}`
  );
  const html = katex.renderToString(trimmed, { throwOnError: true, displayMode: true });
  assert.ok(html.includes('katex'), `${label} failed KaTeX render`);
}

async function loadBundledModules() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-v30-test-'));
  const entryPath = path.join(tmpDir, 'entry.ts');
  const outPath = path.join(tmpDir, 'bundle.mjs');

  const lab3dImport = JSON.stringify(path.join(projectRoot, 'src/data/lab3dData.ts'));
  const seedImport = JSON.stringify(path.join(projectRoot, 'src/data/seedData.ts'));
  const storageImport = JSON.stringify(path.join(projectRoot, 'src/services/storage.ts'));
  const updaterImport = JSON.stringify(path.join(projectRoot, 'src/services/updateChecker.ts'));

  fs.writeFileSync(
    entryPath,
    [
      `export * as lab3d from ${lab3dImport};`,
      `export * as seed from ${seedImport};`,
      `export * as storage from ${storageImport};`,
      `export * as updater from ${updaterImport};`,
    ].join('\n') + '\n',
    'utf8'
  );

  try {
    await esbuild.build({
      entryPoints: [entryPath],
      outfile: outPath,
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      logLevel: 'silent',
    });

    const mod = await import(pathToFileURL(outPath).href);
    return {
      ...mod,
      cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
    };
  } catch (err) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    throw err;
  }
}

let passed = 0;
async function runTest(name, fn) {
  await fn();
  passed += 1;
  console.log(`[PASS] ${name}`);
}

installLightBrowserGlobals();
const loaded = await loadBundledModules();

try {
  const { lab3d, seed, storage, updater } = loaded;
  const glbNodeMap = new Map();

  // -------------------------------------------------------------------------
  // Test 1: 11 Blender `.glb` Models (5 v3.0 <= 500 KB + 3 v3.4 <= 250 KB + 3 v3.9 <= 250 KB)
  // -------------------------------------------------------------------------
  await runTest(
    '1. Blender .glb models: all 11 models exist in public/assets/3d/, valid glTF magic (0x46546C67), size caps & expected sub-meshes',
    () => {
      const modelsDir = path.join(projectRoot, 'public', 'assets', '3d');
      const expectedModels = [
        {
          file: 'dna_helix.glb',
          modelId: 'dna_helix',
          maxBytes: 500 * 1024,
          requiredNames: [
            'Backbone_A',
            'Backbone_B',
            'BasePairs_AT',
            'BasePairs_GC',
            'MajorGroove_Marker',
            'MinorGroove_Marker',
          ],
        },
        {
          file: 'atp_synthase.glb',
          modelId: 'atp_synthase',
          maxBytes: 500 * 1024,
          requiredNames: [
            'Membrane_Ring',
            'F0_cRing_Rotor',
            'Gamma_CentralStalk',
            'F1_AlphaSubunits',
            'F1_BetaSubunits',
            'Stator_Arm',
          ],
        },
        {
          file: 'mitochondria_etc.glb',
          modelId: 'mitochondria_etc',
          maxBytes: 500 * 1024,
          requiredNames: [
            'Outer_Membrane',
            'Inner_Cristae',
            'Matrix_Core',
            'Complex_I',
            'Complex_II',
            'Complex_III',
            'Complex_IV',
            'ATP_Synthase_V',
          ],
        },
        {
          file: 'protein_fold.glb',
          modelId: 'protein_fold',
          maxBytes: 500 * 1024,
          requiredNames: [
            'Alpha_Helix_A',
            'Alpha_Helix_B',
            'Beta_Sheet_Strands',
            'Disulfide_Bridge',
            'Hydrophobic_Core',
          ],
        },
        {
          file: 'arabidopsis_terrarium.glb',
          modelId: 'arabidopsis_terrarium',
          maxBytes: 500 * 1024,
          requiredNames: [
            'Stage_Base',
            'Stage_Seed',
            'Stage_Cotyledon',
            'Stage_Rosette',
            'Stage_Bolting',
            'Stage_Flowering',
            'Stage_Silique',
          ],
        },
        {
          file: 'ribosome_80s.glb',
          modelId: 'ribosome_80s',
          maxBytes: 250 * 1024,
          requiredNames: [
            'Subunit_60S',
            'Subunit_40S',
            'mRNA_Strand',
            'Site_A_tRNA',
            'Site_P_tRNA',
            'Site_E_tRNA',
            'Nascent_Peptide',
          ],
        },
        {
          file: 'gpcr_complex.glb',
          modelId: 'gpcr_complex',
          maxBytes: 250 * 1024,
          requiredNames: [
            'Lipid_Bilayer',
            'TM_Helices_7',
            'Ligand_Pocket',
            'G_Alpha_Subunit',
            'G_BetaGamma_Dimer',
          ],
        },
        {
          file: 'nucleosome.glb',
          modelId: 'nucleosome',
          maxBytes: 250 * 1024,
          requiredNames: [
            'Histone_Octamer_Core',
            'DNA_Wrap_165',
            'Linker_Histone_H1',
            'Epigenetic_Tails',
          ],
        },
        {
          file: 'crispr_cas9.glb',
          modelId: 'crispr_cas9',
          maxBytes: 250 * 1024,
          requiredNames: [
            'Cas9_REC_Lobe',
            'Cas9_NUC_Lobe',
            'Guide_RNA_sgRNA',
            'Target_DNA_Strand',
            'PAM_Sequence_NGG',
            'Cleavage_HNH_RuvC',
          ],
        },
        {
          file: 'chloroplast_ps.glb',
          modelId: 'chloroplast_ps',
          maxBytes: 250 * 1024,
          requiredNames: [
            'Thylakoid_Membrane',
            'Photosystem_II',
            'Cytochrome_b6f',
            'Photosystem_I',
            'Chloroplast_ATP_Synthase',
          ],
        },
        {
          file: 'rna_pol2.glb',
          modelId: 'rna_pol2',
          maxBytes: 250 * 1024,
          requiredNames: [
            'Pol2_Core_Clamp',
            'DNA_Template_Bubble',
            'Nascent_mRNA_Strand',
            'CTD_Phospho_Tail',
            'Active_Site_Mg',
          ],
        },
      ];

      for (const spec of expectedModels) {
        const fullPath = path.join(modelsDir, spec.file);
        assert.ok(fs.existsSync(fullPath), `Missing GLB model: ${fullPath}`);
        const { sizeBytes, names } = parseGlbNodeNames(fullPath);
        assert.ok(
          sizeBytes <= spec.maxBytes,
          `${spec.file} exceeds ${Math.round(spec.maxBytes / 1024)} KB limit: ${(sizeBytes / 1024).toFixed(1)} KB`
        );
        for (const reqName of spec.requiredNames) {
          assert.ok(
            names.has(reqName),
            `${spec.file} missing required glTF node/mesh "${reqName}" (found: ${[...names].join(', ')})`
          );
        }
        glbNodeMap.set(spec.modelId, names);
      }
    }
  );

  // -------------------------------------------------------------------------
  // Test 2: 7 Mechanism WebMs (3 v3.0 + 4 v3.9 <= 250 KB) + Showcase WebM + Demo MP4
  // -------------------------------------------------------------------------
  await runTest(
    '2. Mechanism WebMs (7 looping animations: 3 v3.0 + 4 v3.9 <= 250 KB), qinghe-showcase.webm & qinghe-v30-demo.mp4 pass ffprobe validation',
    () => {
      const mediaDir = path.join(projectRoot, 'public', 'assets', 'media');
      const ffprobeBin = findFfprobeBinary();
      if (!process.env.CI) {
        assert.ok(ffprobeBin, 'ffprobe binary must be available locally to verify v3.0.0 media streams');
      }

      const mechanismSpecs = [
        { file: 'oxphos-proton-pump.webm', maxBytes: Math.round(1.5 * 1024 * 1024) },
        { file: 'lac-operon-switch.webm', maxBytes: Math.round(1.5 * 1024 * 1024) },
        { file: 'polar-double-integral.webm', maxBytes: Math.round(1.5 * 1024 * 1024) },
        { file: 'dna-replication-fork.webm', maxBytes: 250 * 1024 },
        { file: 'pcr-amplification.webm', maxBytes: 250 * 1024 },
        { file: 'shell-vs-disk-volume.webm', maxBytes: 250 * 1024 },
        { file: 'matrix-eigen-deform.webm', maxBytes: 250 * 1024 },
      ];

      for (const { file, maxBytes } of mechanismSpecs) {
        const fullPath = path.join(mediaDir, file);
        assert.ok(fs.existsSync(fullPath), `Missing mechanism WebM: ${fullPath}`);
        const stat = fs.statSync(fullPath);
        assert.ok(stat.size > 1024, `${file} is unexpectedly tiny (${stat.size} bytes)`);
        assert.ok(
          stat.size <= maxBytes,
          `${file} exceeds ${Math.round(maxBytes / 1024)} KB budget: ${(stat.size / 1024).toFixed(1)} KB`
        );
        // EBML header magic (0x1A 0x45 0xDF 0xA3)
        const head = Buffer.alloc(4);
        const fd = fs.openSync(fullPath, 'r');
        try {
          fs.readSync(fd, head, 0, 4, 0);
        } finally {
          fs.closeSync(fd);
        }
        assert.equal(head.readUInt32BE(0), 0x1a45dfa3, `${file} missing valid WebM EBML magic`);

        if (ffprobeBin) {
          const info = probeMediaFile(ffprobeBin, fullPath);
          const videoStream = (info.streams || []).find((s) => s.codec_type === 'video');
          assert.ok(videoStream, `${file} has no valid video stream in ffprobe`);
          assert.ok(videoStream.width >= 320 && videoStream.height >= 180, `${file} invalid dimensions`);
          const duration = Number.parseFloat(info.format?.duration || '0');
          assert.ok(Number.isFinite(duration) && duration >= 3, `${file} invalid duration: ${duration}s`);
        }
      }

      // Showcase WebM in public/assets/media/
      const showcaseWebm = path.join(mediaDir, 'qinghe-showcase.webm');
      assert.ok(fs.existsSync(showcaseWebm), `Missing showcase WebM: ${showcaseWebm}`);
      const showcaseStat = fs.statSync(showcaseWebm);
      assert.ok(
        showcaseStat.size > 10_000 && showcaseStat.size <= 2.5 * 1024 * 1024,
        `qinghe-showcase.webm unexpected size: ${(showcaseStat.size / (1024 * 1024)).toFixed(2)} MB`
      );
      if (ffprobeBin) {
        const info = probeMediaFile(ffprobeBin, showcaseWebm);
        const videoStream = (info.streams || []).find((s) => s.codec_type === 'video');
        assert.ok(videoStream, 'qinghe-showcase.webm has no valid video stream');
        const duration = Number.parseFloat(info.format?.duration || '0');
        assert.ok(Number.isFinite(duration) && duration >= 20, `qinghe-showcase.webm duration too short: ${duration}s`);
      }

      // Demo MP4 deliverable
      const demoMp4 = locateDemoMp4Path();
      if (!process.env.CI) {
        assert.ok(demoMp4 && fs.existsSync(demoMp4), 'qinghe-v30-demo.mp4 deliverable must exist locally');
      }
      if (demoMp4 && fs.existsSync(demoMp4)) {
        const mp4Stat = fs.statSync(demoMp4);
        assert.ok(mp4Stat.size > 50_000, `qinghe-v30-demo.mp4 unexpectedly small (${mp4Stat.size} bytes)`);
        if (ffprobeBin) {
          const info = probeMediaFile(ffprobeBin, demoMp4);
          const videoStream = (info.streams || []).find((s) => s.codec_type === 'video');
          assert.ok(videoStream, 'qinghe-v30-demo.mp4 has no valid video stream');
          assert.equal(videoStream.codec_name, 'h264', `Expected H.264 in qinghe-v30-demo.mp4, got ${videoStream.codec_name}`);
          assert.ok(videoStream.width >= 1280 && videoStream.height >= 720, 'qinghe-v30-demo.mp4 must be >= 1280x720');
          const duration = Number.parseFloat(info.format?.duration || '0');
          assert.ok(Number.isFinite(duration) && duration >= 20, `qinghe-v30-demo.mp4 duration too short: ${duration}s`);
        }
      }
    }
  );

  // -------------------------------------------------------------------------
  // Test 3: Packaging Hygiene, Chunk Isolation, Version Alignment & 0 Leakage
  // -------------------------------------------------------------------------
  await runTest(
    '3. Packaging hygiene: electron-builder excludes scripts/blender & scripts/media, 0 Blender/FFmpeg in dist*, vendor-three chunk config & semver >= 3.0.0 alignment',
    () => {
      // 3A. electron-builder.yml exclusion check
      const ebPath = path.join(projectRoot, 'electron-builder.yml');
      const ebText = fs.readFileSync(ebPath, 'utf8');
      assert.ok(/publish:\s*null/.test(ebText), 'electron-builder.yml must preserve publish: null');
      const filesBlockMatch = ebText.match(/files:\s*\n((?:\s+-\s+.+\n)+)/);
      assert.ok(filesBlockMatch, 'electron-builder.yml must declare explicit files allowlist');
      const fileEntries = filesBlockMatch[1]
        .split('\n')
        .map((line) => line.replace(/^\s*-\s*/, '').trim())
        .filter(Boolean);
      assert.ok(fileEntries.includes('dist/**/*'), 'electron-builder.yml files must include dist/**/*');
      assert.ok(fileEntries.includes('dist-electron/**/*'), 'electron-builder.yml files must include dist-electron/**/*');
      assert.ok(fileEntries.includes('package.json'), 'electron-builder.yml files must include package.json');
      for (const entry of fileEntries) {
        assert.ok(
          !/(^|\/)scripts(\/|$)|blender|ffmpeg|ffprobe/i.test(entry),
          `electron-builder.yml files must NOT package scripts/blender/media: ${entry}`
        );
      }

      // 3B. Zero Blender/FFmpeg binaries or helper scripts in dist/ & dist-electron/
      const forbiddenPattern = /(blender|ffmpeg|ffprobe|\.blend$|\.py$)/i;
      for (const outDirName of ['dist', 'dist-electron', 'dist-web']) {
        const outDir = path.join(projectRoot, outDirName);
        if (!fs.existsSync(outDir)) continue;
        const files = walkFilesRecursive(outDir);
        for (const f of files) {
          const rel = path.relative(outDir, f);
          assert.ok(
            !forbiddenPattern.test(rel),
            `Forbidden Blender/FFmpeg/script artifact leaked into ${outDirName}/: ${rel}`
          );
        }
      }

      // 3C. vite.config.ts manualChunks splits three into vendor-three
      const viteCfg = fs.readFileSync(path.join(projectRoot, 'vite.config.ts'), 'utf8');
      assert.ok(
        viteCfg.includes('manualChunks') && viteCfg.includes('vendor-three'),
        'vite.config.ts must define manualChunks isolating vendor-three'
      );

      // Verify vendor-three chunk isolation in built dist/ & dist-web/ when rebuilt with v3.0.0
      for (const outDirName of ['dist', 'dist-web']) {
        const assetsDir = path.join(projectRoot, outDirName, 'assets');
        const htmlPath = path.join(projectRoot, outDirName, 'index.html');
        if (!fs.existsSync(assetsDir) || !fs.existsSync(htmlPath)) continue;
        const assetFiles = fs.readdirSync(assetsDir);
        const hasVendorThree = assetFiles.some((f) => /^vendor-three-[a-zA-Z0-9_-]+\.js$/.test(f));
        const hasLazyLab = assetFiles.some((f) => /ThreeViewportCore|Math3dLab|Bio3dAnatomyLab/.test(f));
        if (hasLazyLab) {
          assert.ok(hasVendorThree, `${outDirName}/assets/ must isolate three into vendor-three-*.js`);
          const indexHtml = fs.readFileSync(htmlPath, 'utf8');
          assert.ok(
            !indexHtml.includes('vendor-three'),
            `${outDirName}/index.html must NOT eagerly preload vendor-three on initial startup`
          );
        }
      }

      // 3D. Version >= 3.0.0 3-way alignment & 0 byted.org URLs across package.json, package-lock.json, updateChecker.ts
      const pkgText = fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8');
      const lockText = fs.readFileSync(path.join(projectRoot, 'package-lock.json'), 'utf8');
      const pkg = JSON.parse(pkgText);
      const lock = JSON.parse(lockText);
      assert.ok(
        updater.compareSemver(pkg.version, '3.0.0') >= 0,
        `package.json version must be >= 3.0.0 (got ${pkg.version})`
      );
      assert.equal(pkg.scripts['test:v30'], 'node scripts/test-v30.mjs', 'package.json must register test:v30');
      assert.equal(
        lock.version,
        pkg.version,
        `package-lock.json top-level version (${lock.version}) must match package.json (${pkg.version})`
      );
      assert.equal(
        lock.packages?.['']?.version,
        pkg.version,
        `package-lock.json root package version (${lock.packages?.['']?.version}) must match package.json (${pkg.version})`
      );
      assert.equal(
        updater.CURRENT_APP_VERSION,
        pkg.version,
        `CURRENT_APP_VERSION (${updater.CURRENT_APP_VERSION}) must match package.json (${pkg.version})`
      );
      assert.ok(!/byted\.org/i.test(pkgText), 'package.json must contain 0 byted.org URLs');
      assert.ok(!/byted\.org/i.test(lockText), 'package-lock.json must contain 0 byted.org URLs');
    }
  );

  // -------------------------------------------------------------------------
  // Test 4: lab3dData.ts KaTeX Rules A/B + GLB Hotspot Binding + Storage Hydration
  // -------------------------------------------------------------------------
  await runTest(
    '4. lab3dData.ts KaTeX strict validation (Rule A + Rule B), GLB hotspot mesh match & render3dEnabled/greenhouseViewMode hydration',
    () => {
      assert.equal(lab3d.MATH_3D_SCENES.length, 3, 'Expected 3 Math II 3D scenes');
      assert.equal(lab3d.BIO_3D_MODELS.length, 10, 'Expected 10 NJU Bio 3D models (4 v3.0 + 3 v3.4 + 3 v3.9)');
      assert.equal(lab3d.MECHANISM_VIDEOS.length, 7, 'Expected 7 mechanism videos (3 v3.0 + 4 v3.9)');

      let totalInlineMath = 0;
      let totalRawLatex = 0;

      // 4A. Math 3D scenes
      for (const scene of lab3d.MATH_3D_SCENES) {
        validateRawLatexRuleB(scene.formulaLatex, `MATH_3D_SCENES.${scene.id}.formulaLatex`);
        totalRawLatex += 1;
        totalInlineMath += validateInlineMathProse(scene.title, `MATH_3D_SCENES.${scene.id}.title`);
        totalInlineMath += validateInlineMathProse(scene.subtitle, `MATH_3D_SCENES.${scene.id}.subtitle`);
        totalInlineMath += validateInlineMathProse(scene.summary, `MATH_3D_SCENES.${scene.id}.summary`);
        totalInlineMath += validateInlineMathProse(scene.fallbackSummary, `MATH_3D_SCENES.${scene.id}.fallbackSummary`);
        for (let idx = 0; idx < scene.examPitfalls.length; idx += 1) {
          totalInlineMath += validateInlineMathProse(
            scene.examPitfalls[idx],
            `MATH_3D_SCENES.${scene.id}.examPitfalls[${idx}]`
          );
        }
      }

      // 4B. Bio 3D models & hotspot GLB mesh matching
      for (const model of lab3d.BIO_3D_MODELS) {
        totalInlineMath += validateInlineMathProse(model.title, `BIO_3D_MODELS.${model.id}.title`);
        totalInlineMath += validateInlineMathProse(model.shortTitle, `BIO_3D_MODELS.${model.id}.shortTitle`);
        totalInlineMath += validateInlineMathProse(model.subtitle, `BIO_3D_MODELS.${model.id}.subtitle`);
        totalInlineMath += validateInlineMathProse(model.summary, `BIO_3D_MODELS.${model.id}.summary`);
        assert.ok(model.hotspots.length >= 3, `BIO_3D_MODELS.${model.id} needs >= 3 hotspots`);

        const glbNames = glbNodeMap.get(model.id);
        assert.ok(glbNames && glbNames.size > 0, `Missing parsed GLB node names for ${model.id}`);

        for (const hs of model.hotspots) {
          const kwLower = hs.meshKeyword.toLowerCase();
          const matched = [...glbNames].some((n) => n.toLowerCase().includes(kwLower));
          assert.ok(
            matched,
            `Hotspot ${model.id}.${hs.id} meshKeyword "${hs.meshKeyword}" matched no node in ${model.id}.glb`
          );
          totalInlineMath += validateInlineMathProse(hs.label, `hotspot.${hs.id}.label`);
          totalInlineMath += validateInlineMathProse(hs.examNote, `hotspot.${hs.id}.examNote`);
          totalInlineMath += validateInlineMathProse(hs.flashcardFront, `hotspot.${hs.id}.flashcardFront`);
          totalInlineMath += validateInlineMathProse(hs.flashcardBack, `hotspot.${hs.id}.flashcardBack`);
          if (hs.flashcardLatex) {
            validateRawLatexRuleB(hs.flashcardLatex, `hotspot.${hs.id}.flashcardLatex`);
            totalRawLatex += 1;
          }
        }
      }

      // 4C. Mechanism videos (3 v3.0 + 4 v3.9 = 7 nodes)
      for (const expectedNodeId of [
        'node-bio-4',
        'node-bio-6',
        'node-bio-7',
        'node-bio-10',
        'node-m2-8',
        'node-m2-9',
        'node-m2-12',
      ]) {
        const video = lab3d.MECHANISM_VIDEO_BY_NODE[expectedNodeId];
        assert.ok(video, `Missing MECHANISM_VIDEO_BY_NODE entry for ${expectedNodeId}`);
        validateRawLatexRuleB(video.keyFormulaLatex, `MECHANISM_VIDEOS.${expectedNodeId}.keyFormulaLatex`);
        totalRawLatex += 1;
        totalInlineMath += validateInlineMathProse(video.title, `MECHANISM_VIDEOS.${expectedNodeId}.title`);
        totalInlineMath += validateInlineMathProse(video.subtitle, `MECHANISM_VIDEOS.${expectedNodeId}.subtitle`);
        totalInlineMath += validateInlineMathProse(video.takeaway, `MECHANISM_VIDEOS.${expectedNodeId}.takeaway`);
        totalInlineMath += validateInlineMathProse(video.examTip, `MECHANISM_VIDEOS.${expectedNodeId}.examTip`);
      }

      assert.ok(totalRawLatex >= 8, `Expected >= 8 raw LaTeX expressions, verified ${totalRawLatex}`);
      assert.ok(totalInlineMath >= 40, `Expected >= 40 inline KaTeX expressions, verified ${totalInlineMath}`);

      // 4D. Storage defaults & migrateAndHydrateState survival for render3dEnabled & greenhouseViewMode
      const formal = seed.createFreshFormalStudyState();
      assert.equal(formal.render3dEnabled, true, 'Formal fresh state must default render3dEnabled=true');
      assert.equal(formal.greenhouseViewMode, '2d', 'Formal fresh state must default greenhouseViewMode="2d"');

      // Custom persisted preferences survive reload
      const customHydrated = storage.migrateAndHydrateState({
        ...formal,
        render3dEnabled: false,
        greenhouseViewMode: '3d',
      });
      assert.equal(customHydrated.render3dEnabled, false, 'render3dEnabled=false must survive migrateAndHydrateState');
      assert.equal(customHydrated.greenhouseViewMode, '3d', 'greenhouseViewMode="3d" must survive migrateAndHydrateState');

      // Legacy v3 state without v3.0 fields hydrates with safe defaults
      const legacyClone = { ...formal, version: 3 };
      delete legacyClone.render3dEnabled;
      delete legacyClone.greenhouseViewMode;
      const legacyHydrated = storage.migrateAndHydrateState(legacyClone);
      assert.equal(legacyHydrated.render3dEnabled, true, 'Legacy state without render3dEnabled must default to true');
      assert.equal(legacyHydrated.greenhouseViewMode, '2d', 'Legacy state without greenhouseViewMode must default to "2d"');

      // Invalid values degrade safely
      const invalidHydrated = storage.migrateAndHydrateState({
        ...formal,
        render3dEnabled: 'invalid',
        greenhouseViewMode: 'hologram',
      });
      assert.equal(invalidHydrated.render3dEnabled, true, 'Invalid render3dEnabled must fall back to true');
      assert.equal(invalidHydrated.greenhouseViewMode, '2d', 'Invalid greenhouseViewMode must fall back to "2d"');
    }
  );

  console.log(`\nAll ${passed} v3.0.0 verification suites PASSED.`);
} finally {
  loaded.cleanup();
}
