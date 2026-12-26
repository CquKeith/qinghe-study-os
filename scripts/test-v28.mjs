#!/usr/bin/env node
/**
 * Automated v2.8.0 Verification Suite:
 * 1. Live LAN Snap Bridge integration test:
 *    - Start LanSnapBridgeManager on real ephemeral local port (0.0.0.0:0)
 *    - Verify valid scannable ISO 18004 QR <svg> generated (finder patterns, quiet zone, viewBox)
 *    - Verify GET /snap?t=<token> returns 200 mobile upload HTML
 *    - Verify bad/missing token returns 403
 *    - Verify non-image upload returns 400
 *    - Verify real PNG upload via POST /upload?t=<token> returns 200 and fires callback with matching base64 dataUrl
 *    - Verify stop() closes the port cleanly
 * 2. Anki / Vocab parser test:
 *    - Verify SAMPLE_ANKI_ENG1_TSV & SAMPLE_BIO_TERMS_CSV parse cleanly
 *    - Verify HTML tag / [sound:...] / cloze stripping, phonetic extraction, KaTeX Rule B delimiter stripping, and deduplication
 * 3. Mistake DNA test:
 *    - Verify empty mistakes produce 0 NaN across all 5 clusters
 *    - Verify inferMistakeReasonTag & buildMistakeDnaClusters compute accurate counts, ordering, and shares
 *    - Verify assembleMistakeSurgeryQuestions produces targeted drill questions (with sibling reinforcement & <=6 cap)
 * 4. P0 Gemini 429/503 Auto-Probe + 48-Model Search + Latest-Gen-First Fallback Hotfix test:
 *    - Zero hardcoded gemini-2.5-* in DEFAULT_GEMINI_MODELS & error prompts
 *    - parseGeminiHttpError separates free_tier_zero_limit (limit: 0), rpm_rate_limit, rpd_quota_exhausted, server_overloaded_503 with rawSnippet
 *    - buildMixedGeminiQuickPicks & pickGeminiFallbackModel enforce latest-gen-first (4.x before 3.6/2.5) & same-gen sibling failover
 *    - Mocked fetch verifies callGeminiApi 503 retry + same-gen failover & probeWorkingGeminiModel skipping 503/429 limit:0 to first 200 latest-gen winner
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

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
    visibilityState: 'visible',
    title: '青禾学律 · QingHe StudyOS',
    addEventListener: () => {},
    removeEventListener: () => {},
    documentElement: { dataset: { theme: 'light' } },
  };
}

async function loadBundledModules() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-v28-test-'));
  const entryPath = path.join(tmpDir, 'entry.ts');
  const outPath = path.join(tmpDir, 'bundle.mjs');

  const lanSnapImport = JSON.stringify(path.join(projectRoot, 'electron/lanSnapBridge.ts'));
  const vocabImport = JSON.stringify(path.join(projectRoot, 'src/services/vocabImport.ts'));
  const mistakeDnaImport = JSON.stringify(path.join(projectRoot, 'src/services/mistakeDna.ts'));
  const seedImport = JSON.stringify(path.join(projectRoot, 'src/data/seedData.ts'));
  const aiImport = JSON.stringify(path.join(projectRoot, 'src/services/aiAgent.ts'));

  fs.writeFileSync(
    entryPath,
    [
      `export * as lanSnap from ${lanSnapImport};`,
      `export * as vocab from ${vocabImport};`,
      `export * as mistakeDna from ${mistakeDnaImport};`,
      `export * as seed from ${seedImport};`,
      `export * as ai from ${aiImport};`,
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
  const { lanSnap, vocab, mistakeDna, seed, ai } = loaded;

  // -------------------------------------------------------------------------
  // Test 1: Live LAN Snap Bridge integration test
  // -------------------------------------------------------------------------
  await runTest(
    '1. Live LAN Snap Bridge: ephemeral port, scannable QR SVG, 200 mobile HTML, 403 bad token, 400 non-image, 200 PNG callback & clean stop()',
    async () => {
      const receivedPayloads = [];
      const manager = new lanSnap.LanSnapBridgeManager((payload) => {
        receivedPayloads.push(payload);
      });

      const startRes = await manager.startSession('paper_mistake');
      assert.equal(startRes.ok, true, `Expected LAN bridge start ok, got error: ${startRes.error}`);
      assert.ok(startRes.session, 'Expected session metadata on start');

      const session = startRes.session;
      try {
        assert.equal(session.isDesktopLive, true);
        assert.equal(session.targetKind, 'paper_mistake');
        assert.ok(Number.isInteger(session.port) && session.port > 0, 'Must bind real ephemeral port');
        assert.match(session.token, /^[0-9a-f]{24}$/, 'Session token must be 24-hex crypto random');
        assert.ok(
          session.url.endsWith(`/snap?t=${session.token}`),
          `Session URL must include /snap?t=<token>, got ${session.url}`
        );

        // Validate generated QR <svg> and underlying ISO 18004 matrix structure
        const svg = session.qrSvg;
        assert.equal(typeof svg, 'string');
        assert.ok(svg.startsWith('<svg '), 'QR output must be an <svg> element');
        assert.ok(svg.endsWith('</svg>'), 'QR output must close with </svg>');
        assert.ok(svg.includes('fill="#FFFFFF"'), 'QR SVG must have solid white quiet-zone background');
        assert.ok(svg.includes('<path fill="#0D1512" d="M'), 'QR SVG must render dark module paths');

        const matrix = lanSnap.encodeQrMatrixM(session.url);
        assert.ok(matrix.version >= 1 && matrix.version <= 8, 'QR version must be V1-V8');
        assert.equal(matrix.size, 17 + matrix.version * 4, 'QR module grid size must match ISO 18004');
        const expectedViewSize = matrix.size + 8; // 4-module quiet zone on each side
        assert.ok(
          svg.includes(`viewBox="0 0 ${expectedViewSize} ${expectedViewSize}"`),
          `QR SVG must include 4-module quiet zone viewBox 0 0 ${expectedViewSize} ${expectedViewSize}`
        );
        // Check top-left finder core (3,3)=1, inner white ring (1,1)=0, outer border (0,0)=1, dark module (size-8,8)=1
        const at = (r, c) => matrix.modules[r * matrix.size + c];
        assert.equal(at(0, 0), 1, 'Top-left finder outer corner must be dark');
        assert.equal(at(1, 1), 0, 'Top-left finder inner ring must be light');
        assert.equal(at(3, 3), 1, 'Top-left finder center must be dark');
        assert.equal(at(7, 0), 0, 'Top-left finder separator must be light');
        assert.equal(at(matrix.size - 8, 8), 1, 'ISO 18004 dark module at (size-8, 8) must be dark');

        const baseUrl = `http://127.0.0.1:${session.port}`;

        // 1A. GET /snap?t=<token> -> 200 mobile upload HTML
        const snapRes = await fetch(`${baseUrl}/snap?t=${encodeURIComponent(session.token)}`);
        assert.equal(snapRes.status, 200, 'Valid GET /snap?t=<token> must return HTTP 200');
        assert.ok(
          (snapRes.headers.get('content-type') || '').includes('text/html'),
          'GET /snap must return text/html'
        );
        const snapHtml = await snapRes.text();
        assert.ok(snapHtml.includes('青禾学律'), 'Mobile page must include brand heading');
        assert.ok(
          snapHtml.includes('capture="environment"'),
          'Mobile page must include rear-camera capture file input'
        );
        assert.ok(snapHtml.includes('/upload?t='), 'Mobile page must post to /upload?t=');

        // 1B. Bad / missing token -> 403
        const wrongToken = session.token.startsWith('0')
          ? `1${session.token.slice(1)}`
          : `0${session.token.slice(1)}`;
        const badSnapRes = await fetch(`${baseUrl}/snap?t=${wrongToken}`);
        assert.equal(badSnapRes.status, 403, 'Bad token on GET /snap must return 403');

        const missingTokenRes = await fetch(`${baseUrl}/snap`);
        assert.equal(missingTokenRes.status, 403, 'Missing token on GET /snap must return 403');

        const badUploadRes = await fetch(`${baseUrl}/upload?t=${wrongToken}`, {
          method: 'POST',
          headers: { 'Content-Type': 'image/png' },
          body: Buffer.from('not-allowed'),
        });
        assert.equal(badUploadRes.status, 403, 'Bad token on POST /upload must return 403');

        // 1C. Non-image upload with valid token -> 400 (magic-byte rejection)
        const nonImageRes = await fetch(`${baseUrl}/upload?t=${encodeURIComponent(session.token)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'image/png', 'X-File-Name': 'fake.png' },
          body: Buffer.from('This is plain text masquerading as PNG', 'utf8'),
        });
        assert.equal(nonImageRes.status, 400, 'Non-image payload must be rejected with 400');
        const nonImageJson = await nonImageRes.json();
        assert.equal(nonImageJson.ok, false);
        assert.equal(receivedPayloads.length, 0, 'Rejected non-image must never invoke callback');

        // 1D. Real PNG upload via POST /upload?t=<token> -> 200 + callback with exact base64 dataUrl
        const pngBase64 =
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
        const pngBuffer = Buffer.from(pngBase64, 'base64');
        const expectedDataUrl = `data:image/png;base64,${pngBase64}`;

        const uploadRes = await fetch(`${baseUrl}/upload?t=${encodeURIComponent(session.token)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'image/png',
            'X-File-Name': encodeURIComponent('paper-mistake-01.png'),
          },
          body: pngBuffer,
        });
        assert.equal(uploadRes.status, 200, 'Valid PNG upload must return HTTP 200');
        const uploadJson = await uploadRes.json();
        assert.equal(uploadJson.ok, true);
        assert.equal(uploadJson.mimeType, 'image/png');
        assert.equal(uploadJson.sizeBytes, pngBuffer.length);

        assert.equal(receivedPayloads.length, 1, 'Valid PNG upload must fire onPhotoReceived once');
        const received = receivedPayloads[0];
        assert.equal(received.sessionId, session.sessionId);
        assert.equal(received.targetKind, 'paper_mistake');
        assert.equal(received.mimeType, 'image/png');
        assert.equal(received.fileName, 'paper-mistake-01.png');
        assert.equal(received.sizeBytes, pngBuffer.length);
        assert.equal(
          received.imageDataUrl,
          expectedDataUrl,
          'Callback imageDataUrl must exactly match uploaded PNG base64'
        );

        // 1E. stop() closes the ephemeral port cleanly
        const stopRes = await manager.stop();
        assert.equal(stopRes.ok, true, 'stop() must return ok: true');
        assert.equal(manager.getActiveSession(), null, 'Active session must be cleared after stop()');

        await assert.rejects(
          () => fetch(`${baseUrl}/health?t=${encodeURIComponent(session.token)}`),
          'Connection to stopped LAN bridge port must fail (port cleanly closed)'
        );
      } finally {
        await manager.stop();
      }
    }
  );

  // -------------------------------------------------------------------------
  // Test 2: Anki / Vocab parser test
  // -------------------------------------------------------------------------
  await runTest(
    '2. Anki / Vocab parser: SAMPLE_ANKI_ENG1_TSV & SAMPLE_BIO_TERMS_CSV, HTML strip, phonetic extraction, KaTeX Rule B & deduplication',
    () => {
      // 2A. SAMPLE_ANKI_ENG1_TSV
      const engPreview = vocab.buildVocabImportPreview(vocab.SAMPLE_ANKI_ENG1_TSV, {
        targetDeck: 'english_vocab',
        sourceFileName: 'sample-eng1.tsv',
        existingFlashcards: [],
      });
      assert.equal(engPreview.format, 'tsv');
      assert.equal(engPreview.totalParsed, 6);
      assert.equal(engPreview.validItems.length, 6, 'All 6 English sample rows must parse cleanly');
      assert.equal(engPreview.duplicateCount, 0);
      assert.equal(engPreview.errors.length, 0);

      for (const item of engPreview.validItems) {
        assert.equal(item.deck, 'english_vocab');
        assert.ok(item.front.length > 0);
        assert.ok(item.back.length > 0);
        assert.ok(item.phonetic && item.phonetic.startsWith('/'), `Expected phonetic on ${item.front}`);
        assert.ok(item.secondaryMeaning && item.secondaryMeaning.includes('熟词僻义'));
        assert.ok(item.example && item.example.length > 10);
      }
      assert.equal(engPreview.validItems[0].front, 'exploit');
      assert.equal(engPreview.validItems[0].phonetic, '/ɪkˈsplɔɪt/');

      // 2B. SAMPLE_BIO_TERMS_CSV
      const bioPreview = vocab.buildVocabImportPreview(vocab.SAMPLE_BIO_TERMS_CSV, {
        targetDeck: 'bio_term',
        sourceFileName: 'sample-bio.csv',
        existingFlashcards: [],
      });
      assert.equal(bioPreview.format, 'csv');
      assert.equal(bioPreview.totalParsed, 5);
      assert.equal(bioPreview.validItems.length, 5, 'All 5 Bio sample rows must parse cleanly');
      assert.equal(bioPreview.duplicateCount, 0);
      assert.equal(bioPreview.errors.length, 0);
      assert.ok(bioPreview.validItems[0].front.includes('Epigenetics'));
      assert.ok(bioPreview.validItems.every((i) => i.deck === 'bio_term' && i.back.length > 20));

      // 2C. HTML stripping, [sound:...], cloze unwrapping & inline phonetic extraction
      const stripped = vocab.stripAnkiHtml(
        '<b>ubiquitous</b> [sound:ubiq.mp3] <div>{{c1::adj.::词性}} 无处不在的<br/>&amp; 普遍存在的</div>'
      );
      assert.ok(!/<[^>]+>/.test(stripped), 'stripAnkiHtml must remove all HTML tags');
      assert.ok(!stripped.includes('[sound:'), 'stripAnkiHtml must strip [sound:...] markers');
      assert.ok(stripped.includes('ubiquitous') && stripped.includes('adj.') && stripped.includes('& 普遍存在的'));

      const messyTsv = [
        '<b>ephemeral</b> [sound:eph.mp3]\t[ɪˈfemərəl] <div>adj. 短暂的<br>熟词僻义：朝生暮死的</div>\t<i>{{c1::Ephemeral::hint}}</i> trends in social media fade quickly.',
        'EPHEMERAL\tduplicate inside same batch should be skipped',
        'mitigate /ˈmɪtɪɡeɪt/\tv. 减轻，缓和',
      ].join('\n');

      const messyPreview = vocab.buildVocabImportPreview(messyTsv, {
        targetDeck: 'english_vocab',
        sourceFileName: 'anki-export.tsv',
        existingFlashcards: [],
      });
      assert.equal(messyPreview.validItems.length, 2, 'In-batch case-insensitive duplicate must be skipped');
      assert.equal(messyPreview.duplicateCount, 1);
      assert.equal(messyPreview.validItems[0].front, 'ephemeral');
      assert.equal(messyPreview.validItems[0].phonetic, '[ɪˈfemərəl]');
      assert.ok(!/<|>/.test(messyPreview.validItems[0].back));
      assert.ok(messyPreview.validItems[0].secondaryMeaning?.includes('朝生暮死'));
      assert.equal(messyPreview.validItems[0].example, 'Ephemeral trends in social media fade quickly.');
      assert.equal(messyPreview.validItems[1].front, 'mitigate');
      assert.equal(messyPreview.validItems[1].phonetic, '/ˈmɪtɪɡeɪt/');

      // 2D. Deduplication against existing flashcards (case/whitespace insensitive)
      const formal = seed.createFreshFormalStudyState();
      const existingWithMatches = [
        ...formal.flashcards,
        {
          ...formal.flashcards[0],
          id: 'fc-existing-1',
          front: '  EXPLOIT  ',
        },
        {
          ...formal.flashcards[0],
          id: 'fc-existing-2',
          front: 'novel',
        },
      ];
      const dedupPreview = vocab.buildVocabImportPreview(vocab.SAMPLE_ANKI_ENG1_TSV, {
        targetDeck: 'english_vocab',
        existingFlashcards: existingWithMatches,
      });
      assert.equal(dedupPreview.duplicateCount, 2, 'Existing matching cards must be deduplicated');
      assert.equal(dedupPreview.validItems.length, 4);
      assert.ok(!dedupPreview.validItems.some((i) => i.front.toLowerCase() === 'exploit'));
      assert.ok(!dedupPreview.validItems.some((i) => i.front.toLowerCase() === 'novel'));

      // 2E. KaTeX Rule B: outer $$/$ delimiters stripped on latex column
      const mathCsv = [
        'front,back,latex',
        '"重要极限","当 x 趋近 0 时 sin(x)/x 趋近 1","$$\\\\lim_{x \\\\to 0} \\\\frac{\\\\sin x}{x} = 1$$"',
      ].join('\n');
      const mathPreview = vocab.buildVocabImportPreview(mathCsv, {
        targetDeck: 'math_formula',
        sourceFileName: 'math.csv',
      });
      assert.equal(mathPreview.validItems.length, 1);
      assert.ok(mathPreview.validItems[0].latex && !mathPreview.validItems[0].latex.startsWith('$'));
      assert.ok(!mathPreview.validItems[0].latex.endsWith('$'));
    }
  );

  // -------------------------------------------------------------------------
  // Test 3: Mistake DNA test
  // -------------------------------------------------------------------------
  await runTest(
    '3. Mistake DNA: empty state produces 0 NaN, clustering computes accurate shares, surgical drill assembles targeted questions',
    () => {
      const formal = seed.createFreshFormalStudyState();

      // 3A. Empty mistakes -> 5 clusters, 0 count, 0 sharePct, strictly 0 NaN
      const emptyClusters = mistakeDna.buildMistakeDnaClusters(
        [],
        formal.questions,
        formal.courses,
        formal.nodes
      );
      assert.equal(emptyClusters.length, 5, 'Must return all 5 Mistake DNA clusters when empty');
      for (const cluster of emptyClusters) {
        assert.equal(cluster.count, 0);
        assert.equal(cluster.unresolvedCount, 0);
        assert.equal(cluster.sharePct, 0);
        assert.equal(Number.isNaN(cluster.sharePct), false, 'sharePct must never be NaN');
        assert.equal(cluster.topCourseIds.length, 0);
        assert.equal(cluster.topNodeTitles.length, 0);
        assert.ok(cluster.label.length > 0 && cluster.prescription.length > 0);
      }
      assert.equal(mistakeDna.getDominantMistakeCluster(emptyClusters), null);

      const emptySurgery = mistakeDna.assembleMistakeSurgeryQuestions([], formal.questions);
      assert.equal(emptySurgery.questions.length, 0);

      // 3B. Heuristic auto-tagger coverage across all 5 cognitive causes
      assert.equal(
        mistakeDna.inferMistakeReasonTag({ userNote: '审题漏了边界条件 x > 0' }),
        'misread_condition'
      );
      assert.equal(
        mistakeDna.inferMistakeReasonTag({ userNote: '最后一步正负号算错了' }),
        'calculation_slip'
      );
      assert.equal(
        mistakeDna.inferMistakeReasonTag({ userNote: '泰勒展开公式忘背了' }),
        'memory_lapse'
      );
      assert.equal(
        mistakeDna.inferMistakeReasonTag({ userNote: '中值定理辅助函数构造卡壳' }),
        'stuck_strategy'
      );
      assert.equal(
        mistakeDna.inferMistakeReasonTag({ userNote: '竞争性与非竞争性抑制概念混淆' }),
        'concept_gap'
      );

      // 3C. Deterministic 10-mistake dataset using real questions from formal catalog
      const mathQs = formal.questions.filter((q) => q.courseId === 'course-math2');
      const bioQs = formal.questions.filter((q) => q.courseId === 'course-nju-bio');
      const engQs = formal.questions.filter((q) => q.courseId === 'course-eng1');
      assert.ok(mathQs.length >= 6 && bioQs.length >= 4 && engQs.length >= 2);

      const makeMistake = (idx, question, reasonTag, resolved, wrongCount = 1) => ({
        id: `m-test-${idx}`,
        questionId: question.id,
        courseId: question.courseId,
        nodeId: question.nodeId,
        wrongAnswer: 'A',
        errorTag: '概念混淆',
        reasonTag,
        aiDiagnosis: '测试诊断记录',
        wrongCount,
        lastWrongAt: `2026-12-${String(10 + idx).padStart(2, '0')}T10:00:00.000Z`,
        nextReviewAt: `2026-12-${String(12 + idx).padStart(2, '0')}T10:00:00.000Z`,
        resolved,
      });

      const fixtureMistakes = [
        // 4 calculation_slip (3 unresolved, 1 resolved) => 40%
        makeMistake(1, mathQs[0], 'calculation_slip', false, 3),
        makeMistake(2, mathQs[1], 'calculation_slip', false, 2),
        makeMistake(3, mathQs[2], 'calculation_slip', false, 1),
        makeMistake(4, mathQs[3], 'calculation_slip', true, 1),
        // 3 concept_gap (2 unresolved, 1 resolved) => 30%
        makeMistake(5, bioQs[0], 'concept_gap', false, 4),
        makeMistake(6, bioQs[1], 'concept_gap', false, 2),
        makeMistake(7, bioQs[2], 'concept_gap', true, 1),
        // 2 misread_condition (2 unresolved) => 20%
        makeMistake(8, engQs[0], 'misread_condition', false, 2),
        makeMistake(9, engQs[1], 'misread_condition', false, 1),
        // 1 stuck_strategy (1 unresolved) => 10%
        makeMistake(10, mathQs[4], 'stuck_strategy', false, 2),
      ];

      const clusters = mistakeDna.buildMistakeDnaClusters(
        fixtureMistakes,
        formal.questions,
        formal.courses,
        formal.nodes
      );
      assert.equal(clusters.length, 5);
      assert.equal(clusters[0].reasonTag, 'calculation_slip');
      assert.equal(clusters[0].count, 4);
      assert.equal(clusters[0].unresolvedCount, 3);
      assert.equal(clusters[0].sharePct, 40);
      assert.ok(clusters[0].topCourseIds.includes('course-math2'));
      assert.ok(clusters[0].topNodeTitles.length >= 1);

      assert.equal(clusters[1].reasonTag, 'concept_gap');
      assert.equal(clusters[1].count, 3);
      assert.equal(clusters[1].unresolvedCount, 2);
      assert.equal(clusters[1].sharePct, 30);

      assert.equal(clusters[2].reasonTag, 'misread_condition');
      assert.equal(clusters[2].count, 2);
      assert.equal(clusters[2].unresolvedCount, 2);
      assert.equal(clusters[2].sharePct, 20);

      assert.equal(clusters[3].reasonTag, 'stuck_strategy');
      assert.equal(clusters[3].count, 1);
      assert.equal(clusters[3].unresolvedCount, 1);
      assert.equal(clusters[3].sharePct, 10);

      assert.equal(clusters[4].reasonTag, 'memory_lapse');
      assert.equal(clusters[4].count, 0);
      assert.equal(clusters[4].unresolvedCount, 0);
      assert.equal(clusters[4].sharePct, 0);

      const shareSum = clusters.reduce((acc, c) => acc + c.sharePct, 0);
      assert.equal(shareSum, 100, `Cluster sharePct sum must equal 100, got ${shareSum}`);
      assert.equal(mistakeDna.getDominantMistakeCluster(clusters)?.reasonTag, 'calculation_slip');

      // 3D. Targeted surgical drill assembly
      const conceptSurgery = mistakeDna.assembleMistakeSurgeryQuestions(
        fixtureMistakes,
        formal.questions,
        'concept_gap'
      );
      assert.equal(conceptSurgery.targetTag, 'concept_gap');
      assert.ok(conceptSurgery.title.includes('概念盲区'));
      assert.equal(
        conceptSurgery.questions.length,
        4,
        'Targeted drill with 2 unresolved mistakes must reinforce up to 4 with sibling questions'
      );
      // Highest wrongCount mistake first
      assert.equal(conceptSurgery.questions[0].id, bioQs[0].id);
      assert.equal(conceptSurgery.questions[1].id, bioQs[1].id);
      // Ensure all IDs are unique
      assert.equal(
        new Set(conceptSurgery.questions.map((q) => q.id)).size,
        conceptSurgery.questions.length
      );

      // Untargeted drill caps cleanly at 6 prioritized unresolved mistakes
      const allSurgery = mistakeDna.assembleMistakeSurgeryQuestions(
        fixtureMistakes,
        formal.questions
      );
      assert.equal(allSurgery.targetTag, 'all');
      assert.equal(allSurgery.questions.length, 6, 'All-tag surgical drill must cap at 6 questions');
      assert.equal(allSurgery.questions[0].id, bioQs[0].id, 'Highest wrongCount (4) must lead the drill');

      // Tag with 0 unresolved mistakes produces empty drill
      const emptyTagSurgery = mistakeDna.assembleMistakeSurgeryQuestions(
        fixtureMistakes,
        formal.questions,
        'memory_lapse'
      );
      assert.equal(emptyTagSurgery.questions.length, 0);
    }
  );

  // -------------------------------------------------------------------------
  // Test 4: P0 Gemini 429/503 Auto-Probe + 48-Model Search + Latest-Gen-First Fallback
  // -------------------------------------------------------------------------
  await runTest(
    '4. P0 Gemini hotfix: zero gemini-2.5 hardcodes, 429/503 error parsing, latest-gen-first ranking/failover & mocked retry + auto-probe',
    async () => {
      // 4A. Zero hardcoded gemini-2.5-* in DEFAULT_GEMINI_MODELS & error/UI sources
      assert.ok(Array.isArray(ai.DEFAULT_GEMINI_MODELS) && ai.DEFAULT_GEMINI_MODELS.length >= 2);
      for (const m of ai.DEFAULT_GEMINI_MODELS) {
        assert.ok(!/gemini-2\.5/i.test(m.id), `Stale legacy model in DEFAULT_GEMINI_MODELS: ${m.id}`);
      }
      assert.ok(
        ai.DEFAULT_GEMINI_MODELS.some((m) => m.id === 'gemini-flash-latest'),
        'DEFAULT_GEMINI_MODELS must include dynamic gemini-flash-latest'
      );

      for (const relPath of [
        'src/services/aiAgent.ts',
        'src/components/onboarding/OnboardingWizard.tsx',
        'src/components/settings/SettingsView.tsx',
      ]) {
        const src = fs.readFileSync(path.join(projectRoot, relPath), 'utf8');
        assert.ok(
          !/gemini-2\.5/i.test(src),
          `Found stale hardcoded gemini-2.5-* reference in ${relPath}`
        );
      }

      // 4B. parseGeminiHttpError accurately separates 429/503 categories and preserves rawSnippet
      const limit0Err = ai.parseGeminiHttpError(
        429,
        JSON.stringify({
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message:
              'Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0 (key=AIzaSySecretKey1234567890)',
          },
        }),
        'gemini-4-neon'
      );
      assert.equal(limit0Err.category, 'free_tier_zero_limit');
      assert.ok(limit0Err.rawSnippet.includes('limit: 0'), 'rawSnippet must preserve limit: 0');
      assert.ok(!limit0Err.rawSnippet.includes('AIzaSySecretKey'), 'rawSnippet must redact API keys');
      assert.ok(!/gemini-2\.5/i.test(limit0Err.message), 'Error message must not push legacy 2.5');

      const rpmErr = ai.parseGeminiHttpError(
        429,
        JSON.stringify({
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message:
              'Resource has been exhausted. Quota exceeded for GenerateRequestsPerMinutePerProjectPerModel.',
          },
        }),
        'gemini-4-helium'
      );
      assert.equal(rpmErr.category, 'rpm_rate_limit');
      assert.ok(rpmErr.rawSnippet.includes('GenerateRequestsPerMinute'));

      const rpdErr = ai.parseGeminiHttpError(
        429,
        JSON.stringify({
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message:
              'Quota exceeded for metric GenerateRequestsPerDayPerProjectPerModel (daily RPD limit).',
          },
        }),
        'gemini-4-helium'
      );
      assert.equal(rpdErr.category, 'rpd_quota_exhausted');
      assert.ok(rpdErr.rawSnippet.includes('GenerateRequestsPerDay'));

      const overload503 = ai.parseGeminiHttpError(
        503,
        JSON.stringify({
          error: {
            code: 503,
            status: 'UNAVAILABLE',
            message: 'This model is currently experiencing high demand. Spikes in demand are usually temporary.',
          },
        }),
        'gemini-4-helium'
      );
      assert.equal(overload503.category, 'server_overloaded_503');
      assert.ok(overload503.rawSnippet.includes('high demand'));

      // 4C. buildMixedGeminiQuickPicks & pickGeminiFallbackModel enforce latest-gen-first (4.x before 3.6/2.5)
      const mockPoolRaw = [
        { id: 'gemini-2.5-flash-lite', displayName: 'Gemini 2.5 Flash Lite' },
        { id: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash' },
        { id: 'gemini-3.6-pro', displayName: 'Gemini 3.6 Pro' },
        { id: 'gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash Lite' },
        { id: 'gemma-3-27b-it', displayName: 'Gemma 3 27B' },
        { id: 'gemini-4-helium', displayName: 'Gemini 4 Helium' },
        { id: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen' },
        { id: 'gemini-4-argon', displayName: 'Gemini 4 Argon' },
        { id: 'gemini-4-carbon', displayName: 'Gemini 4 Carbon' },
        { id: 'gemini-4-neon', displayName: 'Gemini 4 Neon' },
        { id: 'gemini-flash-latest', displayName: 'Gemini Flash Latest' },
        { id: 'gemini-pro-latest', displayName: 'Gemini Pro Latest' },
      ];
      const enrichedPool = ai.enrichDiscoveredGeminiModels(mockPoolRaw);

      const quickPicks = ai.buildMixedGeminiQuickPicks(enrichedPool, 8);
      assert.ok(quickPicks.length >= 6, 'Mixed quick picks must return multiple latest-gen options');
      assert.ok(
        quickPicks.every((m) => m.isLatestGeneration),
        `Quick picks must keep latest-gen/dynamic-latest models in front row, got: ${quickPicks.map((m) => m.id).join(', ')}`
      );
      assert.ok(
        !quickPicks.some((m) => /2\.5|3\.6|3\.5|gemma/i.test(m.id)),
        'Legacy 2.5/3.x/gemma must NOT displace latest-gen 4.x models in front-row quick picks'
      );

      const formal = seed.createFreshFormalStudyState();
      const baseAiConfig = {
        ...formal.aiConfig,
        provider: 'gemini_api',
        geminiApiKey: 'AIzaSyMockTestKeyForUnitVerification',
        geminiModel: 'gemini-4-helium',
        geminiFallbackModel: '',
        discoveredModels: enrichedPool,
      };

      const pickedFallback = ai.pickGeminiFallbackModel(baseAiConfig);
      assert.ok(pickedFallback, 'Must select a same-gen fallback sibling');
      assert.notEqual(pickedFallback, 'gemini-4-helium', 'Fallback must differ from primary');
      assert.ok(
        /^gemini-4-|^gemini-flash-latest$/i.test(pickedFallback),
        `Same-gen failover must pick 4.x sibling or gemini-flash-latest, got: ${pickedFallback}`
      );

      // 4D. Mocked fetch: callGeminiApi 503 retry + same-gen failover & probeWorkingGeminiModel skipping 503/429 limit:0
      const originalFetch = globalThis.fetch;
      ai.setGeminiRetryDelayMsForTests(10);
      try {
        // Sub-test i: callGeminiApi retries primary once on 503, then fails over to same-gen sibling -> 200
        const callLog = [];
        globalThis.fetch = async (input) => {
          const url = String(input);
          const match = url.match(/\/models\/([^:?]+):generateContent/);
          const model = match ? decodeURIComponent(match[1]) : 'unknown';
          callLog.push(model);

          if (model === 'gemini-4-helium') {
            return new Response(
              JSON.stringify({
                error: {
                  code: 503,
                  status: 'UNAVAILABLE',
                  message: 'This model is currently experiencing high demand.',
                },
              }),
              { status: 503, headers: { 'Content-Type': 'application/json' } }
            );
          }

          return new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: 'SAME_GEN_FAILOVER_OK' }] } }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        };

        const callRes = await ai.callGeminiApi(baseAiConfig, 'Reply OK', undefined, 32);
        assert.equal(callRes.text, 'SAME_GEN_FAILOVER_OK');
        assert.equal(callLog.length, 3, `Expected 2 primary attempts (initial + 1 retry) + 1 fallback, got: ${callLog.join(' -> ')}`);
        assert.equal(callLog[0], 'gemini-4-helium');
        assert.equal(callLog[1], 'gemini-4-helium');
        assert.equal(callLog[2], pickedFallback);
        assert.equal(callRes.model, pickedFallback, 'Returned model must honestly match backup model that answered');
        assert.ok(
          typeof callRes.fallbackNote === 'string' && callRes.fallbackNote.includes(pickedFallback),
          'fallbackNote must transparently report primary -> backup switch'
        );

        // Sub-test ii: probeWorkingGeminiModel skips 503 and 429 limit:0 and selects first 200 latest-gen winner
        let probeAttempt = 0;
        const progressSteps = [];
        globalThis.fetch = async () => {
          probeAttempt += 1;
          if (probeAttempt === 1) {
            return new Response(
              JSON.stringify({
                error: {
                  code: 503,
                  status: 'UNAVAILABLE',
                  message: 'This model is currently experiencing high demand.',
                },
              }),
              { status: 503, headers: { 'Content-Type': 'application/json' } }
            );
          }
          if (probeAttempt === 2) {
            return new Response(
              JSON.stringify({
                error: {
                  code: 429,
                  status: 'RESOURCE_EXHAUSTED',
                  message: 'Quota exceeded for metric free_tier_requests, limit: 0',
                },
              }),
              { status: 429, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: 'OK' }] } }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        };

        const probeRes = await ai.probeWorkingGeminiModel(
          baseAiConfig,
          enrichedPool,
          (step) => progressSteps.push(step),
          { maxCandidates: 8 }
        );
        assert.equal(probeRes.ok, true, 'Auto-probe must succeed on 3rd candidate');
        assert.equal(probeRes.tested.length, 3, 'Auto-probe must stop immediately on first HTTP 200 winner');
        assert.equal(progressSteps.length, 3, 'onProgress must fire for each probed candidate');
        assert.equal(probeRes.tested[0].category, 'server_overloaded_503');
        assert.equal(probeRes.tested[1].category, 'free_tier_zero_limit');
        assert.equal(probeRes.tested[2].ok, true);
        assert.equal(probeRes.selectedModel, probeRes.tested[2].modelId);
        assert.ok(
          !/2\.5|3\.6|3\.5|gemma/i.test(probeRes.selectedModel || ''),
          `Auto-probe must lock onto latest-gen winner, got: ${probeRes.selectedModel}`
        );
        if (probeRes.fallbackModel) {
          assert.notEqual(probeRes.fallbackModel, probeRes.selectedModel);
        }

        // Sub-test iii: 48-model multi-gen 12-tier probe (10x 4.x return 429/503, ONLY gemini-3.5-flash returns 200 -> finds gemini-3.5-flash!)
        const full48ModelsRaw = [
          // 10 latest-gen 4.x + -latest variants (all quota-limited / overloaded on free key)
          { id: 'gemini-4-flash-lite', displayName: 'Gemini 4 Flash Lite' },
          { id: 'gemini-4-helium', displayName: 'Gemini 4 Helium' },
          { id: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen' },
          { id: 'gemini-4-argon', displayName: 'Gemini 4 Argon' },
          { id: 'gemini-4-flash', displayName: 'Gemini 4 Flash' },
          { id: 'gemini-4-carbon', displayName: 'Gemini 4 Carbon' },
          { id: 'gemini-4-pro', displayName: 'Gemini 4 Pro' },
          { id: 'gemini-4-neon', displayName: 'Gemini 4 Neon' },
          { id: 'gemini-flash-latest', displayName: 'Gemini Flash Latest' },
          { id: 'gemini-pro-latest', displayName: 'Gemini Pro Latest' },
          // Distinct 3.x minor versions (ONLY gemini-3.5-flash has free quota!)
          { id: 'gemini-3.8-pro', displayName: 'Gemini 3.8 Pro' },
          { id: 'gemini-3.6-pro', displayName: 'Gemini 3.6 Pro' },
          { id: 'gemini-3.5-flash', displayName: 'Gemini 3.5 Flash' },
          { id: 'gemini-3.0-flash', displayName: 'Gemini 3.0 Flash' },
          // Gemma & lightweight open models
          { id: 'gemma-3-27b-it', displayName: 'Gemma 3 27B IT' },
          { id: 'gemma-3-12b-it', displayName: 'Gemma 3 12B IT' },
        ];
        // Pad to 48 total models
        for (let idx = 1; full48ModelsRaw.length < 48; idx += 1) {
          full48ModelsRaw.push({
            id: `gemini-4-flash-preview-0${String(idx).padStart(2, '0')}`,
            displayName: `Gemini 4 Flash Preview ${idx}`,
          });
        }
        const enriched48 = ai.enrichDiscoveredGeminiModels(full48ModelsRaw);

        globalThis.fetch = async (input) => {
          const url = String(input);
          const m = url.match(/\/models\/([^:?]+):generateContent/);
          const model = m ? decodeURIComponent(m[1]) : 'unknown';

          if (model === 'gemini-3.5-flash') {
            return new Response(
              JSON.stringify({
                candidates: [{ content: { parts: [{ text: 'OK_3_5_FREE_QUOTA' }] } }],
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          if (/helium|flash-lite/i.test(model)) {
            return new Response(
              JSON.stringify({
                error: {
                  code: 503,
                  status: 'UNAVAILABLE',
                  message: 'This model is currently experiencing high demand.',
                },
              }),
              { status: 503, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response(
            JSON.stringify({
              error: {
                code: 429,
                status: 'RESOURCE_EXHAUSTED',
                message: 'Quota exceeded for metric free_tier_requests, limit: 0',
              },
            }),
            { status: 429, headers: { 'Content-Type': 'application/json' } }
          );
        };

        const tieredProbeRes = await ai.probeWorkingGeminiModel(
          { ...baseAiConfig, discoveredModels: enriched48 },
          enriched48
        );
        assert.equal(
          tieredProbeRes.ok,
          true,
          `12-tier multi-gen probe must reach gemini-3.5-flash across 48 models, got: ${tieredProbeRes.message}`
        );
        assert.equal(
          tieredProbeRes.selectedModel,
          'gemini-3.5-flash',
          `Expected tiered probe to lock on gemini-3.5-flash, got: ${tieredProbeRes.selectedModel}`
        );
        assert.ok(
          tieredProbeRes.tested.length >= 5 && tieredProbeRes.tested.length <= 12,
          `Tiered probe should sample Tier 1 (<=4 latest-gen) then reach Tier 2 gemini-3.5-flash, tested=${tieredProbeRes.tested.length}`
        );
        assert.ok(
          tieredProbeRes.message.includes('API Key') && tieredProbeRes.message.includes('配额'),
          `Probe hit message must transparently cite current API Key real-time quota, got: ${tieredProbeRes.message}`
        );
      } finally {
        globalThis.fetch = originalFetch;
        ai.setGeminiRetryDelayMsForTests(null);
      }
    }
  );

  console.log(`\nALL ${passed}/4 v2.8.0 AUTOMATED VERIFICATION TESTS PASSED.`);
} finally {
  loaded.cleanup();
}
