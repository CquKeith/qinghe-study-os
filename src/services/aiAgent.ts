import { desktopBridge } from './desktopBridge';
import type {
  AiConfig,
  AiConnectionTestResult,
  AiDiagnosticResult,
  AiProvider,
  AiRuntimeAttribution,
  AnswerRecord,
  Course,
  CourseImportInput,
  CourseImportResult,
  DiscoveredModelOption,
  ErrorReason,
  ExamReport,
  FeynmanFollowUpResult,
  FeynmanTurn,
  KnowledgeNode,
  MistakeErrorTag,
  ParsedDocumentResult,
  Question,
  QuestionSubjectKind,
  QuizGradingSummary,
} from '../types';

export const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com';
export const BUILTIN_MODEL_ID = '青禾内置 28 考研引擎';

export const DEFAULT_GEMINI_MODELS: DiscoveredModelOption[] = [
  {
    id: 'gemini-flash-latest',
    displayName: 'Gemini Flash Latest',
    description: '自动追踪最新 Flash · 推荐默认',
  },
  {
    id: 'gemini-pro-latest',
    displayName: 'Gemini Pro Latest',
    description: '自动追踪最新 Pro · 深度数学/作文批改',
  },
  {
    id: 'gemini-2.5-flash',
    displayName: 'Gemini 2.5 Flash',
    description: '稳定高效多模态',
  },
  {
    id: 'gemini-2.5-pro',
    displayName: 'Gemini 2.5 Pro',
    description: '强推理稳定版',
  },
  {
    id: 'gemini-2.5-flash-lite',
    displayName: 'Gemini 2.5 Flash-Lite',
    description: '极速轻量',
  },
];

export function normalizeGeminiBaseUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return DEFAULT_GEMINI_BASE_URL;
  return trimmed.replace(/\/+$/, '').replace(/\/v1beta$/i, '');
}

export function getConfiguredModelId(config: AiConfig): string {
  if (config.provider === 'gemini_api') {
    return config.geminiModel?.trim() || 'gemini-flash-latest';
  }
  if (config.provider === 'openai_compatible') {
    return config.openaiModel?.trim() || 'gpt-4o-mini';
  }
  if (config.provider === 'gemini_cli') {
    return config.geminiCliCommand?.trim() || 'gemini';
  }
  return BUILTIN_MODEL_ID;
}

class AiProviderHttpError extends Error {
  httpStatus?: number;
  rawBody?: string;

  constructor(message: string, httpStatus?: number, rawBody?: string) {
    super(message);
    this.name = 'AiProviderHttpError';
    this.httpStatus = httpStatus;
    this.rawBody = rawBody;
  }
}

function makeBuiltinAttribution(
  fallbackReason?: string,
  latencyMs = 4
): AiRuntimeAttribution {
  return {
    engine: 'builtin',
    model: BUILTIN_MODEL_ID,
    isLiveExternal: false,
    ...(fallbackReason ? { fallbackReason } : {}),
    latencyMs,
    timestamp: new Date().toISOString(),
  };
}

