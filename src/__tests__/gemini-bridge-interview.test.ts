import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BrowserBridgeManager,
  isAllowedExtensionOrigin,
  validateScreenshotDataUrl,
} from '../../electron/browserBridge';
import { encodeQrMatrixM, generateQrSvg } from '../../electron/lanSnapBridge';
import { createFreshFormalStudyState } from '../data/seedData';
import {
  DEFAULT_GEMINI_MODELS,
  askInterviewFollowUpStream,
  buildMixedGeminiQuickPicks,
  callGeminiApi,
  enrichDiscoveredGeminiModels,
  evaluateInterviewSession,
  parseGeminiHttpError,
  pickGeminiFallbackModel,
  probeWorkingGeminiModel,
  selectProbeCandidates,
  setGeminiRetryDelayMsForTests,
} from '../services/aiAgent';
import type { AiConfig, BrowserNoteCapturePayload, InterviewTurn } from '../types';

const TINY_VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TINY_VALID_PNG_DATA_URL = `data:image/png;base64,${TINY_VALID_PNG_BASE64}`;

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  setGeminiRetryDelayMsForTests(null);
});

function build48ModelCatalog() {
  const raw = [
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
    { id: 'gemini-3.8-pro', displayName: 'Gemini 3.8 Pro' },
    { id: 'gemini-3.6-pro', displayName: 'Gemini 3.6 Pro' },
    { id: 'gemini-3.5-flash', displayName: 'Gemini 3.5 Flash' },
    { id: 'gemini-3.0-flash', displayName: 'Gemini 3.0 Flash' },
    { id: 'gemma-3-27b-it', displayName: 'Gemma 3 27B IT' },
    { id: 'gemma-3-12b-it', displayName: 'Gemma 3 12B IT' },
  ];
  for (let i = 1; raw.length < 48; i += 1) {
    raw.push({
      id: `gemini-4-flash-preview-${String(i).padStart(2, '0')}`,
      displayName: `Gemini 4 Flash Preview ${i}`,
    });
  }
  return enrichDiscoveredGeminiModels(raw);
}