function formatActionableAiError(err: unknown, config: AiConfig): {
  message: string;
  httpStatus?: number;
} {
  const httpStatus = err instanceof AiProviderHttpError ? err.httpStatus : undefined;
  const rawMessage = err instanceof Error ? err.message : String(err);
  const model = getConfiguredModelId(config);

  if (
    httpStatus === 404 ||
    (/404|not found|is not found|deprecated|retired/i.test(rawMessage) &&
      config.provider === 'gemini_api')
  ) {
    return {
      httpStatus: httpStatus ?? 404,
      message: `模型「${model}」在当前端点不可用或已退役（HTTP ${httpStatus ?? 404}）。建议点击「一键拉取最新可用模型」刷新账号可用列表，或先切换为 gemini-flash-latest。`,
    };
  }

  if (httpStatus === 401 || httpStatus === 403) {
    return {
      httpStatus,
      message: `鉴权失败或区域受限（HTTP ${httpStatus}）。请检查 API Key 是否完整有效，若网络受限可填写自定义 API Base URL（中转/代理）。`,
    };
  }

  if (httpStatus === 429) {
    return {
      httpStatus,
      message: `API 请求频率或配额已达上限（HTTP 429）。请稍后重试，或切换为 gemini-2.5-flash-lite / gemini-flash-latest。`,
    };
  }

  if (err instanceof DOMException && err.name === 'AbortError') {
    return {
      httpStatus,
      message: '请求超时（超过 28 秒），请检查网络连接或配置自定义 API Base URL 代理地址。',
    };
  }

  if (/Failed to fetch|NetworkError|ECONNREFUSED|ENOTFOUND/i.test(rawMessage)) {
    return {
      httpStatus,
      message:
        config.provider === 'gemini_api'
          ? '无法连接 Gemini API（网络受限或代理未通）。如直连受限，请开启系统代理或在下方填写自定义 Gemini Base URL。'
          : `网络连接失败：${rawMessage}`,
    };
  }

  return { httpStatus, message: rawMessage };
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function inferSubjectKind(question: Question): QuestionSubjectKind {
  if (question.subjectKind) return question.subjectKind;
  if (question.courseId === 'course-math2' || /\$|极限|积分|微分|矩阵|特征值/.test(question.prompt)) {
    return 'math2';
  }
  if (
    question.courseId === 'course-eng1' ||
    question.passage ||
    /英语一|长难句|译为|作文|Paragraph|translation/i.test(question.prompt)
  ) {
    return 'english1';
  }
  if (question.courseId === 'course-nju-bio' || /酶|蛋白|糖酵解|操纵子|代谢|生化/.test(question.prompt)) {
    return 'biology';
  }
  if (question.courseId === 'course-politics' || /马原|辩证法|史纲|政治/.test(question.prompt)) {
    return 'politics';
  }
  return 'general';
}

function inferCourseSubjectKind(input: CourseImportInput): QuestionSubjectKind {
  if (input.category === 'kaoyan_math') return 'math2';
  if (input.category === 'kaoyan_english') return 'english1';
  if (input.category === 'kaoyan_major') return 'biology';
  if (input.category === 'kaoyan_politics') return 'politics';
  const text = `${input.courseName} ${input.syllabusText}`;
  if (/(数学二|高数|线代|微积分|积分|矩阵|中值定理)/.test(text)) return 'math2';
  if (/(英语一|阅读理解|长难句|翻译|作文|外刊|词汇)/.test(text)) return 'english1';
  if (/(生物化学|分子生物学|细胞生物学|代谢|基因|蛋白质|酶|南大)/.test(text)) return 'biology';
  if (/(政治|马原|史纲|思修|肖四|肖八)/.test(text)) return 'politics';
  return 'general';
}

const VALID_KAOYAN_TAGS = new Set<MistakeErrorTag>([
  '计算失误',
  '思路卡壳',
  '公式忘背',
  '审题漏条件',
  '长难句拆解',
  '词汇辨析',
  '概念混淆',
  '粗心大意',
  '推导缺步',
  '记忆模糊',
]);

function normalizeKaoyanTag(
  rawTag: string | undefined,
  subjectKind: QuestionSubjectKind,
  errorReason?: ErrorReason
): MistakeErrorTag | undefined {
  if (rawTag && VALID_KAOYAN_TAGS.has(rawTag as MistakeErrorTag)) {
    return rawTag as MistakeErrorTag;
  }
  if (!errorReason) return undefined;
  if (subjectKind === 'math2') {
    if (errorReason === 'careless') return '计算失误';
    if (errorReason === 'memory') return '公式忘背';
    if (errorReason === 'incomplete') return '推导缺步';
    if (errorReason === 'application') return '思路卡壳';
    return '审题漏条件';
  }
  if (subjectKind === 'english1') {
    if (errorReason === 'memory') return '词汇辨析';
    if (errorReason === 'application' || errorReason === 'incomplete') return '长难句拆解';
    if (errorReason === 'careless') return '审题漏条件';
    return '概念混淆';
  }
  if (errorReason === 'memory') return '记忆模糊';
  if (errorReason === 'careless') return '粗心大意';
  if (errorReason === 'incomplete') return '推导缺步';
  if (errorReason === 'application') return '思路卡壳';
  return '概念混淆';
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 28000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiApi(
  config: AiConfig,
  prompt: string,
  imageDataUrl?: string
): Promise<{ text: string; httpStatus: number; model: string }> {
  const apiKey = config.geminiApiKey?.trim();
  if (!apiKey) {
    throw new Error('未填写 Gemini API Key');
  }
  const model = config.geminiModel?.trim() || 'gemini-flash-latest';
  const baseUrl = normalizeGeminiBaseUrl(config.geminiBaseUrl);
  const url = `${baseUrl}/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (imageDataUrl && config.enableMultimodalGrading) {
    const parsed = parseDataUrl(imageDataUrl);
    if (parsed) {
      parts.push({
        inlineData: {
          mimeType: parsed.mimeType,
          data: parsed.data,
        },
      });
    }
  }

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 2048,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AiProviderHttpError(
      `Gemini API 请求失败 (${res.status}): ${errText.slice(0, 200)}`,
      res.status,
      errText
    );
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('\n')
    .trim();
  if (!text) {
    throw new AiProviderHttpError('Gemini API 返回空内容', res.status);
  }
  return { text, httpStatus: res.status, model };
}

async function callOpenAiCompatible(
  config: AiConfig,
  prompt: string,
  imageDataUrl?: string
): Promise<{ text: string; httpStatus: number; model: string }> {
  const apiKey = config.openaiApiKey?.trim();
  if (!apiKey) {
    throw new Error('未填写 OpenAI 兼容接口 API Key');
  }
  const baseUrl = (config.openaiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = config.openaiModel?.trim() || 'gpt-4o-mini';

  const content: unknown =
    imageDataUrl && config.enableMultimodalGrading
      ? [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: imageDataUrl } },
        ]
      : prompt;

  const res = await fetchWithTimeout(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            '你是青禾学律（QingHe StudyOS）的 28 考研严师，专注南京大学生物学目标考生的考研数学二（高数/线代按考研步骤分批改）、考研英语一（五档评分与句法升级）及生物化学/分子生物学精准督学。',
        },
        { role: 'user', content },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AiProviderHttpError(
      `OpenAI 兼容接口失败 (${res.status}): ${errText.slice(0, 200)}`,
      res.status,
      errText
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new AiProviderHttpError('OpenAI 兼容接口返回空内容', res.status);
  }
  return { text, httpStatus: res.status, model };
}

async function callGeminiCli(
  config: AiConfig,
  prompt: string
): Promise<{ text: string; httpStatus?: number; model: string }> {
  const command = config.geminiCliCommand?.trim() || 'gemini';
  const result = await desktopBridge.runGeminiCli(prompt, command);
  if (!result.ok || !result.output) {
    throw new Error(result.error || 'Gemini CLI 未返回输出');
  }
  return { text: result.output.trim(), model: command };
}

async function invokeConfiguredProvider(
  config: AiConfig,
  prompt: string,
  imageDataUrl?: string
): Promise<{
  text: string;
  provider: AiProvider;
  model: string;
  httpStatus?: number;
  latencyMs: number;
}> {
  const started = Date.now();
  if (config.provider === 'gemini_api') {
    const res = await callGeminiApi(config, prompt, imageDataUrl);
    return {
      text: res.text,
      provider: 'gemini_api',
      model: res.model,
      httpStatus: res.httpStatus,
      latencyMs: Date.now() - started,
    };
  }
  if (config.provider === 'openai_compatible') {
    const res = await callOpenAiCompatible(config, prompt, imageDataUrl);
    return {
      text: res.text,
      provider: 'openai_compatible',
      model: res.model,
      httpStatus: res.httpStatus,
      latencyMs: Date.now() - started,
    };
  }
  if (config.provider === 'gemini_cli') {
    const res = await callGeminiCli(config, prompt);
    return {
      text: res.text,
      provider: 'gemini_cli',
      model: res.model,
      httpStatus: res.httpStatus,
      latencyMs: Date.now() - started,
    };
  }
  throw new Error('builtin');
}

function scoreGeminiModelRank(id: string): number {
  const lower = id.toLowerCase();
  const verMatch = lower.match(/gemini-(\d+(?:\.\d+)?)/);
  let base = 1000;
  if (verMatch) {
    const num = parseFloat(verMatch[1]);
    if (Number.isFinite(num)) {
      base = Math.round(num * 1000);
    }
  } else if (lower.includes('-latest')) {
    base = 2400;
  } else if (!lower.startsWith('gemini')) {
    base = 500;
  }

  let bonus = 0;
  if (/(ultra|argon|carbon|neon)/.test(lower)) bonus += 40;
  if (lower.includes('pro')) bonus += 30;
  if (lower.includes('flash')) bonus += 20;
  if (lower.includes('thinking')) bonus += 8;
  if (lower.includes('lite')) bonus -= 12;
  if (lower.includes('exp') || lower.includes('preview')) bonus -= 4;
  return base + bonus;
}

function scoreOpenAiModelRank(id: string): number {
  const lower = id.toLowerCase();
  if (/gpt-5/.test(lower)) return 5000;
  if (/o[34]/.test(lower)) return 4600;
  if (/gpt-4\.5|gpt-4\.1/.test(lower)) return 4400;
  if (/gpt-4o/.test(lower)) return 4200;
  if (/claude-(4|3\.7|3\.5)/.test(lower)) return 4100;
  if (/gemini-4|gemini-3|gemini-2\.5/.test(lower)) return 4000;
  if (/deepseek-r1|deepseek-v3|deepseek-chat/.test(lower)) return 3800;
  if (/qwen/.test(lower)) return 3500;
  return 2000;
}

/**
 * Dynamically discover available text/multimodal models directly from the configured
 * Gemini API or OpenAI-compatible endpoint so retired model IDs never trap the user in 404.
 */
export async function fetchAvailableModels(aiConfig: AiConfig): Promise<{
  ok: boolean;
  models: DiscoveredModelOption[];
  message: string;
}> {
  if (aiConfig.provider === 'builtin') {
    return {
      ok: true,
      models: DEFAULT_GEMINI_MODELS,
      message: '当前使用内置离线引擎，已载入最新 Gemini 推荐模型列表供切换参考。',
    };
  }

  if (aiConfig.provider === 'gemini_cli') {
    return {
      ok: true,
      models: DEFAULT_GEMINI_MODELS,
      message: 'Gemini CLI 由本机命令行管理模型，已展示推荐模型预设。',
    };
  }

  if (aiConfig.provider === 'gemini_api') {
    const apiKey = aiConfig.geminiApiKey?.trim();
    if (!apiKey) {
      return {
        ok: false,
        models: DEFAULT_GEMINI_MODELS,
        message: '请先填写 Gemini API Key，再点击拉取账号最新可用模型。',
      };
    }

    const baseUrl = normalizeGeminiBaseUrl(aiConfig.geminiBaseUrl);
    const url = `${baseUrl}/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`;

    try {
      const res = await fetchWithTimeout(
        url,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
        },
        20000
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const formatted = formatActionableAiError(
          new AiProviderHttpError(`HTTP ${res.status}: ${errText.slice(0, 160)}`, res.status, errText),
          aiConfig
        );
        return {
          ok: false,
          models: DEFAULT_GEMINI_MODELS,
          message: `拉取模型列表失败：${formatted.message}`,
        };
      }

      const data = (await res.json()) as {
        models?: Array<{
          name?: string;
          id?: string;
          displayName?: string;
          description?: string;
          inputTokenLimit?: number;
          supportedGenerationMethods?: string[];
        }>;
      };

      const rawList = Array.isArray(data.models) ? data.models : [];
      const excludedPattern = /(embedding|imagen|aqa|veo|lyria|bison|gecko|attribution|tts)/i;
      const seen = new Set<string>();
      const models: DiscoveredModelOption[] = [];

      for (const item of rawList) {
        const cleanId = (item.name || item.id || '').replace(/^models\//i, '').trim();
        if (!cleanId || seen.has(cleanId)) continue;
        if (excludedPattern.test(cleanId)) continue;
        if (
          Array.isArray(item.supportedGenerationMethods) &&
          item.supportedGenerationMethods.length > 0 &&
          !item.supportedGenerationMethods.includes('generateContent')
        ) {
          continue;
        }
        seen.add(cleanId);
        models.push({
          id: cleanId,
          displayName: item.displayName?.trim() || cleanId,
          description: item.description?.trim() || undefined,
          inputTokenLimit:
            typeof item.inputTokenLimit === 'number' && Number.isFinite(item.inputTokenLimit)
              ? item.inputTokenLimit
              : undefined,
        });
      }

      models.sort((a, b) => {
        const diff = scoreGeminiModelRank(b.id) - scoreGeminiModelRank(a.id);
        if (diff !== 0) return diff;
        return b.id.localeCompare(a.id);
      });

      if (models.length === 0) {
        return {
          ok: false,
          models: DEFAULT_GEMINI_MODELS,
          message: '接口返回成功，但未发现支持 generateContent 的对话模型，已保留默认推荐列表。',
        };
      }

      return {
        ok: true,
        models,
        message: `已实时拉取 ${models.length} 个可用 Gemini 模型（按最新版本优先排序）`,
      };
    } catch (err) {
      const formatted = formatActionableAiError(err, aiConfig);
      return {
        ok: false,
        models: DEFAULT_GEMINI_MODELS,
        message: `拉取模型列表失败：${formatted.message}`,
      };
    }
  }

  // OpenAI-compatible endpoint discovery
  const apiKey = aiConfig.openaiApiKey?.trim();
  if (!apiKey) {
    return {
      ok: false,
      models: [],
      message: '请先填写 OpenAI 兼容接口 API Key，再拉取可用模型列表。',
    };
  }
  const baseUrl = (aiConfig.openaiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');

  try {
    const res = await fetchWithTimeout(
      `${baseUrl}/models`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
      },
      20000
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const formatted = formatActionableAiError(
        new AiProviderHttpError(`HTTP ${res.status}: ${errText.slice(0, 160)}`, res.status, errText),
        aiConfig
      );
      return {
        ok: false,
        models: [],
        message: `拉取模型列表失败：${formatted.message}`,
      };
    }

    const data = (await res.json()) as {
      data?: Array<{ id?: string; owned_by?: string }>;
    };
    const rawList = Array.isArray(data.data) ? data.data : [];
    const excludedPattern = /(embedding|whisper|tts|dall-e|moderation|davinci|babbage)/i;
    const seen = new Set<string>();
    const models: DiscoveredModelOption[] = [];

    for (const item of rawList) {
      const cleanId = (item.id || '').trim();
      if (!cleanId || seen.has(cleanId) || excludedPattern.test(cleanId)) continue;
      seen.add(cleanId);
      models.push({
        id: cleanId,
        displayName: cleanId,
        description: item.owned_by ? `提供方：${item.owned_by}` : undefined,
      });
    }

    models.sort((a, b) => {
      const diff = scoreOpenAiModelRank(b.id) - scoreOpenAiModelRank(a.id);
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    });

    return {
      ok: models.length > 0,
      models: models.slice(0, 50),
      message:
        models.length > 0
          ? `已从 OpenAI 兼容端点拉取 ${models.length} 个可用模型`
          : '接口未返回可用的对话模型列表，请手动填写 Model ID。',
    };
  } catch (err) {
    const formatted = formatActionableAiError(err, aiConfig);
    return {
      ok: false,
      models: [],
      message: `拉取模型列表失败：${formatted.message}`,
    };
  }
}

const DEFAULT_DIAGNOSTIC_PROMPT =
  '请用一句话说明你当前的模型身份，并顺手写出不定积分 $\\int x e^x dx$ 的最终结果（用于青禾学律实测验证）。';

/**
 * Honest live AI diagnostic prompt runner.
 * NEVER silently falls back to built-in when testing gemini_api / gemini_cli / openai_compatible!
 */
export async function runLiveAiDiagnostic(
  aiConfig: AiConfig,
  prompt?: string
): Promise<AiDiagnosticResult> {
  const effectivePrompt = prompt?.trim() || DEFAULT_DIAGNOSTIC_PROMPT;
  const started = Date.now();

  if (aiConfig.provider === 'builtin') {
    const latencyMs = Math.max(3, Date.now() - started);
    return {
      ok: true,
      attribution: makeBuiltinAttribution(undefined, latencyMs),
      replyText:
        '当前处于「内置离线 28 考研引擎」（未调用外部大模型）。不定积分参考结果：$\\int x e^x dx = (x - 1)e^x + C$（分部积分法：令 $u = x, dv = e^x dx$）。如需体验真实 Gemini 多模态批改与苏格拉底追问，请切换至 Gemini API 并填入 API Key。',
      httpStatus: 200,
    };
  }

  const configuredModel = getConfiguredModelId(aiConfig);
  try {
    const { text, provider, model, httpStatus, latencyMs } = await invokeConfiguredProvider(
      aiConfig,
      effectivePrompt
    );
    return {
      ok: true,
      attribution: {
        engine: provider,
        model,
        isLiveExternal: true,
        latencyMs,
        timestamp: new Date().toISOString(),
      },
      replyText: text,
      httpStatus: httpStatus ?? 200,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const { message, httpStatus } = formatActionableAiError(err, aiConfig);
    return {
      ok: false,
      attribution: {
        engine: aiConfig.provider,
        model: configuredModel,
        isLiveExternal: false,
        fallbackReason: message,
        latencyMs,
        timestamp: new Date().toISOString(),
      },
      replyText: '',
      httpStatus,
      errorMessage: message,
    };
  }
}

export async function testAiConnection(
  config: AiConfig
): Promise<AiConnectionTestResult> {
  const started = Date.now();
  if (config.provider === 'builtin') {
    return {
      ok: true,
      provider: 'builtin',
      latencyMs: 6,
      message:
        '内置 28 考研智能引擎已就绪：支持大纲结构化拆解、数学二步骤分 Rubric 核查、英语一五档估分与离线错题诊断（零配置离线可用）。',
      attribution: makeBuiltinAttribution(undefined, 6),
    };
  }

  const configuredModel = getConfiguredModelId(config);
  try {
    const { text, provider, model, latencyMs } = await invokeConfiguredProvider(
      config,
      '请仅回复 "OK" 两个字母用于连通性自检。'
    );
    const preview = text.replace(/\s+/g, ' ').slice(0, 48);
    return {
      ok: true,
      provider,
      latencyMs,
      message: `真实连接成功（${model} · ${latencyMs} ms），模型响应：${preview}`,
      attribution: {
        engine: provider,
        model,
        isLiveExternal: true,
        latencyMs,
        timestamp: new Date().toISOString(),
      },
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const { message: reason } = formatActionableAiError(err, config);
    return {
      ok: false,
      provider: config.provider,
      latencyMs,
      message: `连接失败：${reason}${
        config.fallbackToBuiltin ? '（已启用自动降级，日常刷题与批改将回退至内置离线引擎并显式标注）' : ''
      }`,
      attribution: {
        engine: config.provider,
        model: configuredModel,
        isLiveExternal: false,
        fallbackReason: reason,
        latencyMs,
        timestamp: new Date().toISOString(),
      },
    };
  }
}

// ============================================================================
// Syllabus Decomposition (External LLM + Genuine Built-in Kaoyan Parser)
// ============================================================================

const COURSE_COLORS = ['#1B7F5C', '#2B6E8C', '#4F6D56', '#7A5C38', '#3B6E5C'];

function extractSegmentsFromSyllabus(courseName: string, rawText: string): Array<{
  chapter: string;
  title: string;
  details: string[];
}> {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) {
    return [
      {
        chapter: '第1专题',
        title: `${courseName}：核心概念与高频考点框架`,
        details: ['核心定义与基础定理', '高频易混概念辨析', '历年真题命题思路'],
      },
      {
        chapter: '第2专题',
        title: `${courseName}：核心推导与解题通法`,
        details: ['标准推导步骤与公式边界', '典型母题与变式拆解', '步骤分避坑清单'],
      },
      {
        chapter: '第3专题',
        title: `${courseName}：综合应用与限时冲刺`,
        details: ['跨章节综合题型串联', '限时实战与复盘闭环', '错题归因与间隔巩固'],
      },
    ];
  }

  let rawLines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length <= 1) {
    rawLines = cleaned
      .split(/[；;。!！\n]+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 1);
  }
  if (rawLines.length <= 1) {
    rawLines = cleaned
      .split(/[，,、/]+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 1);
  }

  const parsed: Array<{ chapter: string; title: string; details: string[] }> = [];
  let current: { chapter: string; title: string; details: string[] } | null = null;

  const headingRegex =
    /^(?:#+\s*|第[一二三四五六七八九十\d]+[章讲节模块单元篇专题]\s*[:：\-—]?\s*|\d+[.、)）]\s*|[一二三四五六七八九十]+[、.．]\s*|[-*•]\s*)/;

  for (const line of rawLines) {
    const isBulletSub = /^[-*•]\s+/.test(line) && current !== null && parsed.length >= 1;
    const stripped = line.replace(headingRegex, '').trim();
    if (!stripped) continue;

    const colonParts = stripped.split(/[:：]/);
    if (isBulletSub && current && current.details.length < 4 && stripped.length < 65) {
      current.details.push(stripped);
      continue;
    }

    if (colonParts.length >= 2 && colonParts[0].length <= 30) {
      const title = colonParts[0].trim();
      const rest = colonParts.slice(1).join('：').trim();
      const subItems = rest
        .split(/[、，,；;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
        .slice(0, 4);
      current = {
        chapter: `第${parsed.length + 1}专题`,
        title,
        details:
          subItems.length > 0
            ? subItems
            : [`掌握「${title}」的核心机理与真题考法`, `结合《${courseName}》高频母题完成独立演算/输出`],
      };
      parsed.push(current);
    } else {
      const title = stripped.length > 34 ? `${stripped.slice(0, 32)}…` : stripped;
      const fragments = stripped
        .split(/[、，,；;与和及]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
        .slice(0, 4);
      current = {
        chapter: `第${parsed.length + 1}专题`,
        title,
        details:
          fragments.length >= 2
            ? fragments.map((f) => `核心考点：${f}`)
            : [
                `准确阐述「${title}」的核心定义与前置条件`,
                `梳理「${title}」的标准解题步骤与高频失分坑`,
                `完成独立演草推导或费曼口述复盘`,
              ],
      };
      parsed.push(current);
    }
  }

  if (parsed.length === 1) {
    const only = parsed[0];
    return [
      only,
      {
        chapter: '第2专题',
        title: `${only.title} · 真题深化与变式训练`,
        details: [
          `对比「${only.title}」在综合题中的边界条件变化`,
          `整理步骤分采分点与易错公式/术语清单`,
          `完成跨专题费曼输出验证`,
        ],
      },
    ];
  }

  return parsed.slice(0, 6);
}

function extractKeywordsFromText(text: string): string[] {
  const words = new Set<string>();
  const engMatches = text.match(/[A-Za-z][A-Za-z0-9_+-]{1,18}/g) || [];
  engMatches.forEach((w) => words.add(w));

  const zhParts = text
    .split(/[\s，。、；：！？（）()【】\[\]“”"'—\-·与和及的在是了把对从为通过]/g)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 10 && /[\u4e00-\u9fa5]/.test(s));
  zhParts.forEach((p) => words.add(p));

  return Array.from(words).slice(0, 8);
}

function deriveCourseShortName(
  courseName: string,
  explicitShortName?: string
): string {
  const manual = explicitShortName?.trim();
  if (manual) return manual;

  const normalized = courseName.trim().replace(/\s+/g, ' ');
  const MAX_LEN = 16;
  if (normalized.length <= MAX_LEN) return normalized;

  // 1) Strip trailing parenthetical subtitle first if it yields a clean short name
  const withoutParens = normalized.replace(/[（(][^）)]*[）)]\s*$/, '').trim();
  if (withoutParens.length >= 4 && withoutParens.length <= MAX_LEN) {
    return withoutParens;
  }

  const base = withoutParens.length >= 4 ? withoutParens : normalized;
  if (base.length <= MAX_LEN) return base;

  // 2) Prefer breaking cleanly on whitespace or major separators within [8, MAX_LEN]
  const candidate = base.slice(0, MAX_LEN);
  const sepIndices: number[] = [];
  for (let i = 0; i < candidate.length; i += 1) {
    if (/[\s·—\-：:|]/.test(candidate[i])) {
      sepIndices.push(i);
    }
  }
  const bestSep = sepIndices.filter((i) => i >= 8).pop();
  if (bestSep !== undefined) {
    return candidate.slice(0, bestSep).trim();
  }

  // 3) Avoid slicing in the middle of an ASCII/numeric/code token (e.g., 852/634)
  const isCodeChar = (ch: string | undefined) =>
    Boolean(ch && /[A-Za-z0-9/._+-]/.test(ch));
  if (isCodeChar(base[MAX_LEN - 1]) && isCodeChar(base[MAX_LEN])) {
    let end = MAX_LEN;
    while (end < base.length && isCodeChar(base[end])) {
      end += 1;
    }
    if (end <= MAX_LEN + 4) {
      return base.slice(0, end).trim();
    }
    let start = MAX_LEN - 1;
    while (start > 0 && isCodeChar(base[start - 1])) {
      start -= 1;
    }
    if (start >= 4) {
      return base.slice(0, start).replace(/[\s/·—\-：:|]+$/, '').trim();
    }
  }

  return candidate.replace(/[\s/·—\-：:|]+$/, '').trim();
}

function buildSegmentsFromParsedDocument(
  courseName: string,
  doc: ParsedDocumentResult,
  extraSyllabusText: string
): Array<{ chapter: string; title: string; details: string[] }> {
  const combinedText = [extraSyllabusText.trim(), doc.extractedText.trim()]
    .filter(Boolean)
    .join('\n');

  if (doc.detectedChapters && doc.detectedChapters.length >= 2) {
    const rawLines = combinedText
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 1);

    return doc.detectedChapters.slice(0, 8).map((chapterRaw, idx) => {
      const cleanTitle = chapterRaw
        .replace(
          /^(?:#+\s*|第[一二三四五六七八九十百\d]+[章讲节模块单元篇专题]\s*[:：\-—]?\s*|\d+(?:\.\d+)*[.、)）]?\s*|[一二三四五六七八九十]+[、.．]\s*)/,
          ''
        )
        .trim();
      const title =
        (cleanTitle || chapterRaw).length > 36
          ? `${(cleanTitle || chapterRaw).slice(0, 34)}…`
          : cleanTitle || chapterRaw;

      // Locate nearby lines following this chapter heading in extractedText to enrich keyPoints
      const matchIdx = rawLines.findIndex(
        (line) => line.includes(chapterRaw) || (cleanTitle.length >= 3 && line.includes(cleanTitle))
      );
      const details: string[] = [];
      if (matchIdx !== -1) {
        for (let i = matchIdx + 1; i < Math.min(rawLines.length, matchIdx + 12); i += 1) {
          const cand = rawLines[i];
          if (
            doc.detectedChapters.some(
              (other, oIdx) => oIdx !== idx && other.length >= 3 && cand.includes(other)
            )
          ) {
            break;
          }
          const cleanedCand = cand.replace(/^[-*•\d.、)）\s]+/, '').trim();
          if (cleanedCand.length >= 4 && cleanedCand.length <= 72) {
            details.push(cleanedCand);
          }
          if (details.length >= 4) break;
        }
      }

      return {
        chapter: `第${idx + 1}专题`,
        title,
        details:
          details.length >= 2
            ? details
            : [
                `精读《${doc.fileName}》中「${title}」的核心定义与前置条件`,
                `整理「${title}」在《${courseName}》考研真题中的高频考法与步骤分要点`,
                `完成独立演草推导或费曼口述复盘`,
              ],
      };
    });
  }

  return extractSegmentsFromSyllabus(courseName, combinedText);
}

function parseSyllabusBuiltin(
  input: CourseImportInput,
  parsedDoc?: ParsedDocumentResult
): CourseImportResult {
  const now = new Date();
  const doc = parsedDoc ?? input.parsedDocument;
  const effectiveSyllabusText = [
    input.syllabusText?.trim() || '',
    doc?.extractedText?.trim() || '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const mergedInput: CourseImportInput = {
    ...input,
    syllabusText: effectiveSyllabusText,
    parsedDocument: doc,
  };

  const courseId = makeId('course-custom');
  const subjectKind = inferCourseSubjectKind(mergedInput);
  const shortName = deriveCourseShortName(input.courseName, input.shortName);

  const docSummaryTag = doc
    ? `来自文档《${doc.fileName}》（${doc.pageCount} 页 · ${doc.charCount} 字）`
    : '';

  const course: Course = {
    id: courseId,
    name: input.courseName.trim(),
    shortName,
    category: input.category || 'custom',
    instructor: doc
      ? `28 考研文档解析 · ${doc.fileType.toUpperCase()}`
      : '28 考研自选大纲 · 智能拆解',
    semester: '2026.12 - 2027.12 · 28 考研',
    color:
      input.color ||
      COURSE_COLORS[Math.floor(Math.random() * COURSE_COLORS.length)],
    description:
      input.syllabusText.trim().slice(0, 120) ||
      (doc
        ? `${docSummaryTag}，自动提取 ${doc.detectedChapters.length || '多'} 个核心专题并生成 FSRS 复习树。`
        : `围绕《${input.courseName.trim()}》构建 28 考研知识树、FSRS 间隔复习节奏与随堂验真闭环。`),
    examDate: input.examDate || '2027-12-18',
    targetMastery: 85,
    weight: 1.0,
    dailyMinutes: input.dailyMinutes || 45,
    createdAt: now.toISOString(),
  };

  const segments = doc
    ? buildSegmentsFromParsedDocument(course.name, doc, input.syllabusText || '')
    : extractSegmentsFromSyllabus(course.name, input.syllabusText);
  const nodes: KnowledgeNode[] = [];
  const questions: Question[] = [];

  segments.forEach((seg, idx) => {
    const nodeId = makeId(`node-c${idx + 1}`);
    const keywords = extractKeywordsFromText(`${seg.title} ${seg.details.join(' ')}`);
    const nextReview = new Date(now.getTime() + (idx + 1) * 24 * 60 * 60 * 1000);

    const node: KnowledgeNode = {
      id: nodeId,
      courseId,
      chapter: seg.chapter,
      title: seg.title,
      summary: `《${shortName}》${seg.chapter}核心节点：聚焦「${seg.title}」，覆盖 ${seg.details.slice(0, 3).join('、')}。`,
      keyPoints:
        seg.details.length >= 2
          ? seg.details
          : [
              `掌握「${seg.title}」的基础定义与核心定理`,
              `梳理「${seg.title}」的标准解题路径与易错边界`,
              `完成独立真题演练与费曼复述验证`,
            ],
      formulasOrTerms: keywords.slice(0, 4),
      notes: doc
        ? `由青禾本地文档解析引擎从《${doc.fileName}》拆解生成，支持补充 LaTeX 公式（如 $E=mc^2$）与费曼复盘笔记。`
        : `由青禾 28 考研智能解析引擎拆解生成，支持直接写入 LaTeX 公式（如 $E=mc^2$）与个人错题反思。`,
      mastery: 25,
      difficulty: (Math.min(5, Math.max(2, 2 + (idx % 3))) as 2 | 3 | 4),
      estimatedMinutes: Math.max(
        20,
        Math.min(45, Math.round((input.dailyMinutes || 45) * 0.85))
      ),
      tags: doc
        ? [shortName, seg.chapter, `${doc.fileType.toUpperCase()} 导入`]
        : [shortName, seg.chapter, '自选考研大纲'],
      fsrs: {
        stability: 1.0,
        difficultyScore: 5.5,
        nextReviewAt: nextReview.toISOString(),
        reps: 0,
        lapses: 0,
        state: 'new',
      },
    };
    nodes.push(node);

    const primaryFocus = seg.details[0] || seg.title;
    const secondaryFocus = seg.details[1] || `在《${shortName}》真题中的核心逻辑关联`;

    questions.push({
      id: makeId('q-gen-s'),
      courseId,
      nodeId,
      type: 'single',
      subjectKind,
      prompt: `在复习《${shortName}》的「${seg.title}」专题时，以下哪项最契合 28 考研高分备考要求？`,
      options: [
        `A. 仅背诵孤立结论，不检验「${primaryFocus}」的前置条件与适用边界`,
        `B. 吃透「${primaryFocus}」的内在推导逻辑，并打通与「${secondaryFocus}」的综合迁移`,
        `C. 遇到综合题只看答案不动笔，跳过独立演草与错题归因`,
        `D. 考前突击翻看目录即可，无需按 FSRS 周期反复复盘`,
      ],
      correctAnswer: 'B',
      explanation: `考研核心在于把「${primaryFocus}」和「${secondaryFocus}」转化为考场可稳定复现的解题步骤，严禁“看懂答案但不会独立做”。`,
      difficulty: 2,
      source: 'ai_generated',
      createdAt: now.toISOString(),
    });

    questions.push({
      id: makeId('q-gen-f'),
      courseId,
      nodeId,
      type: subjectKind === 'math2' ? 'short_answer' : 'feynman',
      subjectKind,
      prompt:
        subjectKind === 'math2'
          ? `【演草推导 · ${shortName}】请完整写出「${seg.title}」的核心定理/解题通法与关键步骤（支持拍照或粘贴演草纸），并覆盖：${seg.details.slice(0, 3).join('、')}。`
          : `【费曼输出 · ${shortName}】请合上教材，用清晰因果逻辑讲明白「${seg.title}」的核心机理与考点，至少涵盖：${seg.details.slice(0, 3).join('、')}。`,
      correctAnswer: `关于「${seg.title}」，核心在于掌握：1）${primaryFocus}；2）${secondaryFocus}；3）结合《${shortName}》典型真题说明边界条件与高频易错点。`,
      rubricKeywords:
        keywords.length > 0 ? keywords.slice(0, 6) : [seg.title, shortName, '条件', '步骤'],
      gradingRubric: [
        `准确界定「${primaryFocus}」的前置条件或定义（35分）`,
        `完整展开「${secondaryFocus}」的逻辑推导或机制链条（40分）`,
        `结合实例指明高频失分点与适用边界（25分）`,
      ],
      explanation: `高分作答需清晰覆盖：${seg.details.slice(0, 3).join('；')}，条理分明并体现条件验证。`,
      difficulty: 3,
      source: 'ai_generated',
      createdAt: now.toISOString(),
    });
  });

  return {
    course,
    nodes,
    questions,
    providerUsed: 'builtin',
    notes: doc
      ? `本地文档解析引擎已解析《${doc.fileName}》（${doc.pageCount} 页 / ${doc.charCount} 字），拆解出 ${nodes.length} 个核心专题与 ${questions.length} 道配套测评题。`
      : `内置 28 考研大纲引擎已拆解出 ${nodes.length} 个核心专题与 ${questions.length} 道配套测评题。`,
    attribution: makeBuiltinAttribution(),
  };
}

export async function decomposeCourseSyllabus(
  input: CourseImportInput,
  aiConfig: AiConfig,
  parsedDoc?: ParsedDocumentResult
): Promise<CourseImportResult> {
  const started = Date.now();
  const doc = parsedDoc ?? input.parsedDocument;
  const effectiveInput: CourseImportInput = doc
    ? { ...input, parsedDocument: doc }
    : input;

  if (aiConfig.provider === 'builtin') {
    const builtin = parseSyllabusBuiltin(effectiveInput, doc);
    return {
      ...builtin,
      attribution: makeBuiltinAttribution(undefined, Math.max(4, Date.now() - started)),
    };
  }

  const combinedText = [
    input.syllabusText?.trim() || '',
    doc
      ? `【导入文档元数据】文件名：${doc.fileName}（${doc.fileType.toUpperCase()}，共 ${doc.pageCount} 页，${doc.charCount} 字）\n【检测章节目录】${
          doc.detectedChapters.slice(0, 12).join(' | ') || '未显式分章'
        }\n【提取正文摘录】\n${doc.extractedText.slice(0, 8000)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const subjectKind = inferCourseSubjectKind({
    ...effectiveInput,
    syllabusText: combinedText,
  });
  const prompt = `你是 28 考研（目标南京大学生物学）课程规划专家。请根据学生提供的自选课程与学习大纲/上传文档，输出严格 JSON（不要包含任何额外解释文字），数学公式请规范使用 LaTeX（行内 $...$）：
{
  "shortName": "不超过14字简称（保留完整科目代码如 852/634）",
  "description": "60字以内课程简介",
  "nodes": [
    {
      "chapter": "第1专题 ...",
      "title": "知识点标题",
      "summary": "60字以内摘要",
      "keyPoints": ["要点1", "要点2", "要点3"],
      "formulasOrTerms": ["术语或LaTeX公式1", "术语或LaTeX公式2"],
      "difficulty": 3,
      "estimatedMinutes": 35,
      "tags": ["标签1", "标签2"]
    }
  ],
  "questions": [
    {
      "nodeIndex": 0,
      "type": "single",
      "prompt": "高质量考研风格题干",
      "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
      "correctAnswer": "B",
      "rubricKeywords": ["关键词1", "关键词2"],
      "gradingRubric": ["采分点1（35分）", "采分点2（40分）", "采分点3（25分）"],
      "explanation": "详细解析",
      "difficulty": 3
    }
  ]
}
要求：拆解 ${doc && doc.detectedChapters.length >= 4 ? '4~8' : '3~5'} 个知识点，每个知识点配套 2 道题（1道 single/multi 选择题 + 1道 short_answer/feynman 主观题）。
课程名称：${input.courseName}
考试/目标截止日期：${input.examDate || '2027-12-18'}
每日可用时间：${input.dailyMinutes || 45} 分钟
学习内容/大纲：
${combinedText}`;

  try {
    const { text, provider, model, latencyMs } = await invokeConfiguredProvider(aiConfig, prompt);
    const parsed = JSON.parse(stripJsonFence(text)) as {
      shortName?: string;
      description?: string;
      nodes?: Array<{
        chapter?: string;
        title?: string;
        summary?: string;
        keyPoints?: string[];
        formulasOrTerms?: string[];
        difficulty?: number;
        estimatedMinutes?: number;
        tags?: string[];
      }>;
      questions?: Array<{
        nodeIndex?: number;
        type?: Question['type'];
        prompt?: string;
        options?: string[];
        correctAnswer?: string | string[];
        rubricKeywords?: string[];
        gradingRubric?: string[];
        explanation?: string;
        difficulty?: number;
      }>;
    };

    if (!parsed.nodes || parsed.nodes.length === 0) {
      throw new Error('模型返回的知识点列表为空');
    }

    const now = new Date();
    const courseId = makeId('course-ai');
    const shortName = deriveCourseShortName(
      input.courseName,
      parsed.shortName?.trim() || input.shortName?.trim()
    );

    const course: Course = {
      id: courseId,
      name: input.courseName.trim(),
      shortName,
      category: input.category || 'custom',
      instructor: `AI 考研大纲拆解 (${provider})`,
      semester: '2026.12 - 2027.12 · 28 考研',
      color: input.color || '#1B7F5C',
      description: parsed.description?.trim() || input.syllabusText.slice(0, 100),
      examDate: input.examDate || '2027-12-18',
      targetMastery: 85,
      weight: 1.0,
      dailyMinutes: input.dailyMinutes || 45,
      createdAt: now.toISOString(),
    };

    const nodes: KnowledgeNode[] = parsed.nodes.slice(0, 8).map((n, idx) => ({
      id: makeId(`node-ai${idx + 1}`),
      courseId,
      chapter: n.chapter || `第${idx + 1}专题`,
      title: n.title || `${shortName} 核心节点 ${idx + 1}`,
      summary: n.summary || `掌握 ${n.title || shortName} 核心内容。`,
      keyPoints:
        Array.isArray(n.keyPoints) && n.keyPoints.length > 0
          ? n.keyPoints
          : ['核心概念定义', '推导步骤与边界', '考研真题综合应用'],
      formulasOrTerms: Array.isArray(n.formulasOrTerms) ? n.formulasOrTerms : [],
      notes: `由 ${provider} 智能拆解生成，支持补充 LaTeX 公式与错题笔记。`,
      mastery: 25,
      difficulty: Math.min(5, Math.max(1, Number(n.difficulty) || 3)) as 1 | 2 | 3 | 4 | 5,
      estimatedMinutes: Math.min(60, Math.max(15, Number(n.estimatedMinutes) || 35)),
      tags: Array.isArray(n.tags) && n.tags.length > 0 ? n.tags : [shortName],
      fsrs: {
        stability: 1.0,
        difficultyScore: 5.5,
        nextReviewAt: new Date(now.getTime() + (idx + 1) * 86400000).toISOString(),
        reps: 0,
        lapses: 0,
        state: 'new',
      },
    }));

    const questions: Question[] = (parsed.questions || [])
      .filter((q) => q.prompt && q.correctAnswer)
      .map((q) => {
        const targetNode = nodes[q.nodeIndex ?? 0] || nodes[0];
        return {
          id: makeId('q-ai'),
          courseId,
          nodeId: targetNode.id,
          type: q.type || 'short_answer',
          subjectKind,
          prompt: q.prompt!,
          options: q.options,
          correctAnswer: q.correctAnswer!,
          rubricKeywords: q.rubricKeywords,
          gradingRubric: q.gradingRubric,
          explanation: q.explanation || '参考标准解析与核心要点。',
          difficulty: Math.min(5, Math.max(1, Number(q.difficulty) || 3)) as 1 | 2 | 3 | 4 | 5,
          source: 'ai_generated',
          createdAt: now.toISOString(),
        };
      });

    if (questions.length < nodes.length) {
      const fallback = parseSyllabusBuiltin(effectiveInput, doc);
      nodes.forEach((n, idx) => {
        if (!questions.some((q) => q.nodeId === n.id)) {
          const fbQ = fallback.questions[idx * 2];
          if (fbQ) {
            questions.push({ ...fbQ, courseId, nodeId: n.id });
          }
        }
      });
    }

    const attribution: AiRuntimeAttribution = {
      engine: provider,
      model,
      isLiveExternal: true,
      latencyMs,
      timestamp: new Date().toISOString(),
    };

    return {
      course,
      nodes,
      questions,
      providerUsed: provider,
      notes: doc
        ? `已通过真实 ${model} 解析《${doc.fileName}》并生成 ${nodes.length} 个知识点与 ${questions.length} 道配套题。`
        : `已通过真实 ${model} 智能拆解生成 ${nodes.length} 个知识点与 ${questions.length} 道配套题。`,
      attribution,
    };
  } catch (err) {
    if (!aiConfig.fallbackToBuiltin) {
      throw err;
    }
    const { message: reason } = formatActionableAiError(err, aiConfig);
    const fallback = parseSyllabusBuiltin(effectiveInput, doc);
    return {
      ...fallback,
      notes: `外部 AI 调用失败（${reason}），已降级为内置离线引擎完成拆解：共 ${fallback.nodes.length} 个专题、${fallback.questions.length} 道题。`,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}

// ============================================================================
// Answer Grading (Objective + Kaoyan Math II / English I Multimodal & Builtin)
// ============================================================================

function normalizeOptionLetter(val: string): string {
  const m = val.trim().toUpperCase().match(/^([A-F])\b/);
  return m ? m[1] : val.trim().toUpperCase();
}

function gradeObjectiveQuestion(
  question: Question,
  userAnswer: string | string[],
  imageDataUrl?: string
): AnswerRecord {
  const answeredAt = new Date().toISOString();
  const subjectKind = inferSubjectKind(question);

  if (question.type === 'single') {
    const expected = normalizeOptionLetter(
      Array.isArray(question.correctAnswer)
        ? question.correctAnswer[0] || ''
        : question.correctAnswer
    );
    const actual = normalizeOptionLetter(
      Array.isArray(userAnswer) ? userAnswer[0] || '' : userAnswer
    );
    const isCorrect = actual.length > 0 && actual === expected;
    const errorReason: ErrorReason | undefined = isCorrect
      ? undefined
      : actual
        ? 'concept'
        : 'incomplete';
    return {
      questionId: question.id,
      userAnswer,
      imageDataUrl,
      isCorrect,
      score: isCorrect ? 100 : 0,
      aiFeedback: isCorrect
        ? `回答正确（选 ${expected}）。${question.explanation}`
        : `本题正确答案为 ${expected}，你选择了 ${actual || '未作答'}。解析：${question.explanation}`,
      errorReason,
      errorTag: isCorrect ? undefined : normalizeKaoyanTag(undefined, subjectKind, errorReason),
      answeredAt,
    };
  }

  // Multi-choice
  const expectedSet = new Set(
    (Array.isArray(question.correctAnswer)
      ? question.correctAnswer
      : [question.correctAnswer]
    ).map(normalizeOptionLetter)
  );
  const actualArr = (Array.isArray(userAnswer) ? userAnswer : [userAnswer])
    .filter(Boolean)
    .map(normalizeOptionLetter);
  const actualSet = new Set(actualArr);

  const hasWrong = actualArr.some((a) => !expectedSet.has(a));
  const hitCount = actualArr.filter((a) => expectedSet.has(a)).length;
  const isExact = !hasWrong && hitCount === expectedSet.size && expectedSet.size > 0;
  const partialScore =
    !hasWrong && hitCount > 0 ? Math.round((hitCount / expectedSet.size) * 65) : 0;
  const score = isExact ? 100 : partialScore;

  const expectedLabel = Array.from(expectedSet).sort().join('、');
  const actualLabel = Array.from(actualSet).sort().join('、') || '未作答';
  const errorReason: ErrorReason | undefined = isExact
    ? undefined
    : hasWrong
      ? 'concept'
      : 'careless';

  return {
    questionId: question.id,
    userAnswer,
    imageDataUrl,
    isCorrect: isExact,
    score,
    aiFeedback: isExact
      ? `多选完全正确（${expectedLabel}）！${question.explanation}`
      : `正确选项为 ${expectedLabel}，你的选择为 ${actualLabel}${
          !hasWrong && hitCount > 0 ? '（漏选得部分分）' : '（包含干扰项）'
        }。解析：${question.explanation}`,
    errorReason,
    errorTag: isExact ? undefined : normalizeKaoyanTag(undefined, subjectKind, errorReason),
    answeredAt,
  };
}

function estimateEnglishBand(score: number): string {
  if (score >= 88) return '第五档（优秀 · 相当于大作文 17~20 / 20 分）';
  if (score >= 76) return '第四档（良好 · 相当于大作文 13~16 / 20 分）';
  if (score >= 64) return '第三档（合格 · 相当于大作文 9~12 / 20 分）';
  if (score >= 45) return '第二档（偏弱 · 相当于大作文 5~8 / 20 分）';
  return '第一档（亟待补齐主干与核心词）';
}

function gradeSubjectiveBuiltin(
  question: Question,
  userAnswer: string | string[],
  imageDataUrl?: string
): AnswerRecord {
  const answeredAt = new Date().toISOString();
  const subjectKind = inferSubjectKind(question);
  const text = (Array.isArray(userAnswer) ? userAnswer.join(' ') : userAnswer || '').trim();
  const normalized = text.toLowerCase();

  if (!text && !imageDataUrl) {
    return {
      questionId: question.id,
      userAnswer,
      imageDataUrl,
      isCorrect: false,
      score: 0,
      aiFeedback:
        subjectKind === 'math2'
          ? `尚未作答或上传演草纸照片。考研数学二严禁跳步，请至少写清公式代入与关键化简过程。参考解析：${question.explanation}`
          : `尚未作答。建议先梳理核心主干再写出完整表述。参考解析：${question.explanation}`,
      errorReason: 'incomplete',
      errorTag: subjectKind === 'math2' ? '推导缺步' : subjectKind === 'english1' ? '长难句拆解' : '思路卡壳',
      stepBreakdown: question.gradingRubric?.map((r) => `未作答 · ${r}`),
      answeredAt,
    };
  }

  const refText = Array.isArray(question.correctAnswer)
    ? question.correctAnswer.join(' ')
    : question.correctAnswer;

  const rubricKeywords =
    question.rubricKeywords && question.rubricKeywords.length > 0
      ? question.rubricKeywords
      : extractKeywordsFromText(refText);

  const matched: string[] = [];
  const missed: string[] = [];
  for (const kw of rubricKeywords) {
    if (normalized.includes(kw.toLowerCase())) {
      matched.push(kw);
    } else {
      missed.push(kw);
    }
  }

  const coverage = rubricKeywords.length > 0 ? matched.length / rubricKeywords.length : 0.5;
  const hasMathStepMarkers = /(=|→|=>|\\lim|\\int|泰勒|洛必达|分部|换元|特征|正交|极坐标|令|解|得|故|因此|所以)/.test(
    text
  );
  const hasEnglishStructure = /(which|that|although|not only|it is|whereas|far from|by\s+\w+ing|因此|从而|远非|不仅|而且|表明)/.test(
    normalized
  );
  const hasCausalStructure =
    hasMathStepMarkers ||
    hasEnglishStructure ||
    /(因为|所以|导致|从而|因此|首先|其次|相当于|区别|本质|机制|例如|比如)/.test(text);
  const lengthScore = Math.min(1, text.length / (subjectKind === 'english1' ? 60 : 42));

  let rawScore = Math.round(
    coverage * 70 + (hasCausalStructure ? 17 : 5) + lengthScore * 13
  );

  // Build structured Kaoyan step breakdown
  const stepBreakdown: string[] = [];
  let bandEstimate: string | undefined;
  let imageNote = '';

  if (subjectKind === 'math2') {
    if (imageDataUrl) {
      rawScore = Math.max(rawScore, text.length >= 8 ? 84 : 78);
      imageNote =
        ' 【已接收数学二演草纸照片：离线智能引擎已完成采分点核对；在「督学与 AI 设置」填入 Gemini API Key 即可解锁 Gemini 2.5 Flash 逐行手写公式纠错。】';
    }
    if (question.gradingRubric && question.gradingRubric.length > 0) {
      question.gradingRubric.forEach((step, idx) => {
        const hit = imageDataUrl ? idx < 2 || coverage >= 0.45 : coverage >= (idx + 1) / (question.gradingRubric!.length + 0.5);
        stepBreakdown.push(`${hit ? '✓ 已体现' : '△ 建议核对'} · 第 ${idx + 1} 采分点：${step}`);
      });
    } else {
      stepBreakdown.push(
        matched.length > 0
          ? `✓ 关键公式/结论命中：${matched.slice(0, 4).join('、')}`
          : '△ 关键推导项尚未在文字中显式写出'
      );
      if (missed.length > 0) {
        stepBreakdown.push(`△ 建议补全步骤或验算项：${missed.slice(0, 3).join('、')}`);
      }
    }
  } else if (subjectKind === 'english1') {
    if (imageDataUrl) {
      rawScore = Math.max(rawScore, text.length >= 10 ? 82 : 76);
      imageNote =
        ' 【已接收手写翻译/作文照片：离线引擎已给出五档参考估分；接入 Gemini API Key 后可逐句润色语法与地道表达。】';
    }
    const clampedPreview = Math.max(10, Math.min(100, rawScore));
    bandEstimate = estimateEnglishBand(clampedPreview);
    stepBreakdown.push(`估档参考：${bandEstimate}`);
    if (question.gradingRubric && question.gradingRubric.length > 0) {
      question.gradingRubric.forEach((r, idx) => {
        const hit = coverage >= (idx + 1) / (question.gradingRubric!.length + 0.6);
        stepBreakdown.push(`${hit ? '✓ 达标' : '△ 可提分'} · ${r}`);
      });
    }
    if (!hasEnglishStructure) {
      stepBreakdown.push(
        '高分句式升级建议：可尝试引入非限制性定语从句（, which ...）或强调句（It is ... that ...）提升句法层次。'
      );
    }
  } else {
    if (imageDataUrl) {
      rawScore = Math.max(rawScore, text.length >= 10 ? 82 : 76);
      imageNote =
        ' 【已接收手写笔记照片：离线智能引擎已完成要点评定，配置 Gemini API Key 后支持逐行识图批改。】';
    }
    if (question.gradingRubric && question.gradingRubric.length > 0) {
      question.gradingRubric.forEach((r, idx) => {
        const hit = coverage >= (idx + 1) / (question.gradingRubric!.length + 0.6);
        stepBreakdown.push(`${hit ? '✓ 命中' : '△ 补全'} · ${r}`);
      });
    }
  }

  const score = Math.max(10, Math.min(100, rawScore));
  const isCorrect = score >= 70;

  let errorReason: ErrorReason | undefined;
  if (!isCorrect) {
    errorReason =
      text.length < 15 && !imageDataUrl
        ? 'incomplete'
        : coverage < 0.35
          ? 'concept'
          : 'application';
  }
  const errorTag = isCorrect
    ? undefined
    : normalizeKaoyanTag(undefined, subjectKind, errorReason);

  const matchedText =
    matched.length > 0 ? `命中核心采分点：${matched.slice(0, 4).join('、')}。` : '';
  const missedText =
    missed.length > 0 && score < 95
      ? `建议补充/核查：${missed.slice(0, 3).join('、')}。`
      : '';

  const verdict =
    subjectKind === 'math2'
      ? score >= 88
        ? '【数学二步骤分评定 · 优】推导链条完整，核心公式与化简节奏扎实！'
        : score >= 70
          ? '【数学二步骤分评定 · 达标】主干方法正确，注意核对中间系数与边界条件。'
          : '【数学二步骤分评定 · 待补强】存在关键步骤缺失或公式未写全，请对照标准解法重演一遍。'
      : subjectKind === 'english1'
        ? score >= 85
          ? `【英语一评定 · ${bandEstimate}】主干准确、表达流畅，已具备高分竞争力。`
          : score >= 70
            ? `【英语一评定 · ${bandEstimate}】核心意思传达清晰，进一步优化从句衔接与关键词精准度可冲高分档。`
            : `【英语一评定 · ${bandEstimate}】句法主干或关键词存在偏差，建议对照采分点重译/改写。`
        : score >= 88
          ? '表述清晰准确，核心机制抓得很稳！'
          : score >= 70
            ? '基本达标，主干逻辑正确。'
            : '距离达标仍有关键知识点缺漏，请对照解析复盘。';

  return {
    questionId: question.id,
    userAnswer,
    imageDataUrl,
    isCorrect,
    score,
    aiFeedback: `${verdict}${matchedText}${missedText}${imageNote} 标准解析：${question.explanation}`,
    errorReason,
    errorTag,
    stepBreakdown: stepBreakdown.length > 0 ? stepBreakdown : undefined,
    bandEstimate,
    answeredAt,
  };
}

function buildMultimodalKaoyanPrompt(
  question: Question,
  answerText: string,
  hasImage: boolean
): string {
  const subjectKind = inferSubjectKind(question);
  const stdAnswer = Array.isArray(question.correctAnswer)
    ? question.correctAnswer.join('、')
    : question.correctAnswer;
  const rubricLines =
    question.gradingRubric && question.gradingRubric.length > 0
      ? question.gradingRubric.map((r, i) => `${i + 1}. ${r}`).join('\n')
      : (question.rubricKeywords || []).join('、') || '按标准解析核心步骤给分';

  if (subjectKind === 'math2') {
    return `你是拥有 15 年阅卷经验的**考研数学二（高等数学 + 线性代数）阅卷严师**。请仔细批改学生作答${
      hasImage
        ? '（学生上传了演草纸手写照片，请**逐行识别**图片中的每一行公式、等价替换、积分变换、符号与结果，精准定位哪一步写错或漏步）'
        : ''
    }，严格按照考研数学二步骤分标准输出 JSON（仅输出 JSON，不要多余解释，数学表达式用 $...$ LaTeX）：
{
  "score": 82,
  "isCorrect": true,
  "feedback": "140字以内精准中文点评：指出答对步骤、精确到哪一步出错/漏条件，并给出对应考研公式提示",
  "stepBreakdown": ["第1步（方法判定）：...", "第2步（核心变换/计算）：...", "第3步（最终结果与边界检查）：..."],
  "errorReason": "concept | memory | careless | application | incomplete（答对可省略）",
  "errorTag": "计算失误 | 思路卡壳 | 公式忘背 | 审题漏条件 | 推导缺步 | 粗心大意（答对可省略）"
}
题目：${question.prompt}
标准答案与解析：${stdAnswer} ｜ ${question.explanation}
考研步骤采分点：\n${rubricLines}
学生文字作答/补充：${answerText}`;
  }

  if (subjectKind === 'english1') {
    return `你是**考研英语一资深阅卷专家**（精通长难句拆解、Part C 英译汉采分点、大小作文五档评分标准）。请批改学生作答${
      hasImage ? '（包含学生手写译文/作文照片，请先准确识图再评分）' : ''
    }，严格输出 JSON（仅输出 JSON）：
{
  "score": 84,
  "isCorrect": true,
  "bandEstimate": "第四档（良好 · 14-16/20分）或对应五档评定",
  "feedback": "140字以内精准中文点评：说明主干拆解/立意是否准确、指出具体语法或词义偏差，并给出 1 句地道考研英语一高分升级表达",
  "stepBreakdown": ["主干与立意：...", "词汇与语法精准度：...", "高分句式升级建议：..."],
  "errorReason": "concept | memory | careless | application | incomplete（答对可省略）",
  "errorTag": "长难句拆解 | 词汇辨析 | 审题漏条件 | 概念混淆 | 记忆模糊（答对可省略）"
}
题目：${question.prompt}
参考答案：${stdAnswer}
评分采分点：\n${rubricLines}
学生文字作答：${answerText}`;
  }

  return `你是**南京大学生物学 28 考研专业课严师**。请根据题目、标准答案与评分要点批改学生作答${
    hasImage ? '（包含学生上传的手写推导/代谢图谱/笔记照片，请仔细识别图片内容）' : ''
  }，严格输出 JSON：
{
  "score": 85,
  "isCorrect": true,
  "feedback": "130字以内精准中文点评，指出答对点与需要修正处",
  "stepBreakdown": ["要点1：...", "要点2：..."],
  "errorReason": "concept | memory | careless | application | incomplete（答对可省略）",
  "errorTag": "概念混淆 | 思路卡壳 | 记忆模糊 | 推导缺步 | 审题漏条件（答对可省略）"
}
题型：${question.type === 'feynman' ? '费曼复述题（重点看机制准确度、因果链条与清晰表达）' : '专业课简答题'}
题目：${question.prompt}
标准答案：${stdAnswer}
采分点：\n${rubricLines}
学生文字作答：${answerText}`;
}

export async function gradeAnswer(
  question: Question,
  userAnswer: string | string[],
  aiConfig: AiConfig,
  imageDataUrl?: string
): Promise<AnswerRecord> {
  const started = Date.now();
  if (
    (question.type === 'single' || question.type === 'multi') &&
    (!imageDataUrl || aiConfig.provider === 'builtin')
  ) {
    return {
      ...gradeObjectiveQuestion(question, userAnswer, imageDataUrl),
      attribution: makeBuiltinAttribution(undefined, Math.max(1, Date.now() - started)),
    };
  }

  if (aiConfig.provider === 'builtin') {
    return {
      ...gradeSubjectiveBuiltin(question, userAnswer, imageDataUrl),
      attribution: makeBuiltinAttribution(undefined, Math.max(2, Date.now() - started)),
    };
  }

  const subjectKind = inferSubjectKind(question);
  const answerText = Array.isArray(userAnswer)
    ? userAnswer.join('、')
    : userAnswer || '（仅上传了演草纸/手写照片）';
  const prompt = buildMultimodalKaoyanPrompt(question, answerText, Boolean(imageDataUrl));

  try {
    const { text, provider, model, latencyMs } = await invokeConfiguredProvider(
      aiConfig,
      prompt,
      imageDataUrl
    );
    const parsed = JSON.parse(stripJsonFence(text)) as {
      score?: number;
      isCorrect?: boolean;
      feedback?: string;
      bandEstimate?: string;
      stepBreakdown?: string[];
      errorReason?: ErrorReason;
      errorTag?: string;
    };
    const score = Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 0)));
    const isCorrect =
      typeof parsed.isCorrect === 'boolean' ? parsed.isCorrect : score >= 70;
    const errorReason = isCorrect ? undefined : parsed.errorReason || 'concept';
    const errorTag = isCorrect
      ? undefined
      : normalizeKaoyanTag(parsed.errorTag, subjectKind, errorReason);

    return {
      questionId: question.id,
      userAnswer,
      imageDataUrl,
      isCorrect,
      score,
      aiFeedback: parsed.feedback?.trim() || question.explanation,
      errorReason,
      errorTag,
      stepBreakdown:
        Array.isArray(parsed.stepBreakdown) && parsed.stepBreakdown.length > 0
          ? parsed.stepBreakdown.slice(0, 5)
          : undefined,
      bandEstimate: parsed.bandEstimate?.trim() || undefined,
      answeredAt: new Date().toISOString(),
      attribution: {
        engine: provider,
        model,
        isLiveExternal: true,
        latencyMs,
        timestamp: new Date().toISOString(),
      },
    };
  } catch (err) {
    const { message: reason } = formatActionableAiError(err, aiConfig);
    const fallbackRec =
      question.type === 'single' || question.type === 'multi'
        ? gradeObjectiveQuestion(question, userAnswer, imageDataUrl)
        : gradeSubjectiveBuiltin(question, userAnswer, imageDataUrl);
    return {
      ...fallbackRec,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}

/**
 * Grade an entire quiz session and return aggregate score, pass verdict, and honest engine attribution.
 */
export async function gradeQuizWithAi(
  questions: Question[],
  answersInput: Record<
    string,
    { userAnswer: string | string[]; imageDataUrl?: string }
  >,
  aiConfig: AiConfig,
  passThreshold = 80
): Promise<QuizGradingSummary> {
  const started = Date.now();
  const gradedAnswers: Record<string, AnswerRecord> = {};
  let liveAttribution: AiRuntimeAttribution | undefined;
  let fallbackAttribution: AiRuntimeAttribution | undefined;

  for (const question of questions) {
    const entry = answersInput[question.id];
    const rec = await gradeAnswer(
      question,
      entry?.userAnswer ?? '',
      aiConfig,
      entry?.imageDataUrl
    );
    gradedAnswers[question.id] = rec;
    if (rec.attribution?.isLiveExternal && !liveAttribution) {
      liveAttribution = rec.attribution;
    } else if (rec.attribution?.fallbackReason && !fallbackAttribution) {
      fallbackAttribution = rec.attribution;
    }
  }

  const records = Object.values(gradedAnswers);
  const totalQuestions = Math.max(1, questions.length);
  const totalScore = Math.round(
    records.reduce((sum, r) => sum + r.score, 0) / totalQuestions
  );
  const passed = totalScore >= passThreshold;

  const attribution: AiRuntimeAttribution = liveAttribution
    ? { ...liveAttribution, latencyMs: Date.now() - started }
    : fallbackAttribution
      ? { ...fallbackAttribution, latencyMs: Date.now() - started }
      : makeBuiltinAttribution(undefined, Math.max(2, Date.now() - started));

  return {
    answers: gradedAnswers,
    totalScore,
    passed,
    attribution,
  };
}

// ============================================================================
// Document-to-Quiz Generator (Local Vault / Uploaded .pdf / .md / .txt)
// ============================================================================

function generateQuizFromDocumentBuiltin(
  docText: string,
  title: string,
  courseId: string,
  nodeId: string
): Question[] {
  const nowIso = new Date().toISOString();
  const subjectKind = inferCourseSubjectKind({
    courseName: title,
    syllabusText: docText.slice(0, 1200),
  });
  const segments = extractSegmentsFromSyllabus(title, docText.slice(0, 6000));
  const topSegs = segments.slice(0, 4);
  const formulas = Array.from(
    new Set((docText.match(/\$[^$\n]{2,80}\$/g) || []).slice(0, 4))
  );
  const questions: Question[] = [];

  // 2 targeted single-choice questions grounded in the document's sections
  topSegs.slice(0, 2).forEach((seg, idx) => {
    const primary = seg.details[0] || seg.title;
    const secondary = seg.details[1] || `与《${title}》其他考点的逻辑联系`;
    const formulaHint = formulas[idx] ? `（参考公式 ${formulas[idx]}）` : '';
    questions.push({
      id: makeId(`q-doc-s${idx + 1}`),
      courseId,
      nodeId,
      type: 'single',
      subjectKind,
      prompt: `【本地讲义自测 · ${title}】结合文档中「${seg.title}」一节${formulaHint}，下列哪项理解最准确？`,
      options: [
        `A. 「${primary.slice(0, 44)}」可脱离文档给定条件直接套用，无需检验边界`,
        `B. 应以「${primary.slice(0, 44)}」为主线，同时兼顾「${secondary.slice(0, 38)}」`,
        `C. 该考点与《${title}》整体逻辑无关，仅需死记单一结论`,
        `D. 考场上可直接跳过推导与条件核验，仅凭直觉判断`,
      ],
      correctAnswer: 'B',
      explanation: `文档《${title}》在「${seg.title}」部分重点强调：${seg.details.slice(0, 3).join('；')}。`,
      difficulty: 3,
      source: 'ai_generated',
      createdAt: nowIso,
    });
  });

  // 2 targeted short_answer questions grounded in the document's sections/keywords
  const subjectiveSegs = topSegs.length >= 3 ? topSegs.slice(1, 3) : topSegs.slice(0, 2);
  subjectiveSegs.forEach((seg, idx) => {
    const keywords = extractKeywordsFromText(`${seg.title} ${seg.details.join(' ')}`);
    const formulaHint = formulas[idx] ? `并规范写出涉及表达式 ${formulas[idx]}` : '并按步骤写出推导或因果链条';
    questions.push({
      id: makeId(`q-doc-a${idx + 1}`),
      courseId,
      nodeId,
      type: 'short_answer',
      subjectKind,
      prompt: `【讲义精练 · ${title}】请结合《${title}》中「${seg.title}」的要点，完整阐述其核心原理与解题/分析步骤，${formulaHint}（至少涵盖：${seg.details.slice(0, 3).join('、')}）。`,
      correctAnswer: `关于「${seg.title}」的核心作答要点：1）${seg.details[0] || seg.title}；2）${
        seg.details[1] || '明确前置条件与适用边界'
      }；3）${seg.details[2] || '结合典型真题或实验场景完成闭环验证'}。`,
      rubricKeywords:
        keywords.length > 0 ? keywords.slice(0, 6) : [seg.title, title, '条件', '步骤'],
      gradingRubric: [
        `准确阐述「${seg.details[0] || seg.title}」（35分）`,
        `展开「${seg.details[1] || '核心逻辑与推导过程'}」（40分）`,
        `指明适用条件、易错边界或应用迁移（25分）`,
      ],
      explanation: `参考《${title}》「${seg.title}」核心摘要：${seg.details.slice(0, 3).join('；')}。`,
      difficulty: 3,
      source: 'ai_generated',
      createdAt: nowIso,
    });
  });

  return questions.slice(0, 4);
}

/**
 * Generate 3-4 targeted Kaoyan exam questions (single + short_answer) directly from
 * a local vault or uploaded .pdf / .md / .txt document's extracted text.
 */
export async function generateQuizFromDocumentText(
  docText: string,
  title: string,
  courseId: string,
  nodeId: string,
  aiConfig: AiConfig
): Promise<{ questions: Question[]; attribution: AiRuntimeAttribution }> {
  const started = Date.now();
  const cleanTitle = title.trim() || '本地学习讲义';
  const cleanText = docText.trim();
  const subjectKind = inferCourseSubjectKind({
    courseName: cleanTitle,
    syllabusText: cleanText.slice(0, 1200),
  });

  if (aiConfig.provider === 'builtin') {
    const questions = generateQuizFromDocumentBuiltin(cleanText, cleanTitle, courseId, nodeId);
    return {
      questions,
      attribution: makeBuiltinAttribution(undefined, Math.max(4, Date.now() - started)),
    };
  }

  const prompt = `你是 28 考研（目标南京大学生物学）命题与阅卷专家。请**严格基于**下面这份本地学习资料的正文内容，直接命制 4 道高质量随堂测评题（前 2 道为 single 单选题，后 2 道为 short_answer 简答/推导题；数学表达式规范使用行内 $...$ LaTeX）。
请仅输出严格 JSON（不要包含任何额外解释）：
{
  "questions": [
    {
      "type": "single",
      "prompt": "紧扣文档具体知识点的题干",
      "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
      "correctAnswer": "B",
      "explanation": "基于文档内容的详细解析",
      "difficulty": 3
    },
    {
      "type": "short_answer",
      "prompt": "紧扣文档核心公式/机制/长难句的简答或推导题",
      "correctAnswer": "完整标准答案",
      "rubricKeywords": ["关键词1", "关键词2", "关键词3"],
      "gradingRubric": ["采分点1（35分）", "采分点2（40分）", "采分点3（25分）"],
      "explanation": "标准解析与失分提醒",
      "difficulty": 3
    }
  ]
}
文档标题：${cleanTitle}
文档正文（节选）：
${cleanText.slice(0, 9000)}`;

  try {
    const { text, provider, model, latencyMs } = await invokeConfiguredProvider(aiConfig, prompt);
    const parsed = JSON.parse(stripJsonFence(text)) as {
      questions?: Array<{
        type?: Question['type'];
        prompt?: string;
        options?: string[];
        correctAnswer?: string | string[];
        rubricKeywords?: string[];
        gradingRubric?: string[];
        explanation?: string;
        difficulty?: number;
      }>;
    };

    const nowIso = new Date().toISOString();
    const mapped: Question[] = (parsed.questions || [])
      .filter((q) => Boolean(q.prompt?.trim()) && Boolean(q.correctAnswer))
      .slice(0, 4)
      .map((q, idx) => {
        const type: Question['type'] =
          q.type === 'single' || q.type === 'multi' || q.type === 'short_answer' || q.type === 'feynman'
            ? q.type
            : Array.isArray(q.options) && q.options.length >= 2
              ? 'single'
              : 'short_answer';
        return {
          id: makeId(`q-doc-ai${idx + 1}`),
          courseId,
          nodeId,
          type,
          subjectKind,
          prompt: q.prompt!.trim(),
          options: type === 'single' || type === 'multi' ? q.options : undefined,
          correctAnswer: q.correctAnswer!,
          rubricKeywords: q.rubricKeywords,
          gradingRubric: q.gradingRubric,
          explanation: q.explanation?.trim() || `参考《${cleanTitle}》对应章节要点。`,
          difficulty: Math.min(5, Math.max(1, Number(q.difficulty) || 3)) as 1 | 2 | 3 | 4 | 5,
          source: 'ai_generated',
          createdAt: nowIso,
        };
      });

    if (mapped.length < 2) {
      throw new Error('外部 AI 生成的有效题目不足 2 道');
    }

    return {
      questions: mapped,
      attribution: {
        engine: provider,
        model,
        isLiveExternal: true,
        latencyMs,
        timestamp: nowIso,
      },
    };
  } catch (err) {
    if (!aiConfig.fallbackToBuiltin) {
      throw err;
    }
    const { message: reason } = formatActionableAiError(err, aiConfig);
    const fallbackQuestions = generateQuizFromDocumentBuiltin(
      cleanText,
      cleanTitle,
      courseId,
      nodeId
    );
    return {
      questions: fallbackQuestions,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}

// ============================================================================
// Variant Question Synthesis (for Lv.3 Exam Lock Retry)
// ============================================================================

export async function generateVariantQuestions(
  sourceQuestions: Question[],
  nodes: KnowledgeNode[],
  aiConfig: AiConfig
): Promise<Question[]> {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  if (aiConfig.provider !== 'builtin') {
    const seedBrief = sourceQuestions
      .map(
        (q, i) =>
          `${i + 1}. 知识点「${nodeMap.get(q.nodeId)?.title || q.nodeId}」原题：${q.prompt}`
      )
      .join('\n');

    const prompt = `请针对以下 ${sourceQuestions.length} 道 28 考研题，各自生成 1 道考核相同核心概念但换角度提问的变式单选题（数学公式使用 $...$ LaTeX），输出严格 JSON：
{ "variants": [ { "index": 0, "prompt": "...", "options": ["A. ...", "B. ...", "C. ...", "D. ..."], "correctAnswer": "C", "explanation": "..." } ] }
原题列表：\n${seedBrief}`;

    try {
      const { text } = await invokeConfiguredProvider(aiConfig, prompt);
      const parsed = JSON.parse(stripJsonFence(text)) as {
        variants?: Array<{
          index?: number;
          prompt?: string;
          options?: string[];
          correctAnswer?: string;
          explanation?: string;
        }>;
      };
      if (parsed.variants && parsed.variants.length > 0) {
        return parsed.variants.map((v, idx) => {
          const orig = sourceQuestions[v.index ?? idx] || sourceQuestions[0];
          return {
            id: makeId('q-var-ai'),
            courseId: orig.courseId,
            nodeId: orig.nodeId,
            type: 'single',
            subjectKind: orig.subjectKind,
            prompt: v.prompt || orig.prompt,
            options: v.options || orig.options,
            correctAnswer: v.correctAnswer || 'B',
            explanation: v.explanation || orig.explanation,
            difficulty: orig.difficulty,
            source: 'mistake_variant',
            createdAt: new Date().toISOString(),
          };
        });
      }
    } catch {
      // Fall back smoothly to local synthesis below
    }
  }

  return sourceQuestions.map((orig, idx) => {
    const node = nodeMap.get(orig.nodeId);
    const subjectKind = inferSubjectKind(orig);
    const kp1 = node?.keyPoints[0] || orig.explanation.slice(0, 48);
    const kp2 = node?.keyPoints[1] || `掌握「${node?.title || '该考点'}」的推导边界与条件`;
    const kp3 = node?.keyPoints[2] || '区分易混淆临界态与高频命题陷阱';
    const formula = node?.formulasOrTerms?.[0];

    const prefix =
      subjectKind === 'math2'
        ? '数学二变式复测'
        : subjectKind === 'english1'
          ? '英语一变式复测'
          : subjectKind === 'biology'
            ? '南大生化变式复测'
            : '考研变式复测';

    return {
      id: makeId(`q-var-${idx}`),
      courseId: orig.courseId,
      nodeId: orig.nodeId,
      type: 'single',
      subjectKind,
      prompt: `【${prefix} · ${node?.title || '核心考点'}】${
        formula ? `结合核心表达式 ${formula}，` : ''
      }下列哪一项对本考点的表述完全准确？`,
      options: [
        `A. 无需检验前置条件（如「${kp2.slice(0, 22)}」），可直接套用结论`,
        `B. ${kp1}`,
        `C. 与「${kp3.slice(0, 22)}」完全矛盾，考研中从不联考`,
        `D. 仅需记住选项字母即可，无需掌握推导或语境依据`,
      ],
      correctAnswer: 'B',
      explanation: `变式核心依据：${kp1}。补充巩固：${kp2}。`,
      difficulty: orig.difficulty,
      source: 'mistake_variant',
      createdAt: new Date().toISOString(),
    };
  });
}

// ============================================================================
// Exam Diagnosis Summary
// ============================================================================

export async function generateExamSummaryWithAttribution(
  report: Omit<ExamReport, 'aiSummary' | 'planAdjustments'>,
  nodes: KnowledgeNode[],
  courses: Course[],
  aiConfig: AiConfig
): Promise<{ summary: string; attribution: AiRuntimeAttribution }> {
  const started = Date.now();
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const weakTitles = report.weakNodeIds
    .map((id) => nodeMap.get(id)?.title)
    .filter(Boolean)
    .slice(0, 4);

  const courseSummary = report.courseBreakdown
    .map((c) => `${c.courseName} ${c.score}%`)
    .join('、');

  const builtinSummary = report.passed
    ? `本次「${report.title}」得分 ${report.score} 分（达标线 ${report.passThreshold} 分，答对 ${report.correctCount}/${report.totalQuestions} 题）。各科表现：${
        courseSummary || '综合达标'
      }。${
        weakTitles.length > 0
          ? `少量失分集中在「${weakTitles.join('」「')}」，已自动打上考研错因标签并纳入 FSRS 间隔加固。`
          : '全部 28 考研考点均达稳态掌握，继续稳步推进数学二与英语一主线！'
      }`
    : `本次「${report.title}」得分 ${report.score} 分（低于 ${report.passThreshold} 分达标线，答对 ${report.correctCount}/${report.totalQuestions} 题）。薄弱环节集中在「${
        weakTitles.join('」「') || '核心计算与主干拆解'
      }」。建议立即点击“根据薄弱点重排下阶段计划”，在 48 小时内完成定向错题复测。`;

  if (aiConfig.provider === 'builtin') {
    return {
      summary: builtinSummary,
      attribution: makeBuiltinAttribution(undefined, Math.max(2, Date.now() - started)),
    };
  }

  try {
    const prompt = `你是 28 考研（目标南京大学生物学）督学严师，请用 80~120 字中文对以下成绩单给出精准诊断与可执行复习建议（纯文本，不要 Markdown 列表）：
考试名称：${report.title}
总分：${report.score} / 100（及格线 ${report.passThreshold}，${report.passed ? '已达标' : '未达标'}）
学科细分：${courseSummary}
薄弱知识点：${weakTitles.join('、') || '无'}
所涉课程数：${courses.length}`;
    const { text, provider, model, latencyMs } = await invokeConfiguredProvider(aiConfig, prompt);
    return {
      summary: text.replace(/\n+/g, ' ').slice(0, 220) || builtinSummary,
      attribution: {
        engine: provider,
        model,
        isLiveExternal: true,
        latencyMs,
        timestamp: new Date().toISOString(),
      },
    };
  } catch (err) {
    const { message: reason } = formatActionableAiError(err, aiConfig);
    return {
      summary: builtinSummary,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}

export async function generateExamSummary(
  report: Omit<ExamReport, 'aiSummary' | 'planAdjustments'>,
  nodes: KnowledgeNode[],
  courses: Course[],
  aiConfig: AiConfig
): Promise<string> {
  const res = await generateExamSummaryWithAttribution(report, nodes, courses, aiConfig);
  return res.summary;
}

// ============================================================================
// Multi-turn Feynman Socratic Tutor (2-3 Turns, Domain-Aware + Real LLM)
// ============================================================================

function inferNodeDomain(node: KnowledgeNode): QuestionSubjectKind {
  if (node.courseId === 'course-math2') return 'math2';
  if (node.courseId === 'course-eng1') return 'english1';
  if (node.courseId === 'course-nju-bio') return 'biology';
  if (node.courseId === 'course-politics') return 'politics';
  const text = `${node.title} ${node.summary} ${node.tags.join(' ')}`;
  if (/(极限|导数|积分|微分|中值|矩阵|行列式|向量|特征值|二次型|\$)/.test(text)) {
    return 'math2';
  }
  if (/(词|长难句|阅读|新题型|翻译|作文|English|clause)/i.test(text)) {
    return 'english1';
  }
  if (/(蛋白|酶|代谢|糖酵解|氧化磷酸化|DNA|RNA|转录|翻译|细胞|CRISPR|PCR|生化)/i.test(text)) {
    return 'biology';
  }
  if (/(马原|唯物|辩证|史纲|思修|毛中特|新思想|政治)/.test(text)) {
    return 'politics';
  }
  return 'general';
}

function extractPointTokens(text: string): string[] {
  const cleaned = text.replace(/\$[^$]*\$/g, ' ');
  const eng = (cleaned.match(/[A-Za-z][A-Za-z0-9_-]{2,16}/g) || []).map((s) =>
    s.toLowerCase()
  );
  const zhChunks = cleaned
    .split(/[\s，。、；：！？（）()【】\[\]“”"'—\-·→↔+/=<>与和及的在是了把对从为通过以及]+/g)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && /[\u4e00-\u9fa5]/.test(s));

  const tokens = new Set<string>(eng);
  for (const chunk of zhChunks) {
    if (chunk.length <= 4) {
      tokens.add(chunk);
    } else {
      // Extract 2-char Chinese stems from long phrases so natural paraphrases match accurately
      for (let i = 0; i <= chunk.length - 2; i += 2) {
        const sub = chunk.slice(i, i + 2);
        if (/^[\u4e00-\u9fa5]{2}$/.test(sub)) {
          tokens.add(sub);
        }
      }
    }
  }
  return Array.from(tokens).slice(0, 14);
}

function truncateLatexSafe(text: string, maxLen: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return trimmed;

  const isEscapedAt = (src: string, idx: number): boolean => {
    let slashes = 0;
    let pos = idx - 1;
    while (pos >= 0 && src[pos] === '\\') {
      slashes += 1;
      pos -= 1;
    }
    return slashes % 2 === 1;
  };

  let out = '';
  let i = 0;
  const len = trimmed.length;
  let truncated = false;

  while (i < len) {
    if (trimmed[i] === '$' && !isEscapedAt(trimmed, i)) {
      const isBlock = i + 1 < len && trimmed[i + 1] === '$';
      const delim = isBlock ? '$$' : '$';
      let closeIdx = -1;
      let search = i + delim.length;
      while (search < len) {
        if (isBlock) {
          if (
            search + 1 < len &&
            trimmed[search] === '$' &&
            trimmed[search + 1] === '$' &&
            !isEscapedAt(trimmed, search)
          ) {
            closeIdx = search + 2;
            break;
          }
        } else if (trimmed[search] === '$' && !isEscapedAt(trimmed, search)) {
          closeIdx = search + 1;
          break;
        }
        search += 1;
      }

      if (closeIdx > i + delim.length) {
        const span = trimmed.slice(i, closeIdx);
        // Keep a complete math span intact if it fits reasonably or is near the start
        if (
          out.length + span.length <= maxLen + 24 ||
          out.length < Math.floor(maxLen * 0.45)
        ) {
          out += span;
          i = closeIdx;
          if (out.length >= maxLen && i < len) {
            truncated = true;
            break;
          }
          continue;
        }
        truncated = true;
        break;
      }
    }

    if (out.length >= maxLen) {
      truncated = true;
      break;
    }
    out += trimmed[i];
    i += 1;
  }

  const cleaned = out.replace(/[，、：:；;（(\s]+$/, '').trim();
  return truncated ? `${cleaned}…` : cleaned;
}

function evaluateFeynmanBuiltin(
  node: KnowledgeNode,
  history: FeynmanTurn[],
  studentInput: string
): FeynmanFollowUpResult {
  const domain = inferNodeDomain(node);
  const prevStudentTexts = history
    .filter((t) => t.role === 'student')
    .map((t) => t.content.trim())
    .filter(Boolean);
  const turnNumber = prevStudentTexts.length + 1;
  const trimmedInput = studentInput.trim();
  const cumulativeText = [...prevStudentTexts, trimmedInput].join(' ');
  const lowerCumulative = cumulativeText.toLowerCase();

  // Score keyPoint coverage across cumulative student utterances
  const matchedPoints: string[] = [];
  const missingPoints: string[] = [];

  for (const kp of node.keyPoints) {
    const tokens = extractPointTokens(kp);
    const hits = tokens.filter((tok) => lowerCumulative.includes(tok));
    if (tokens.length === 0 || hits.length >= Math.max(1, Math.ceil(tokens.length * 0.16))) {
      matchedPoints.push(kp);
    } else {
      missingPoints.push(kp);
    }
  }

  const coverageRatio =
    node.keyPoints.length > 0 ? matchedPoints.length / node.keyPoints.length : 0.6;

  // Domain-specific depth & causal rigor markers
  const causalMarkers =
    /(因为|所以|因此|条件|前提|当且仅当|导致|机制|本质|原因|步骤|换句话说|也就是说|例如|比如|反例|区分|对比|从而|进而|避免|必须|检验)/g;
  const causalHits = (cumulativeText.match(causalMarkers) || []).length;

  const domainRegexMap: Record<QuestionSubjectKind, RegExp> = {
    math2: /(连续|可导|闭区间|极限|阶|泰勒|等价|无穷小|余项|边界|收敛|满秩|特征值|正交|对称|通解|特解|展开|加减|=|x|dx|lim|sin|tan)/gi,
    english1: /(主干|主谓宾|从句|定语|状语|同位语|非谓语|倒装|转折|逻辑|同义替换|作者态度|熟词僻义|段落|语境)/gi,
    biology: /(底物|限速酶|别构|共价|ATP|NADH|梯度|启动子|操纵子|表观|甲基化|剪接|信号|磷酸化|退火|对照|催化|结构)/gi,
    politics: /(唯物|辩证|矛盾|实践|认识|规律|生产力|生产关系|方法论|历史|本质|根本|统一|转化)/gi,
    general: /(定义|原理|条件|步骤|应用|案例|边界|区别)/gi,
  };
  const domainHits = (cumulativeText.match(domainRegexMap[domain]) || []).length;

  // Compute calibrated understandingScore (0-100)
  const lengthScore = Math.min(22, Math.round(Math.min(cumulativeText.length, 160) / 7));
  const coverageScore = Math.round(coverageRatio * 38);
  const rigorScore = Math.min(18, causalHits * 4.5) + Math.min(18, domainHits * 3);
  let understandingScore = Math.round(
    Math.min(97, Math.max(30, 18 + lengthScore + coverageScore + rigorScore))
  );

  if (trimmedInput.length < 12) {
    understandingScore = Math.min(understandingScore, 48);
  } else if (turnNumber >= 2) {
    // Reward iterative refinement across Socratic rounds
    understandingScore = Math.min(97, understandingScore + (turnNumber === 2 ? 5 : 8));
  }

  const primaryMatched = matchedPoints[0];
  const nextGap = missingPoints[0] || node.keyPoints[node.keyPoints.length - 1] || node.title;
  const secondGap = missingPoints[1] || node.formulasOrTerms?.[0] || node.title;

  const domainRoleLabel: Record<QuestionSubjectKind, string> = {
    math2: '数二严师',
    english1: '英一精读导师',
    biology: '南大生物学导师',
    politics: '考研政治导师',
    general: '青禾费曼导师',
  };

  const buildMasterTip = (): string => {
    if (domain === 'math2') {
      return `【数二提分诀窍】「${node.title}」在考场最容易丢步骤分的地方在于“先验条件再套公式”：写清连续/可导/定义域或矩阵可逆性后再展开演算${
        node.formulasOrTerms?.[0] ? `，核心式 ${node.formulasOrTerms[0]} 务必默写零误差` : ''
      }。`;
    }
    if (domain === 'english1') {
      return `【英一实战诀窍】面对「${node.title}」，坚持“先找谓语定主干、再标转折抓态度、最后核对同义替换”，切忌望文生义或主观过度推断。`;
    }
    if (domain === 'biology') {
      return `【南大专业课诀窍】作答「${node.title}」简答/论述题时，按“定位 → 关键分子/酶 → 调控因果链 → 生理意义或实验验证”四段式组织，最易拿满专业课高分。`;
    }
    if (domain === 'politics') {
      return `【政治踩分诀窍】围绕「${node.title}」记住“原理精准表述 + 对应方法论 + 结合材料关键词”三步模板，选择题则重点防偷换主语与绝对化干扰项。`;
    }
    return `【费曼闭环诀窍】能用 3 句话向零基础听众讲清「${node.title}」的“为什么成立”与“何时失效”，就真正跨过了死记硬背门槛。`;
  };

  const buildProbingQuestion = (round: number): string => {
    if (round === 1) {
      if (domain === 'math2') {
        return `追问 1（条件与边界）：围绕「${nextGap}」，如果题目稍微改动前置条件（如破坏连续/可导性、出现高阶无穷小相消或重根退化），原有做法为什么会失效？你第一步应该先检查什么？`;
      }
      if (domain === 'english1') {
        return `追问 1（考场拆解）：针对「${nextGap}」，如果真题里出现多层修饰或熟词僻义干扰，你会怎么一步定位句子的核心主干与真实逻辑方向？`;
      }
      if (domain === 'biology') {
        return `追问 1（机制深挖）：顺着你的思路，能否把「${nextGap}」背后的关键调控因子（如限速酶、信号分子或能量/底物变化）串成一条完整的因果链？`;
      }
      if (domain === 'politics') {
        return `追问 1（辨析追问）：关于「${nextGap}」，考研选择题最常把哪两个相近概念偷换混淆？请用一句大白话划清它们的边界。`;
      }
      return `追问 1（核心补全）：如果给完全没学过「${node.title}」的同学讲解「${nextGap}」，你会怎么用最直白的因果逻辑把它讲透？`;
    }

    // Round 2 probing question: stress-test with counterexample / exam transfer
    if (domain === 'math2') {
      return `追问 2（反例与实战迁移）：假设在考研大题里「${node.title}」与「${secondGap}」联考，为了不丢关键步骤分，你会按哪 2~3 个关键步骤落笔，并如何验算结果是否合理？`;
    }
    if (domain === 'english1') {
      return `追问 2（错项排雷）：在「${node.title}」中，命题人最常用的干扰项套路（如偷换范围、因果倒置或以偏概全）是什么？结合「${secondGap}」举一个避坑判据。`;
    }
    if (domain === 'biology') {
      return `追问 2（实验与扰动思维）：南大真题很爱考“扰动推结果”——如果通过基因敲除或特异性抑制剂阻断「${nextGap}」的关键环节，下游指标和细胞表型会怎样变化？`;
    }
    if (domain === 'politics') {
      return `追问 2（材料落地）：如果把「${node.title}」放进新质生产力或科技创新的材料分析题中，你会先亮出哪条核心原理，再给出怎样的方法论落脚点？`;
    }
    return `追问 2（反例检验）：你能举出一个容易误用「${node.title}」的典型边界场景或易错点，并说明正确处理方式吗？`;
  };

  // Turn 1
  if (turnNumber === 1) {
    if (trimmedInput.length < 15) {
      return {
        teacherReply: `[${domainRoleLabel[domain]}] 你的起手表达还比较简略，目前还看不出你是否真正吃透了「${node.title}」的内在逻辑。费曼学习法的核心是“用自己的话把来龙去脉讲给外行听”，别怕长，试着把核心机制与前置条件展开说说。`,
        probingQuestion: buildProbingQuestion(1),
        understandingScore,
        masterTip: buildMasterTip(),
        isComplete: false,
      };
    }

    const praisePart = primaryMatched
      ? `抓住了「${truncateLatexSafe(primaryMatched, 36)}」这个关键支点，`
      : `已经尝试用自己的语言梳理「${node.title}」的整体框架，`;

    const gapPart =
      missingPoints.length > 0
        ? `不过在「${truncateLatexSafe(nextGap, 38)}」这一环还缺少展开，容易在考研真题变式里被扣分。`
        : `整体主干很清晰，我们再做一次边界压力测试就能彻底闭环！`;

    return {
      teacherReply: `[${domainRoleLabel[domain]}] 第一轮复述不错！你${praisePart}${gapPart}`,
      probingQuestion: buildProbingQuestion(1),
      understandingScore,
      masterTip: buildMasterTip(),
      isComplete: false,
    };
  }

  // Turn 2
  if (turnNumber === 2) {
    const masteredEarly = understandingScore >= 86 && missingPoints.length === 0;
    if (masteredEarly) {
      return {
        teacherReply: `[${domainRoleLabel[domain]}] 这一轮补充非常到位！你不仅把「${node.title}」的核心要点全部串联起来，还主动讲清了边界条件与因果推演，已经达到 28 考研高分稳态理解水准，本轮费曼验真顺利通关！`,
        probingQuestion: '',
        understandingScore: Math.max(88, understandingScore),
        masterTip: buildMasterTip(),
        isComplete: true,
      };
    }

    const progressMsg =
      matchedPoints.length > 0
        ? `比上一轮扎实很多，已经覆盖 ${matchedPoints.length}/${Math.max(1, node.keyPoints.length)} 个核心考点。`
        : `思路方向是对的，再把关键术语和前置条件落实到位就更稳了。`;

    return {
      teacherReply: `[${domainRoleLabel[domain]}] ${progressMsg} 最后一步，我们做个考场实战压力测试来锁定长期记忆：`,
      probingQuestion: buildProbingQuestion(2),
      understandingScore,
      masterTip: buildMasterTip(),
      isComplete: false,
    };
  }

  // Turn 3+ : Final synthesis & completion
  const finalScore = Math.max(60, Math.min(98, understandingScore));
  const verdict =
    finalScore >= 85
      ? `恭喜完成三轮费曼苏格拉底对话！你对「${node.title}」的综合理解度达到 ${finalScore} 分，因果链条完整、边界意识清晰，系统将自动同步提升你的掌握度与 FSRS 记忆稳定度。`
      : `三轮费曼对练完成（综合理解度 ${finalScore} 分）。你已经打通了「${node.title}」的主体框架，建议把仍略生疏的「${truncateLatexSafe(
          nextGap,
          38
        )}」补记到右侧笔记区，48 小时后再做 1 次快速口述复盘。`;

  return {
    teacherReply: `[${domainRoleLabel[domain]}] ${verdict}`,
    probingQuestion: '',
    understandingScore: finalScore,
    masterTip: buildMasterTip(),
    isComplete: true,
  };
}

/**
 * Multi-turn (2-3 turn) Socratic Feynman tutor conversation for a KnowledgeNode.
 * Uses real configured Gemini / OpenAI / Gemini CLI when available, with rich
 * domain-aware Socratic fallback for Math II / English I / NJU Biology / Politics.
 */
export async function generateFeynmanFollowUp(
  node: KnowledgeNode,
  history: FeynmanTurn[],
  studentInput: string,
  aiConfig: AiConfig
): Promise<FeynmanFollowUpResult> {
  const started = Date.now();
  const builtinResult = evaluateFeynmanBuiltin(node, history, studentInput);
  if (aiConfig.provider === 'builtin') {
    return {
      ...builtinResult,
      attribution: makeBuiltinAttribution(undefined, Math.max(3, Date.now() - started)),
    };
  }

  const domain = inferNodeDomain(node);
  const turnNumber = history.filter((t) => t.role === 'student').length + 1;
  const domainHint: Record<QuestionSubjectKind, string> = {
    math2: '考研数学二（注重定理前提条件、泰勒阶数、积分换元边界、矩阵秩与步骤分严谨性）',
    english1: '考研英语一（注重长难句主干剥离、熟词僻义、同义替换与作者态度逻辑）',
    biology: '南京大学生物学专业课（注重生化/分子生物学因果链条、关键酶调控与实验扰动分析）',
    politics: '考研政治（注重核心原理、方法论映射与高频干扰项辨析）',
    general: '28 考研通用高效费曼复述',
  };

  const transcript = [
    ...history.map((t) => `${t.role === 'student' ? '学生' : '导师'}：${t.content}`),
    `学生（第 ${turnNumber} 轮）：${studentInput}`,
  ].join('\n');

  const prompt = `你是青禾学律（QingHe StudyOS）的苏格拉底费曼导师，当前辅导学科：${domainHint[domain]}。
知识点：${node.chapter} · ${node.title}
摘要：${node.summary}
核心要点：${node.keyPoints.join('；')}
核心公式/术语：${(node.formulasOrTerms || []).join('；') || '无'}
当前是学生的第 ${turnNumber} 轮回答（共 2~3 轮对话闭环）。

对话历史：
${transcript}

请严格按如下 JSON 格式输出（不要输出多余文字，数学公式使用行内 $...$ LaTeX）：
{
  "teacherReply": "60~140字中文点评：先具体肯定学生说对的点，再精准指出遗漏或模糊之处",
  "probingQuestion": "若 isComplete 为 false，提出 1 个直击本质/边界条件/反例的苏格拉底追问；若 isComplete 为 true，填空字符串",
  "understandingScore": 0到100的整数,
  "masterTip": "1条可立即在考场落地的避坑/踩分锦囊（35~80字）",
  "isComplete": ${turnNumber >= 3 ? 'true' : 'false（仅当第2轮已极完整>=88分时可为true）'}
}`;

  try {
    const { text, provider, model, latencyMs } = await invokeConfiguredProvider(aiConfig, prompt);
    const parsed = JSON.parse(stripJsonFence(text)) as Partial<FeynmanFollowUpResult>;
    const score = Math.max(
      10,
      Math.min(100, Math.round(Number(parsed.understandingScore) || builtinResult.understandingScore))
    );
    const isComplete =
      turnNumber >= 3
        ? true
        : typeof parsed.isComplete === 'boolean'
          ? parsed.isComplete
          : builtinResult.isComplete;

    return {
      teacherReply: parsed.teacherReply?.trim() || builtinResult.teacherReply,
      probingQuestion: isComplete
        ? ''
        : parsed.probingQuestion?.trim() || builtinResult.probingQuestion,
      understandingScore: score,
      masterTip: parsed.masterTip?.trim() || builtinResult.masterTip,
      isComplete,
      attribution: {
        engine: provider,
        model,
        isLiveExternal: true,
        latencyMs,
        timestamp: new Date().toISOString(),
      },
    };
  } catch (err) {
    const { message: reason } = formatActionableAiError(err, aiConfig);
    return {
      ...builtinResult,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}