describe('Gemini 12-tier Auto-Probe, 429/503 parser & same-gen failover', () => {
  it('classifies 429 limit:0 / RPM / RPD / 503 errors accurately and redacts secrets', () => {
    expect(DEFAULT_GEMINI_MODELS.every((m) => !/gemini-2\.5/i.test(m.id))).toBe(true);

    const limit0 = parseGeminiHttpError(
      429,
      JSON.stringify({
        error: {
          code: 429,
          status: 'RESOURCE_EXHAUSTED',
          message:
            'Quota exceeded for metric generate_content_free_tier_requests, limit: 0 (key=AIzaSySecretKey1234567890)',
        },
      }),
      'gemini-4-neon'
    );
    expect(limit0.category).toBe('free_tier_zero_limit');
    expect(limit0.rawSnippet).toContain('limit: 0');
    expect(limit0.rawSnippet).not.toContain('AIzaSySecretKey');

    const rpm = parseGeminiHttpError(
      429,
      JSON.stringify({
        error: {
          code: 429,
          status: 'RESOURCE_EXHAUSTED',
          message: 'Quota exceeded for GenerateRequestsPerMinutePerProjectPerModel.',
        },
      }),
      'gemini-4-helium'
    );
    expect(rpm.category).toBe('rpm_rate_limit');

    const rpd = parseGeminiHttpError(
      429,
      JSON.stringify({
        error: {
          code: 429,
          status: 'RESOURCE_EXHAUSTED',
          message: 'Quota exceeded for GenerateRequestsPerDayPerProjectPerModel (daily RPD).',
        },
      }),
      'gemini-4-helium'
    );
    expect(rpd.category).toBe('rpd_quota_exhausted');

    const overload = parseGeminiHttpError(
      503,
      JSON.stringify({
        error: {
          code: 503,
          status: 'UNAVAILABLE',
          message: 'This model is currently experiencing high demand.',
        },
      }),
      'gemini-4-helium'
    );
    expect(overload.category).toBe('server_overloaded_503');
  });

  it('reaches both 3.5 and gemma across a 48-model pool via 12-tier multi-gen Auto-Probe', async () => {
    const formal = createFreshFormalStudyState();
    const enriched48 = build48ModelCatalog();
    const quickPicks = buildMixedGeminiQuickPicks(enriched48, 8);
    expect(quickPicks.every((m) => m.isLatestGeneration)).toBe(true);

    const candidates = selectProbeCandidates(enriched48, 12);
    expect(candidates.length).toBeLessThanOrEqual(12);
    expect(candidates.some((m) => m.id === 'gemini-3.5-flash')).toBe(true);
    expect(candidates.some((m) => /^gemma-/i.test(m.id))).toBe(true);

    const baseAi: AiConfig = {
      ...formal.aiConfig,
      provider: 'gemini_api',
      geminiApiKey: 'AIzaSyMockVitestKey0000000000',
      geminiModel: 'gemini-4-helium',
      geminiFallbackModel: '',
      discoveredModels: enriched48,
    };

    // Case A: Only gemini-3.5-flash returns 200
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      const match = url.match(/\/models\/([^:?]+):generateContent/);
      const model = match ? decodeURIComponent(match[1]) : '';
      if (model === 'gemini-3.5-flash') {
        return new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: 'OK_35' }] } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message: 'Quota exceeded for free_tier_requests, limit: 0',
          },
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const hit35 = await probeWorkingGeminiModel(baseAi, enriched48);
    expect(hit35.ok).toBe(true);
    expect(hit35.selectedModel).toBe('gemini-3.5-flash');
    expect(hit35.tested.length).toBeLessThanOrEqual(12);

    // Case B: All Gemini generations return 429 limit:0; only gemma-3-27b-it returns 200
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      const match = url.match(/\/models\/([^:?]+):generateContent/);
      const model = match ? decodeURIComponent(match[1]) : '';
      if (model === 'gemma-3-27b-it') {
        return new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: 'OK_GEMMA' }] } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message: 'Quota exceeded for free_tier_requests, limit: 0',
          },
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const hitGemma = await probeWorkingGeminiModel(baseAi, enriched48);
    expect(hitGemma.ok).toBe(true);
    expect(hitGemma.selectedModel).toBe('gemma-3-27b-it');
    expect(hitGemma.tested.length).toBeLessThanOrEqual(12);
  });

  it('retries 503 on primary once and fails over transparently to same-gen sibling', async () => {
    const formal = createFreshFormalStudyState();
    const enriched = build48ModelCatalog().slice(0, 14);
    const aiConfig: AiConfig = {
      ...formal.aiConfig,
      provider: 'gemini_api',
      geminiApiKey: 'AIzaSyMockFailoverTestKey',
      geminiModel: 'gemini-4-helium',
      geminiFallbackModel: '',
      discoveredModels: enriched,
    };

    const expectedFallback = pickGeminiFallbackModel(aiConfig);
    expect(expectedFallback).toBeTruthy();
    expect(expectedFallback).not.toBe('gemini-4-helium');

    setGeminiRetryDelayMsForTests(5);
    const callLog: string[] = [];

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      const match = url.match(/\/models\/([^:?]+):generateContent/);
      const model = match ? decodeURIComponent(match[1]) : '';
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
          candidates: [{ content: { parts: [{ text: 'FAILOVER_SUCCESS' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const res = await callGeminiApi(aiConfig, 'Ping', undefined, 32);
    expect(res.text).toBe('FAILOVER_SUCCESS');
    expect(callLog).toEqual(['gemini-4-helium', 'gemini-4-helium', expectedFallback]);
    expect(res.model).toBe(expectedFallback);
    expect(res.fallbackNote).toContain(expectedFallback!);
  });
});

describe('LAN Snap ISO 18004 QR SVG & BrowserBridgeManager 127.0.0.1 loopback security', () => {
  it('encodes valid ISO 18004 QR matrix and SVG with 4-module quiet zone & finder patterns', () => {
    const url = 'http://192.168.1.42:51234/snap?t=0123456789abcdef01234567';
    const matrix = encodeQrMatrixM(url);
    expect(matrix.version).toBeGreaterThanOrEqual(1);
    expect(matrix.version).toBeLessThanOrEqual(8);
    expect(matrix.size).toBe(17 + matrix.version * 4);

    const at = (r: number, c: number) => matrix.modules[r * matrix.size + c];
    expect(at(0, 0)).toBe(1);
    expect(at(1, 1)).toBe(0);
    expect(at(3, 3)).toBe(1);
    expect(at(7, 0)).toBe(0);
    expect(at(matrix.size - 8, 8)).toBe(1);

    const svg = generateQrSvg(url);
    const expectedViewSize = matrix.size + 8;
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).toContain(`viewBox="0 0 ${expectedViewSize} ${expectedViewSize}"`);
    expect(svg).toContain('fill="#FFFFFF"');
    expect(svg).toContain('<path fill="#0D1512" d="M');
  });

  it('enforces strict 127.0.0.1 binding, extension-only CORS, timingSafeEqual token & magic-byte capture validation', async () => {
    expect(isAllowedExtensionOrigin('chrome-extension://abcdefghijklmnop')).toBe(true);
    expect(isAllowedExtensionOrigin('edge-extension://zyxwvutsrqponmlk')).toBe(true);
    expect(isAllowedExtensionOrigin('https://evil.example.com')).toBe(false);

    expect(validateScreenshotDataUrl(TINY_VALID_PNG_DATA_URL).ok).toBe(true);
    expect(
      validateScreenshotDataUrl(
        `data:image/png;base64,${Buffer.from('NOT_A_PNG').toString('base64')}`
      ).ok
    ).toBe(false);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-vitest-bridge-'));
    const tokenFilePath = path.join(tmpDir, 'token.json');
    const captured: BrowserNoteCapturePayload[] = [];

    const manager = new BrowserBridgeManager({
      preferredPort: 0,
      tokenFilePath,
      appVersion: '3.2.0',
      onNoteCaptured: (payload) => captured.push(payload),
    });

    try {
      const status = await manager.start();
      expect(status.running).toBe(true);
      expect(status.baseUrl).toBe(`http://127.0.0.1:${status.port}`);
      expect(status.token).toMatch(/^[a-f0-9]{32}$/);

      // Rejects evil origin with 403
      const evilRes = await originalFetch(`${status.baseUrl}/api/health`, {
        headers: { Origin: 'https://evil.example.com' },
      });
      expect(evilRes.status).toBe(403);

      // Allows chrome-extension:// origin
      const chromeOrigin = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
      const healthRes = await originalFetch(`${status.baseUrl}/api/health`, {
        headers: { Origin: chromeOrigin },
      });
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers.get('access-control-allow-origin')).toBe(chromeOrigin);

      // Missing / wrong token -> 401
      const unauthRes = await originalFetch(`${status.baseUrl}/api/focus-state`);
      expect(unauthRes.status).toBe(401);

      const wrongTokRes = await originalFetch(`${status.baseUrl}/api/focus-state`, {
        headers: { 'X-QingHe-Token': '0'.repeat(32) },
      });
      expect(wrongTokRes.status).toBe(401);

      // Authorized focus state sync & note capture with Bilibili timestamp
      manager.syncFocusState({
        active: true,
        remainingSeconds: 1500,
        taskTitle: '南大生物代谢通路复习',
        blacklistDomains: ['bilibili.com'],
        studyTitleWhitelist: ['生物化学'],
      });
      const focusRes = await originalFetch(`${status.baseUrl}/api/focus-state`, {
        headers: { 'X-QingHe-Token': status.token },
      });
      expect(focusRes.status).toBe(200);
      const focusJson = (await focusRes.json()) as { active: boolean; remainingSeconds: number };
      expect(focusJson.active).toBe(true);
      expect(focusJson.remainingSeconds).toBe(1500);

      const badImgRes = await originalFetch(`${status.baseUrl}/api/capture-note`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-QingHe-Token': status.token,
        },
        body: JSON.stringify({
          title: 'Bad image',
          noteText: 'Invalid bytes',
          screenshotDataUrl: `data:image/png;base64,${Buffer.from('FAKE').toString('base64')}`,
        }),
      });
      expect(badImgRes.status).toBe(400);

      const okCapRes = await originalFetch(`${status.baseUrl}/api/capture-note`, {
        method: 'POST',
        headers: {
          Origin: chromeOrigin,
          'Content-Type': 'application/json',
          'X-QingHe-Token': status.token,
        },
        body: JSON.stringify({
          title: '线粒体氧化磷酸化精讲',
          sourceUrl: 'https://www.bilibili.com/video/BV1xx411c7mD?t=842',
          videoTimestampSec: 842,
          noteText: '复合物 I/III/IV 跨膜泵质子。',
          screenshotDataUrl: TINY_VALID_PNG_DATA_URL,
        }),
      });
      expect(okCapRes.status).toBe(200);
      expect(captured).toHaveLength(1);
      expect(captured[0].videoTimestampLabel).toBe('14:02');

      // Token rotation invalidates old token
      const oldToken = status.token;
      const rotated = await manager.regenerateToken();
      expect(rotated.token).not.toBe(oldToken);
      const staleRes = await originalFetch(`${status.baseUrl}/api/focus-state`, {
        headers: { 'X-QingHe-Token': oldToken },
      });
      expect(staleRes.status).toBe(401);

      // Clean shutdown closes loopback port
      await manager.stop();
      expect(manager.getStatus().running).toBe(false);
    } finally {
      await manager.stop();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('NJU Biology AI Re-Exam Interview Simulator engine & scorecard', () => {
  it('streams progressive offline professor follow-ups with honest builtin attribution across tracks', async () => {
    const formal = createFreshFormalStudyState();
    const builtinConfig: AiConfig = { ...formal.aiConfig, provider: 'builtin' };

    const chunks: string[] = [];
    const enRes = await askInterviewFollowUpStream(
      'en_intro',
      '3 分钟英文自我介绍与科研追问',
      'Southwest University Agronomy to NJU Biology transition',
      [],
      'Good morning professors. I majored in Agronomy at Southwest University where I investigated rice drought tolerance using RT-qPCR and physiological controls, and I am eager to deepen my molecular biology training at Nanjing University.',
      builtinConfig,
      {
        onChunk: (delta) => chunks.push(delta),
      }
    );

    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(enRes.reply.length).toBeGreaterThan(40);
    expect(enRes.attribution.engine).toBe('builtin');
    expect(enRes.attribution.isLiveExternal).toBe(false);

    const pressureRes = await askInterviewFollowUpStream(
      'agronomy_pressure',
      '农学跨考南大生物学压力面试',
      '湿实验短板与连续阴性结果排查',
      [],
      '我本科虽为农学背景，但已系统完成分子克隆、PCR 与 Western Blot 基础训练，面对连续阴性结果会优先设置阳性与阴性对照逐步排查试剂、引物退火温度和蛋白裂解条件。',
      builtinConfig
    );
    expect(pressureRes.reply.length).toBeGreaterThan(30);
    expect(pressureRes.attribution.engine).toBe('builtin');
  });

  it('streams live Gemini SSE chunks when configured with external provider', async () => {
    const formal = createFreshFormalStudyState();
    const geminiConfig: AiConfig = {
      ...formal.aiConfig,
      provider: 'gemini_api',
      geminiApiKey: 'AIzaSyMockInterviewStreamKey',
      geminiModel: 'gemini-4-helium',
      connectionStatus: 'connected',
    };

    const ssePayload = [
      'data: {"candidates":[{"content":{"parts":[{"text":"That is a thoughtful control design. "}]}}]}\n\n',
      'data: {"candidates":[{"content":{"parts":[{"text":"How would you validate off-target effects in your CRISPR edit?"}]}}]}\n\n',
    ].join('');

    globalThis.fetch = (async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(ssePayload));
            controller.close();
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      )) as typeof fetch;

    const deltas: string[] = [];
    const liveRes = await askInterviewFollowUpStream(
      'nature_abstract',
      'Nature / Cell 摘要精读与机理深挖',
      'CRISPR prime editing in crops',
      [],
      'We would use whole-genome sequencing and amplicon deep sequencing alongside mock-transfected controls.',
      geminiConfig,
      { onChunk: (d) => deltas.push(d) }
    );

    expect(deltas.length).toBeGreaterThanOrEqual(2);
    expect(liveRes.reply).toContain('off-target effects');
    expect(liveRes.attribution.isLiveExternal).toBe(true);
    expect(liveRes.attribution.engine).toBe('gemini_api');
  });

  it('scores interview transcripts into structured 3-axis scorecards with polish tips and discriminates depth', async () => {
    const formal = createFreshFormalStudyState();
    const builtinConfig: AiConfig = { ...formal.aiConfig, provider: 'builtin' };

    const weakTurns: InterviewTurn[] = [
      {
        id: 'w-1',
        role: 'professor',
        content: '请结合农学背景说明你如何胜任南大分子生物学实验室课题？',
        createdAt: '2026-12-26T10:00:00.000Z',
      },
      {
        id: 'w-2',
        role: 'candidate',
        content: '我比较喜欢生物，以后会努力学实验。',
        createdAt: '2026-12-26T10:00:30.000Z',
      },
    ];

    const strongTurns: InterviewTurn[] = [
      {
        id: 's-1',
        role: 'professor',
        content: '请结合农学背景说明你如何胜任南大分子生物学实验室课题，以及如何排查连续阴性实验？',
        createdAt: '2026-12-26T10:00:00.000Z',
      },
      {
        id: 's-2',
        role: 'candidate',
        content:
          '第一，西南大学农学训练赋予了我模式植物表型观测与田间统计学功底；第二，针对湿实验衔接，我已完成 RT-qPCR、Western Blot、载体构建及拟南芥农杆菌浸花转化实操，并系统梳理了 ChIP-seq、Co-IP 与 CRISPR 敲除回补等 20 套分子机制验证范式；第三，若连续出现阴性结果，我会立即核查阳性对照与阴性对照、三次生物学重复及试剂批次，先排除技术性假阴性，再结合文献修正科学假说。',
        createdAt: '2026-12-26T10:01:00.000Z',
      },
      {
        id: 's-3',
        role: 'professor',
        content: '在 AlphaFold 普及的当下，湿实验验证的核心价值在哪里？',
        createdAt: '2026-12-26T10:01:20.000Z',
      },
      {
        id: 's-4',
        role: 'candidate',
        content:
          'AlphaFold 擅长预测静态三维构象，但细胞内的翻译后修饰、动态相分离凝聚体以及代谢微扰下的功能因果仍依赖湿实验闭环验证；例如利用 Co-IP 与点突变回补验证关键磷酸化位点对下游通路的因果调控，才能把计算预测转化为可复现的生命科学机理。',
        createdAt: '2026-12-26T10:02:00.000Z',
      },
    ];

    const weakCard = await evaluateInterviewSession(
      'agronomy_pressure',
      '农学跨考南大压力面试',
      weakTurns,
      builtinConfig
    );
    const strongCard = await evaluateInterviewSession(
      'agronomy_pressure',
      '农学跨考南大压力面试',
      strongTurns,
      builtinConfig
    );

    for (const card of [weakCard, strongCard]) {
      expect(card.fluencyScore).toBeGreaterThanOrEqual(35);
      expect(card.fluencyScore).toBeLessThanOrEqual(98);
      expect(card.depthScore).toBeGreaterThanOrEqual(35);
      expect(card.logicScore).toBeGreaterThanOrEqual(35);
      expect(card.overallScore).toBeGreaterThanOrEqual(35);
      expect(['A+', 'A', 'B+', 'B', 'C']).toContain(card.grade);
      expect(card.strengths.length).toBeGreaterThanOrEqual(1);
      expect(card.weaknesses.length).toBeGreaterThanOrEqual(1);
      expect(card.polishTips.length).toBeGreaterThanOrEqual(1);
      expect(card.polishTips[0].original.length).toBeGreaterThan(0);
      expect(card.polishTips[0].improved.length).toBeGreaterThan(0);
      expect(card.polishTips[0].reason.length).toBeGreaterThan(0);
      expect(card.summary.length).toBeGreaterThan(10);
      expect(card.attribution.engine).toBe('builtin');
      expect(card.attribution.isLiveExternal).toBe(false);
    }

    expect(strongCard.overallScore).toBeGreaterThan(weakCard.overallScore);
    expect(strongCard.depthScore).toBeGreaterThan(weakCard.depthScore);
  });
});
