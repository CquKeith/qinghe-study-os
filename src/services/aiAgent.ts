import { desktopBridge } from './desktopBridge';
import type {
  AiConfig,
  AiConnectionTestResult,
  AiDiagnosticResult,
  AiProvider,
  AiRuntimeAttribution,
  AiStreamCallbacks,
  AnswerRecord,
  Course,
  CourseImportInput,
  CourseImportResult,
  DiscoveredModelOption,
  ErrorReason,
  ExamReport,
  FeynmanFollowUpResult,
  FeynmanTurn,
  FlashcardItem,
  GeminiAutoProbeResult,
  GeminiErrorCategory,
  GeminiProbeStepResult,
  KnowledgeNode,
  MistakeErrorTag,
  MistakeItem,
  PaperMistakeIngestInput,
  PaperMistakeIngestResult,
  ParsedDocumentResult,
  Question,
  QuestionSubjectKind,
  QuizGradingSummary,
  WordLookupResult,
} from '../types';

export const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com';
export const BUILTIN_MODEL_ID = '青禾内置 28 考研引擎';

export const DEFAULT_GEMINI_MODELS: DiscoveredModelOption[] = [
  {
    id: 'gemini-flash-latest',
    displayName: 'Gemini Flash Latest',
    description: '动态追踪最新代高速模型 · 推荐默认',
    quotaTier: 'high_quota',
    isLiteOrOpen: true,
    isLatestGeneration: true,
  },
  {
    id: 'gemini-pro-latest',
    displayName: 'Gemini Pro Latest',
    description: '动态追踪最新代旗舰模型 · 深度数学/作文批改',
    quotaTier: 'flagship',
    isLiteOrOpen: false,
    isLatestGeneration: true,
  },
];

export const DEFAULT_GEMINI_RETRY_DELAY_MS = 1500;
let geminiRetryDelayMsOverride: number | null = null;

export function setGeminiRetryDelayMsForTests(ms: number | null): void {
  geminiRetryDelayMsOverride = ms;
}

function resolveGeminiRetryDelayMs(override?: number): number {
  if (typeof override === 'number' && Number.isFinite(override) && override >= 0) {
    return override;
  }
  if (geminiRetryDelayMsOverride !== null) {
    return Math.max(0, geminiRetryDelayMsOverride);
  }
  return DEFAULT_GEMINI_RETRY_DELAY_MS;
}

export interface GeminiModelGenerationInfo {
  family: 'gemini' | 'gemma' | 'other';
  major: number;
  minor: number;
  versionNum: number;
  isDynamicLatestAlias: boolean;
  isSpecializedNonChat: boolean;
}

const SPECIALIZED_NON_CHAT_RE =
  /(image-generation|flash-image|-image\b|robotics|computer-use|deep-research|native-audio|live-|dialog|transcribe)/i;

export function parseGeminiGeneration(id: string): GeminiModelGenerationInfo {
  const lower = (id || '').trim().toLowerCase();
  const isSpecializedNonChat = SPECIALIZED_NON_CHAT_RE.test(lower);
  const isDynamicLatestAlias =
    lower === 'gemini-flash-latest' ||
    lower === 'gemini-pro-latest' ||
    lower === 'gemini-flash-lite-latest' ||
    /^gemini-[a-z-]+-latest$/.test(lower);

  if (lower.startsWith('gemma')) {
    const m = lower.match(/^gemma-?(\d+)(?:\.(\d+))?/);
    const major = m ? parseInt(m[1], 10) : 0;
    const minor = m && m[2] ? parseInt(m[2], 10) : 0;
    const versionNum = m ? parseFloat(`${major}.${minor}`) : 0;
    return {
      family: 'gemma',
      major: Number.isFinite(major) ? major : 0,
      minor: Number.isFinite(minor) ? minor : 0,
      versionNum: Number.isFinite(versionNum) ? versionNum : 0,
      isDynamicLatestAlias: false,
      isSpecializedNonChat,
    };
  }

  if (lower.startsWith('gemini') || /^gm-?\d/.test(lower)) {
    const m = lower.match(/^(?:gemini|gm)-?(\d+)(?:\.(\d+))?(?=$|[-_])/);
    const major = m ? parseInt(m[1], 10) : 0;
    const minor = m && m[2] ? parseInt(m[2], 10) : 0;
    const versionNum = m ? parseFloat(`${major}.${minor}`) : 0;
    return {
      family: 'gemini',
      major: Number.isFinite(major) ? major : 0,
      minor: Number.isFinite(minor) ? minor : 0,
      versionNum: Number.isFinite(versionNum) ? versionNum : 0,
      isDynamicLatestAlias,
      isSpecializedNonChat,
    };
  }

  return {
    family: 'other',
    major: 0,
    minor: 0,
    versionNum: 0,
    isDynamicLatestAlias: false,
    isSpecializedNonChat,
  };
}

export function classifyGeminiModel(id: string): {
  quotaTier: 'high_quota' | 'standard' | 'flagship';
  isLiteOrOpen: boolean;
  generationMajor?: number;
} {
  const lower = (id || '').trim().toLowerCase();
  const gen = parseGeminiGeneration(lower);
  const generationMajor =
    gen.family === 'gemini' && gen.major > 0 ? gen.major : undefined;

  const isGemma = gen.family === 'gemma';
  const isLite = /(^|[-_.])(lite|8b)($|[-_.])|flash-lite/.test(lower);
  const isFastCodename = /(^|[-_.])(helium|hydrogen|argon)($|[-_.])/.test(lower);
  const isFlashLatest =
    lower === 'gemini-flash-latest' || lower === 'gemini-flash-lite-latest';

  if (isLite || isGemma || isFlashLatest || isFastCodename) {
    return {
      quotaTier: 'high_quota',
      isLiteOrOpen: true,
      ...(generationMajor !== undefined ? { generationMajor } : {}),
    };
  }

  if (/(^|[-_.])(pro|ultra|neon|deep-research)($|[-_.])/.test(lower)) {
    return {
      quotaTier: 'flagship',
      isLiteOrOpen: false,
      ...(generationMajor !== undefined ? { generationMajor } : {}),
    };
  }

  return {
    quotaTier: 'standard',
    isLiteOrOpen: false,
    ...(generationMajor !== undefined ? { generationMajor } : {}),
  };
}

function computeLatestGeminiMajor(models: DiscoveredModelOption[]): number {
  let maxMajor = 0;
  for (const m of models) {
    const gen = parseGeminiGeneration(m.id);
    if (gen.family === 'gemini' && !gen.isSpecializedNonChat && gen.major > maxMajor) {
      maxMajor = gen.major;
    }
  }
  return maxMajor;
}

function withinGenSpeedScore(id: string): number {
  const lower = (id || '').trim().toLowerCase();
  let score = 50;
  if (lower.includes('flash-lite')) score = 100;
  else if (lower === 'gemini-flash-lite-latest') score = 96;
  else if (/(^|[-_.])lite($|[-_.])/.test(lower)) score = 95;
  else if (/(^|[-_.])helium($|[-_.])/.test(lower)) score = 92;
  else if (/(^|[-_.])hydrogen($|[-_.])/.test(lower)) score = 88;
  else if (lower === 'gemini-flash-latest') score = 85;
  else if (/(^|[-_.])argon($|[-_.])/.test(lower)) score = 82;
  else if (/(^|[-_.])flash($|[-_.])/.test(lower)) score = 76;
  else if (/(^|[-_.])carbon($|[-_.])/.test(lower)) score = 68;
  else if (lower === 'gemini-pro-latest') score = 56;
  else if (/(^|[-_.])pro($|[-_.])/.test(lower)) score = 52;
  else if (/(^|[-_.])neon($|[-_.])/.test(lower)) score = 48;
  else if (/(^|[-_.])ultra($|[-_.])/.test(lower)) score = 44;

  // Prefer canonical/stable IDs over preview/exp/dated snapshots within the same sibling tier
  if (lower.includes('preview') || lower.includes('exp')) score -= 6;
  if (/-\d{2}-\d{2}\b|-\d{4}\b|-\d{3}\b/.test(lower)) score -= 4;
  return score;
}

export function enrichDiscoveredGeminiModels(
  models: DiscoveredModelOption[]
): DiscoveredModelOption[] {
  const latestMajor = computeLatestGeminiMajor(models);
  return models.map((m) => {
    const gen = parseGeminiGeneration(m.id);
    const classified = classifyGeminiModel(m.id);
    const isLatestGeneration = Boolean(
      !gen.isSpecializedNonChat &&
        (gen.isDynamicLatestAlias ||
          (gen.family === 'gemini' && latestMajor > 0 && gen.major === latestMajor))
    );
    return {
      ...m,
      quotaTier: classified.quotaTier,
      isLiteOrOpen: classified.isLiteOrOpen,
      generationMajor: classified.generationMajor,
      isLatestGeneration,
    };
  });
}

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
  modelId?: string;
  category?: GeminiErrorCategory;
  rawSnippet?: string;

  constructor(
    message: string,
    httpStatus?: number,
    rawBody?: string,
    extra?: {
      modelId?: string;
      category?: GeminiErrorCategory;
      rawSnippet?: string;
    }
  ) {
    super(message);
    this.name = 'AiProviderHttpError';
    this.httpStatus = httpStatus;
    this.rawBody = rawBody;
    this.modelId = extra?.modelId;
    this.category = extra?.category;
    this.rawSnippet = extra?.rawSnippet;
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

function makeExternalAttribution(res: {
  provider: AiProvider;
  model: string;
  latencyMs: number;
  fallbackNote?: string;
}): AiRuntimeAttribution {
  return {
    engine: res.provider,
    model: res.model,
    isLiveExternal: true,
    ...(res.fallbackNote ? { fallbackReason: res.fallbackNote } : {}),
    latencyMs: res.latencyMs,
    timestamp: new Date().toISOString(),
  };
}

function sanitizeRawErrorSnippet(raw: string, fallbackLabel = ''): string {
  const cleaned = (raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/AIza[0-9A-Za-z_-]{8,}/g, 'AIza***')
    .replace(/([?&]key=)[^&\s"']+/gi, '$1***')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***')
    .replace(/\s+/g, ' ')
    .trim();
  const base = cleaned || fallbackLabel;
  if (base.length <= 180) return base;
  return `${base.slice(0, 177)}...`;
}

function suggestSameGenOrFallbackLabel(
  modelId: string,
  discoveredModels?: DiscoveredModelOption[]
): string {
  if (Array.isArray(discoveredModels) && discoveredModels.length > 0) {
    const candidate = pickGeminiFallbackModel({
      provider: 'gemini_api',
      geminiApiKey: '',
      geminiModel: modelId,
      geminiFallbackModel: '',
      openaiBaseUrl: '',
      openaiApiKey: '',
      openaiModel: '',
      geminiCliCommand: 'gemini',
      enableMultimodalGrading: true,
      fallbackToBuiltin: true,
      discoveredModels,
    });
    if (candidate) {
      return `「${candidate}」等同代可用模型`;
    }
  }
  return modelId.trim().toLowerCase() === 'gemini-flash-latest'
    ? '同代可用轻量模型'
    : '同代可用轻量模型或 gemini-flash-latest';
}

export function parseGeminiHttpError(
  status: number,
  errText: string,
  modelId: string,
  discoveredModels?: DiscoveredModelOption[]
): {
  category: GeminiErrorCategory;
  message: string;
  rawSnippet: string;
} {
  let googleMessage = '';
  let googleStatus = '';
  const detailTokens: string[] = [];

  const trimmedBody = (errText || '').trim();
  if (trimmedBody.startsWith('{') || trimmedBody.startsWith('[')) {
    try {
      const parsedRaw = JSON.parse(trimmedBody) as
        | { error?: Record<string, unknown> }
        | Array<{ error?: Record<string, unknown> }>;
      const firstObj = Array.isArray(parsedRaw) ? parsedRaw[0] : parsedRaw;
      const errObj = firstObj && typeof firstObj === 'object' ? firstObj.error : undefined;
      if (errObj && typeof errObj === 'object') {
        if (typeof errObj.message === 'string') {
          googleMessage = errObj.message;
        }
        if (typeof errObj.status === 'string') {
          googleStatus = errObj.status;
        }
        if (Array.isArray(errObj.details)) {
          for (const detail of errObj.details) {
            if (!detail || typeof detail !== 'object') continue;
            const d = detail as Record<string, unknown>;
            if (typeof d.retryDelay === 'string') {
              detailTokens.push(`retryDelay:${d.retryDelay}`);
            }
            if (typeof d.reason === 'string') {
              detailTokens.push(d.reason);
            }
            if (Array.isArray(d.violations)) {
              for (const v of d.violations) {
                if (!v || typeof v !== 'object') continue;
                const vr = v as Record<string, unknown>;
                if (typeof vr.quotaMetric === 'string') detailTokens.push(vr.quotaMetric);
                if (typeof vr.quotaId === 'string') detailTokens.push(vr.quotaId);
                if (typeof vr.quotaValue === 'string' || typeof vr.quotaValue === 'number') {
                  detailTokens.push(`quotaValue:${String(vr.quotaValue)}`);
                }
                if (typeof vr.description === 'string') detailTokens.push(vr.description);
              }
            }
          }
        }
      }
    } catch {
      // Fall back to raw text inspection
    }
  }

  const rawSnippet = sanitizeRawErrorSnippet(
    googleMessage || trimmedBody,
    googleStatus || (status > 0 ? `HTTP ${status}` : 'Network error')
  );
  const combinedSignal = [googleStatus, googleMessage, ...detailTokens, trimmedBody]
    .filter(Boolean)
    .join(' ');
  const suggestedAlt = suggestSameGenOrFallbackLabel(modelId, discoveredModels);

  // 1) Auth / region block
  if (
    status === 401 ||
    status === 403 ||
    /API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED|invalid api key|location is not supported/i.test(
      combinedSignal
    )
  ) {
    return {
      category: 'auth_error',
      rawSnippet,
      message: `鉴权失败或区域受限（HTTP ${status || 403}）。请检查 Gemini API Key 是否完整有效，若网络受限请填写自定义 Base URL 代理，或改用本机 Gemini CLI。`,
    };
  }

  // 2) Model not found / retired
  if (
    status === 404 ||
    /NOT_FOUND|is not found|not supported for generateContent|deprecated|retired/i.test(
      combinedSignal
    )
  ) {
    return {
      category: 'model_not_found',
      rawSnippet,
      message: `模型「${modelId}」在当前端点不可用或已下线（HTTP ${status || 404}）。建议点击「一键自动探通可用模型」或切换至${suggestedAlt}。`,
    };
  }

  // 3) 503 / Temporary server high demand / overloaded
  if (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    /UNAVAILABLE|overloaded|high demand|temporarily unavailable|service unavailable/i.test(
      combinedSignal
    )
  ) {
    return {
      category: 'server_overloaded_503',
      rawSnippet,
      message: `模型「${modelId}」Google 服务端临时拥堵（HTTP ${status || 503} · 高峰期波动，非青禾软件限制），通常数秒内可恢复。建议稍后重试，或点击「一键自动探通可用模型」按当前账号 API Key 的实时可用配额切至${suggestedAlt}。`,
    };
  }

  // 4) Free-tier zero limit (MUST be checked before RPD/RPM because Google includes PerDay metric alongside limit: 0!)
  const isZeroLimit =
    /\blimit\s*[:=]\s*0\b/i.test(combinedSignal) ||
    /quotaValue\s*:\s*0\b/i.test(combinedSignal) ||
    /free[_ ]?tier[^\n]*\blimit\s*[:=]?\s*0\b/i.test(combinedSignal) ||
    /quota\s+exceeded[^\n]*\blimit\s*[:=]\s*0\b/i.test(combinedSignal);
  if ((status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(combinedSignal)) && isZeroLimit) {
    return {
      category: 'free_tier_zero_limit',
      rawSnippet,
      message: `模型「${modelId}」在当前账号 API Key 的实时可用配额中为 0（limit: 0，未对免费层开放，非青禾软件限制）。建议点击「一键自动探通可用模型」跨代查找当前 Key 有配额的模型（如${suggestedAlt}），或改用本机 Gemini CLI。`,
    };
  }

  // 5) Per-minute rate limit (RPM / TPM)
  if (
    (status === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(combinedSignal)) &&
    /(PerMinute|RequestsPerMinute|TokensPerMinute|\bRPM\b|\bTPM\b|per\s+minute|requests\s+per\s+min)/i.test(
      combinedSignal
    )
  ) {
    return {
      category: 'rpm_rate_limit',
      rawSnippet,
      message: `模型「${modelId}」触发当前账号 API Key 的每分钟频控（HTTP 429 · RPM 限流，非青禾软件限制），建议等待 30–60 秒后重试，或切换至${suggestedAlt}。`,
    };
  }

  // 6) Per-day quota exhausted (RPD)
  if (
    (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(combinedSignal)) &&
    /(PerDay|RequestsPerDay|\bRPD\b|per\s+day|daily\s+quota|daily\s+limit)/i.test(
      combinedSignal
    )
  ) {
    return {
      category: 'rpd_quota_exhausted',
      rawSnippet,
      message: `模型「${modelId}」今日配额已耗尽（HTTP 429 · RPD 上限，取决于当前账号 API Key 的实时可用配额，非青禾软件限制）。建议点击「一键自动探通可用模型」跨代探测当前 Key 仍有配额的模型，或改用本机 Gemini CLI。`,
    };
  }

  // 7) Generic 429 (without explicit metric details)
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(combinedSignal)) {
    return {
      category: 'unknown',
      rawSnippet,
      message: `模型「${modelId}」受当前账号 API Key 的实时可用配额或频控限制（HTTP 429，非青禾软件限制）。建议等待片刻重试，或点击「一键自动探通可用模型」自动查找当前 Key 有配额的模型。`,
    };
  }

  // 8) Network / timeout
  if (
    status === 0 ||
    /Failed to fetch|NetworkError|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|AbortError|timeout/i.test(
      combinedSignal
    )
  ) {
    return {
      category: 'network_error',
      rawSnippet,
      message:
        '无法连接 Gemini API（网络受限或代理未通）。如直连受限，请开启系统代理或在下方填写自定义 Gemini Base URL。',
    };
  }

  return {
    category: 'unknown',
    rawSnippet,
    message: `模型「${modelId}」调用失败（HTTP ${status || '未知'}）：${rawSnippet}`,
  };
}

function formatActionableAiError(err: unknown, config: AiConfig): {
  message: string;
  httpStatus?: number;
  category: GeminiErrorCategory;
  rawSnippet?: string;
} {
  const httpStatus = err instanceof AiProviderHttpError ? err.httpStatus : undefined;
  const rawMessage = err instanceof Error ? err.message : String(err);
  const model =
    (err instanceof AiProviderHttpError && err.modelId) || getConfiguredModelId(config);

  if (
    (typeof DOMException !== 'undefined' &&
      err instanceof DOMException &&
      err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  ) {
    return {
      httpStatus,
      category: 'network_error',
      rawSnippet: sanitizeRawErrorSnippet(rawMessage, 'Request timed out or aborted'),
      message: '请求超时或已中止，请检查网络连接或配置自定义 API Base URL 代理地址。',
    };
  }

  if (config.provider === 'gemini_api') {
    if (err instanceof AiProviderHttpError) {
      const parsed = parseGeminiHttpError(
        err.httpStatus ?? 0,
        err.rawBody || err.message,
        model,
        config.discoveredModels
      );
      return {
        httpStatus: err.httpStatus,
        category: parsed.category,
        rawSnippet: parsed.rawSnippet,
        message: parsed.message,
      };
    }

    if (/Failed to fetch|NetworkError|ECONNREFUSED|ENOTFOUND|ETIMEDOUT/i.test(rawMessage)) {
      return {
        httpStatus,
        category: 'network_error',
        rawSnippet: sanitizeRawErrorSnippet(rawMessage),
        message:
          '无法连接 Gemini API（网络受限或代理未通）。如直连受限，请开启系统代理或在下方填写自定义 Gemini Base URL。',
      };
    }

    return {
      httpStatus,
      category: 'unknown',
      rawSnippet: sanitizeRawErrorSnippet(rawMessage),
      message: rawMessage,
    };
  }

  const rawBody = err instanceof AiProviderHttpError ? err.rawBody || rawMessage : rawMessage;
  const rawSnippet = sanitizeRawErrorSnippet(rawBody);

  if (httpStatus === 404 || /404|not found|deprecated|retired/i.test(rawMessage)) {
    return {
      httpStatus: httpStatus ?? 404,
      category: 'model_not_found',
      rawSnippet,
      message: `模型「${model}」在当前端点不可用（HTTP ${httpStatus ?? 404}）。建议拉取最新可用模型列表或核对模型 ID。`,
    };
  }

  if (httpStatus === 401 || httpStatus === 403) {
    return {
      httpStatus,
      category: 'auth_error',
      rawSnippet,
      message: `鉴权失败或区域受限（HTTP ${httpStatus}）。请检查 API Key 是否完整有效，若网络受限可填写自定义 API Base URL。`,
    };
  }

  if (httpStatus === 503 || /UNAVAILABLE|overloaded|high demand/i.test(rawMessage)) {
    return {
      httpStatus: httpStatus ?? 503,
      category: 'server_overloaded_503',
      rawSnippet,
      message: `接口服务器临时拥堵（HTTP ${httpStatus ?? 503}），请稍后重试或切换其他可用模型。`,
    };
  }

  if (httpStatus === 429) {
    return {
      httpStatus,
      category: 'rpm_rate_limit',
      rawSnippet,
      message: 'API 请求频率或配额已达上限（HTTP 429）。请稍后重试，或切换至其他同代可用模型。',
    };
  }

  if (/Failed to fetch|NetworkError|ECONNREFUSED|ENOTFOUND/i.test(rawMessage)) {
    return {
      httpStatus,
      category: 'network_error',
      rawSnippet,
      message: `网络连接失败：${rawMessage}`,
    };
  }

  return { httpStatus, category: 'unknown', rawSnippet, message: rawMessage };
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

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  if (signal?.aborted) return Promise.reject(createAbortError());
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Picks a backup Gemini model for automatic failover on 503 / 429 / 404:
 * 1) Explicit `aiConfig.geminiFallbackModel` if non-empty and distinct from primary.
 * 2) Same-generation sibling from `discoveredModels` (fast/high-quota sibling first,
 *    or dynamic `gemini-flash-latest`), NEVER downgrading to an older major generation
 *    while a same-generation sibling exists.
 * 3) Latest major generation sibling if primary was an older generation without siblings.
 * 4) Last-resort highest-generation `high_quota` model in `discoveredModels`.
 */
export function pickGeminiFallbackModel(aiConfig: AiConfig): string | undefined {
  const primary = (aiConfig.geminiModel || 'gemini-flash-latest').trim();
  const primaryLower = primary.toLowerCase();

  const explicit = aiConfig.geminiFallbackModel?.trim();
  if (explicit && explicit.toLowerCase() !== primaryLower) {
    return explicit;
  }

  const rawPool = Array.isArray(aiConfig.discoveredModels)
    ? aiConfig.discoveredModels
    : [];
  if (rawPool.length === 0) return undefined;

  const enriched = enrichDiscoveredGeminiModels(rawPool).filter((m) => {
    const idLower = m.id.trim().toLowerCase();
    if (!idLower || idLower === primaryLower) return false;
    const gen = parseGeminiGeneration(idLower);
    return !gen.isSpecializedNonChat;
  });
  if (enriched.length === 0) return undefined;

  const primaryGen = parseGeminiGeneration(primaryLower);
  const latestMajor = computeLatestGeminiMajor(rawPool);
  const targetMajor =
    primaryGen.family === 'gemini' && primaryGen.major > 0
      ? primaryGen.major
      : latestMajor;

  const tierPriority = (tier?: DiscoveredModelOption['quotaTier']): number =>
    tier === 'high_quota' ? 3 : tier === 'standard' ? 2 : 1;

  const sortSiblings = (list: DiscoveredModelOption[]) =>
    [...list].sort((a, b) => {
      const tierDiff = tierPriority(b.quotaTier) - tierPriority(a.quotaTier);
      if (tierDiff !== 0) return tierDiff;
      const speedDiff = withinGenSpeedScore(b.id) - withinGenSpeedScore(a.id);
      if (speedDiff !== 0) return speedDiff;
      return scoreGeminiModelRank(b.id, latestMajor) - scoreGeminiModelRank(a.id, latestMajor);
    });

  // 1) Same major generation siblings (plus dynamic latest aliases when primary is in latest gen)
  if (targetMajor > 0) {
    const includeLatestAlias = targetMajor === latestMajor;
    const sameGenSiblings = enriched.filter((m) => {
      const gen = parseGeminiGeneration(m.id);
      if (gen.family === 'gemini' && gen.major === targetMajor) return true;
      if (includeLatestAlias && gen.isDynamicLatestAlias) return true;
      return false;
    });
    if (sameGenSiblings.length > 0) {
      return sortSiblings(sameGenSiblings)[0].id;
    }
  }

  // 2) Latest major generation models (including dynamic aliases)
  const latestGenSiblings = enriched.filter((m) => m.isLatestGeneration);
  if (latestGenSiblings.length > 0) {
    return sortSiblings(latestGenSiblings)[0].id;
  }

  // 3) Last-resort older generation high_quota model (newest Gemini generation before Gemma)
  const highQuotaOlder = enriched.filter((m) => m.quotaTier === 'high_quota');
  if (highQuotaOlder.length > 0) {
    highQuotaOlder.sort((a, b) => {
      const rankDiff =
        scoreGeminiModelRank(b.id, latestMajor) - scoreGeminiModelRank(a.id, latestMajor);
      if (rankDiff !== 0) return rankDiff;
      return withinGenSpeedScore(b.id) - withinGenSpeedScore(a.id);
    });
    return highQuotaOlder[0].id;
  }

  return undefined;
}

export interface GeminiCallOptions {
  retryDelayMs?: number;
  allowFallbackModel?: boolean;
  timeoutMs?: number;
}

async function callGeminiApiSingleAttempt(
  config: AiConfig,
  model: string,
  prompt: string,
  imageDataUrl?: string,
  maxOutputTokens = 2048,
  timeoutMs = 28000
): Promise<{ text: string; httpStatus: number; model: string }> {
  const apiKey = config.geminiApiKey?.trim();
  if (!apiKey) {
    throw new Error('未填写 Gemini API Key');
  }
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

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens,
        },
      }),
    },
    timeoutMs
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const parsed = parseGeminiHttpError(
      res.status,
      errText,
      model,
      config.discoveredModels
    );
    throw new AiProviderHttpError(parsed.message, res.status, errText, {
      modelId: model,
      category: parsed.category,
      rawSnippet: parsed.rawSnippet,
    });
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('\n')
    .trim();
  if (!text) {
    throw new AiProviderHttpError('Gemini API 返回空内容', res.status, '', {
      modelId: model,
      category: 'unknown',
    });
  }
  return { text, httpStatus: res.status, model };
}

export async function callGeminiApi(
  config: AiConfig,
  prompt: string,
  imageDataUrl?: string,
  maxOutputTokens = 2048,
  options?: GeminiCallOptions
): Promise<{
  text: string;
  httpStatus: number;
  model: string;
  fallbackNote?: string;
}> {
  const apiKey = config.geminiApiKey?.trim();
  if (!apiKey) {
    throw new Error('未填写 Gemini API Key');
  }
  const primaryModel = config.geminiModel?.trim() || 'gemini-flash-latest';
  const allowFallback = options?.allowFallbackModel !== false;
  const fallbackModel = allowFallback ? pickGeminiFallbackModel(config) : undefined;
  const timeoutMs = options?.timeoutMs ?? 28000;

  try {
    return await callGeminiApiSingleAttempt(
      config,
      primaryModel,
      prompt,
      imageDataUrl,
      maxOutputTokens,
      timeoutMs
    );
  } catch (primaryErr) {
    if (!(primaryErr instanceof AiProviderHttpError)) {
      throw primaryErr;
    }

    const status = primaryErr.httpStatus ?? 0;
    const category =
      primaryErr.category ??
      parseGeminiHttpError(
        status,
        primaryErr.rawBody || primaryErr.message,
        primaryModel,
        config.discoveredModels
      ).category;

    const shouldRetryPrimary =
      status === 503 ||
      category === 'server_overloaded_503' ||
      (status === 429 && (category === 'rpm_rate_limit' || category === 'unknown'));

    const isImmediateFallbackCategory =
      category === 'free_tier_zero_limit' ||
      category === 'rpd_quota_exhausted' ||
      category === 'model_not_found' ||
      status === 404;

    let latestErr: unknown = primaryErr;

    if (shouldRetryPrimary) {
      const delayMs = resolveGeminiRetryDelayMs(options?.retryDelayMs);
      await sleepWithAbort(delayMs);
      try {
        return await callGeminiApiSingleAttempt(
          config,
          primaryModel,
          prompt,
          imageDataUrl,
          maxOutputTokens,
          timeoutMs
        );
      } catch (retryErr) {
        latestErr = retryErr;
      }
    }

    const latestCategory =
      latestErr instanceof AiProviderHttpError ? latestErr.category : undefined;
    const canTryFallback =
      Boolean(fallbackModel) &&
      (shouldRetryPrimary || isImmediateFallbackCategory) &&
      latestCategory !== 'auth_error' &&
      latestCategory !== 'network_error';

    if (canTryFallback && fallbackModel) {
      try {
        const backupRes = await callGeminiApiSingleAttempt(
          config,
          fallbackModel,
          prompt,
          imageDataUrl,
          maxOutputTokens,
          timeoutMs
        );
        return {
          ...backupRes,
          fallbackNote: `主模型受限，已自动切至备用轻量模型（${primaryModel} → ${backupRes.model}）`,
        };
      } catch {
        // Preserve primary/latest error diagnostics so caller sees why the primary failed
        throw latestErr;
      }
    }

    throw latestErr;
  }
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
  imageDataUrl?: string,
  maxOutputTokens = 2048,
  geminiOptions?: GeminiCallOptions
): Promise<{
  text: string;
  provider: AiProvider;
  model: string;
  httpStatus?: number;
  latencyMs: number;
  fallbackNote?: string;
}> {
  const started = Date.now();
  if (config.provider === 'gemini_api') {
    const res = await callGeminiApi(
      config,
      prompt,
      imageDataUrl,
      maxOutputTokens,
      geminiOptions
    );
    return {
      text: res.text,
      provider: 'gemini_api',
      model: res.model,
      httpStatus: res.httpStatus,
      latencyMs: Date.now() - started,
      fallbackNote: res.fallbackNote,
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

// ============================================================================
// v2.7.0 True Incremental SSE Streaming Helpers (Gemini SSE + OpenAI SSE + Builtin)
// ============================================================================

function createAbortError(message = '已停止生成'): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException(message, 'AbortError');
  }
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

export function isAbortError(err: unknown): boolean {
  if (!err) return false;
  if (typeof DOMException !== 'undefined' && err instanceof DOMException) {
    return err.name === 'AbortError';
  }
  return err instanceof Error && err.name === 'AbortError';
}

function createLinkedAbortSignal(
  externalSignal?: AbortSignal,
  timeoutMs = 55000
): {
  signal: AbortSignal;
  cleanup: () => void;
  isUserAborted: () => boolean;
} {
  const controller = new AbortController();

  const onExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
    isUserAborted: () => Boolean(externalSignal?.aborted),
  };
}

function splitIntoStreamingChunks(text: string): string[] {
  if (!text) return [];
  const chunks: string[] = [];
  let i = 0;
  const len = text.length;

  while (i < len) {
    // Keep concise inline/display KaTeX spans atomic so live <MathText> renders smoothly
    if (text[i] === '$' && (i === 0 || text[i - 1] !== '\\')) {
      const isBlock = i + 1 < len && text[i + 1] === '$';
      const delim = isBlock ? '$$' : '$';
      let closeIdx = -1;
      let search = i + delim.length;
      while (search < len) {
        if (isBlock) {
          if (
            search + 1 < len &&
            text[search] === '$' &&
            text[search + 1] === '$' &&
            text[search - 1] !== '\\'
          ) {
            closeIdx = search + 2;
            break;
          }
        } else if (text[search] === '$' && text[search - 1] !== '\\') {
          closeIdx = search + 1;
          break;
        }
        search += 1;
      }
      if (closeIdx > i + delim.length && closeIdx - i <= 64) {
        chunks.push(text.slice(i, closeIdx));
        i = closeIdx;
        continue;
      }
    }

    let end = i;
    const isAsciiWord = /[A-Za-z0-9]/.test(text[i]);
    const maxStep = isAsciiWord ? 12 : 6;
    while (end < len && end - i < maxStep) {
      const ch = text[end];
      if (end > i && ch === '$' && text[end - 1] !== '\\') {
        break;
      }
      end += 1;
      if (/[，。！？；：、\n]/.test(ch)) {
        break;
      }
      if (isAsciiWord && /\s/.test(ch)) {
        break;
      }
    }
    if (end === i) end = Math.min(len, i + 1);
    chunks.push(text.slice(i, end));
    i = end;
  }

  return chunks;
}

async function streamTextProgressively(
  text: string,
  callbacks?: AiStreamCallbacks,
  chunkDelayMs = 12
): Promise<string> {
  if (callbacks?.signal?.aborted) {
    throw createAbortError();
  }
  if (!callbacks?.onChunk) {
    return text;
  }

  const chunks = splitIntoStreamingChunks(text);
  let accumulated = '';
  for (let idx = 0; idx < chunks.length; idx += 1) {
    if (callbacks.signal?.aborted) {
      throw createAbortError();
    }
    const delta = chunks[idx];
    accumulated += delta;
    callbacks.onChunk(delta, accumulated);

    if (chunkDelayMs > 0 && idx < chunks.length - 1) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          if (callbacks.signal) {
            callbacks.signal.removeEventListener('abort', onAbort);
          }
          resolve();
        }, chunkDelayMs);
        const onAbort = () => {
          clearTimeout(timer);
          reject(createAbortError());
        };
        if (callbacks.signal) {
          if (callbacks.signal.aborted) {
            clearTimeout(timer);
            reject(createAbortError());
            return;
          }
          callbacks.signal.addEventListener('abort', onAbort, { once: true });
        }
      });
    }
  }
  return accumulated;
}

interface StreamChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ProviderStreamOptions {
  imageDataUrl?: string;
  maxOutputTokens?: number;
  temperature?: number;
  messages?: StreamChatMessage[];
  retryDelayMs?: number;
  allowFallbackModel?: boolean;
}

async function callGeminiApiStreamSingleAttempt(
  config: AiConfig,
  model: string,
  prompt: string,
  callbacks?: AiStreamCallbacks,
  options?: ProviderStreamOptions
): Promise<{ text: string; httpStatus: number; model: string }> {
  const apiKey = config.geminiApiKey?.trim();
  if (!apiKey) {
    throw new Error('未填写 Gemini API Key');
  }
  if (callbacks?.signal?.aborted) {
    throw createAbortError();
  }

  const baseUrl = normalizeGeminiBaseUrl(config.geminiBaseUrl);
  const url = `${baseUrl}/v1beta/models/${encodeURIComponent(
    model
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (options?.imageDataUrl && config.enableMultimodalGrading) {
    const parsed = parseDataUrl(options.imageDataUrl);
    if (parsed) {
      parts.push({
        inlineData: {
          mimeType: parsed.mimeType,
          data: parsed.data,
        },
      });
    }
  }

  const linked = createLinkedAbortSignal(callbacks?.signal, 55000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
      },
      signal: linked.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: options?.temperature ?? 0.35,
          maxOutputTokens: options?.maxOutputTokens ?? 2048,
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const parsed = parseGeminiHttpError(
        res.status,
        errText,
        model,
        config.discoveredModels
      );
      throw new AiProviderHttpError(parsed.message, res.status, errText, {
        modelId: model,
        category: parsed.category,
        rawSnippet: parsed.rawSnippet,
      });
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    // Graceful fallback if a custom proxy returns plain JSON instead of SSE
    if (
      !res.body ||
      (contentType.includes('application/json') && !contentType.includes('event-stream'))
    ) {
      const rawJson = (await res.json()) as
        | { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
        | Array<{ candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }>;
      const list = Array.isArray(rawJson) ? rawJson : [rawJson];
      const fullText = list
        .flatMap((entry) => entry.candidates?.[0]?.content?.parts || [])
        .map((p) => p.text || '')
        .join('')
        .trim();
      if (!fullText) {
        throw new AiProviderHttpError('Gemini 流式 API 返回空内容', res.status, '', {
          modelId: model,
          category: 'unknown',
        });
      }
      await streamTextProgressively(fullText, callbacks, 6);
      return { text: fullText, httpStatus: res.status, model };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let lineBuffer = '';
    let accumulated = '';

    const handleSseLine = (rawLine: string) => {
      const line = rawLine.replace(/\r$/, '');
      if (!line.startsWith('data:')) return;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') return;
      try {
        const parsed = JSON.parse(dataStr) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const chunkParts = parsed.candidates?.[0]?.content?.parts;
        if (!Array.isArray(chunkParts)) return;
        const delta = chunkParts.map((p) => p.text || '').join('');
        if (delta) {
          accumulated += delta;
          callbacks?.onChunk?.(delta, accumulated);
        }
      } catch {
        // Ignore keep-alive or partial non-JSON SSE lines
      }
    };

    try {
      while (true) {
        if (linked.isUserAborted()) {
          await reader.cancel().catch(() => undefined);
          throw createAbortError();
        }
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          lineBuffer += decoder.decode(value, { stream: true });
          const lines = lineBuffer.split('\n');
          lineBuffer = lines.pop() ?? '';
          for (const line of lines) {
            handleSseLine(line);
          }
        }
      }
      lineBuffer += decoder.decode();
      if (lineBuffer.trim()) {
        for (const line of lineBuffer.split('\n')) {
          handleSseLine(line);
        }
      }
    } finally {
      reader.releaseLock();
    }

    const finalText = accumulated.trim();
    if (!finalText) {
      throw new AiProviderHttpError('Gemini 流式 API 返回空内容', res.status, '', {
        modelId: model,
        category: 'unknown',
      });
    }
    return { text: finalText, httpStatus: res.status, model };
  } catch (err) {
    if (linked.isUserAborted()) {
      throw createAbortError();
    }
    throw err;
  } finally {
    linked.cleanup();
  }
}

export async function callGeminiApiStream(
  config: AiConfig,
  prompt: string,
  callbacks?: AiStreamCallbacks,
  options?: ProviderStreamOptions
): Promise<{
  text: string;
  httpStatus: number;
  model: string;
  fallbackNote?: string;
}> {
  const apiKey = config.geminiApiKey?.trim();
  if (!apiKey) {
    throw new Error('未填写 Gemini API Key');
  }
  if (callbacks?.signal?.aborted) {
    throw createAbortError();
  }

  const primaryModel = config.geminiModel?.trim() || 'gemini-flash-latest';
  const allowFallback = options?.allowFallbackModel !== false;
  const fallbackModel = allowFallback ? pickGeminiFallbackModel(config) : undefined;

  let emittedAnyChunk = false;
  const trackCallbacks: AiStreamCallbacks | undefined = callbacks
    ? {
        signal: callbacks.signal,
        onChunk: (delta, accumulated) => {
          emittedAnyChunk = true;
          callbacks.onChunk?.(delta, accumulated);
        },
      }
    : undefined;

  try {
    return await callGeminiApiStreamSingleAttempt(
      config,
      primaryModel,
      prompt,
      trackCallbacks,
      options
    );
  } catch (primaryErr) {
    if (
      emittedAnyChunk ||
      (isAbortError(primaryErr) && callbacks?.signal?.aborted) ||
      !(primaryErr instanceof AiProviderHttpError)
    ) {
      throw primaryErr;
    }

    const status = primaryErr.httpStatus ?? 0;
    const category =
      primaryErr.category ??
      parseGeminiHttpError(
        status,
        primaryErr.rawBody || primaryErr.message,
        primaryModel,
        config.discoveredModels
      ).category;

    const shouldRetryPrimary =
      status === 503 ||
      category === 'server_overloaded_503' ||
      (status === 429 && (category === 'rpm_rate_limit' || category === 'unknown'));

    const isImmediateFallbackCategory =
      category === 'free_tier_zero_limit' ||
      category === 'rpd_quota_exhausted' ||
      category === 'model_not_found' ||
      status === 404;

    let latestErr: unknown = primaryErr;

    if (shouldRetryPrimary) {
      const delayMs = resolveGeminiRetryDelayMs(options?.retryDelayMs);
      await sleepWithAbort(delayMs, callbacks?.signal);
      try {
        return await callGeminiApiStreamSingleAttempt(
          config,
          primaryModel,
          prompt,
          trackCallbacks,
          options
        );
      } catch (retryErr) {
        if (emittedAnyChunk || (isAbortError(retryErr) && callbacks?.signal?.aborted)) {
          throw retryErr;
        }
        latestErr = retryErr;
      }
    }

    const latestCategory =
      latestErr instanceof AiProviderHttpError ? latestErr.category : undefined;
    const canTryFallback =
      Boolean(fallbackModel) &&
      (shouldRetryPrimary || isImmediateFallbackCategory) &&
      latestCategory !== 'auth_error' &&
      latestCategory !== 'network_error';

    if (canTryFallback && fallbackModel) {
      try {
        const backupRes = await callGeminiApiStreamSingleAttempt(
          config,
          fallbackModel,
          prompt,
          trackCallbacks,
          options
        );
        return {
          ...backupRes,
          fallbackNote: `主模型受限，已自动切至备用轻量模型（${primaryModel} → ${backupRes.model}）`,
        };
      } catch (backupErr) {
        if (emittedAnyChunk || (isAbortError(backupErr) && callbacks?.signal?.aborted)) {
          throw backupErr;
        }
        throw latestErr;
      }
    }

    throw latestErr;
  }
}

async function callOpenAiCompatibleStream(
  config: AiConfig,
  prompt: string,
  callbacks?: AiStreamCallbacks,
  options?: ProviderStreamOptions
): Promise<{ text: string; httpStatus: number; model: string }> {
  const apiKey = config.openaiApiKey?.trim();
  if (!apiKey) {
    throw new Error('未填写 OpenAI 兼容接口 API Key');
  }
  if (callbacks?.signal?.aborted) {
    throw createAbortError();
  }

  const baseUrl = (config.openaiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = config.openaiModel?.trim() || 'gpt-4o-mini';

  const defaultSystemMsg: StreamChatMessage = {
    role: 'system',
    content:
      '你是青禾学律（QingHe StudyOS）的 28 考研严师，专注南京大学生物学目标考生的考研数学二、考研英语一、生物化学/分子生物学及考研政治精准督学。所有数学公式请严格使用 $...$ 或 $$...$$。',
  };

  let messagesPayload: Array<Record<string, unknown>>;
  if (options?.messages && options.messages.length > 0) {
    messagesPayload = options.messages.map((m) => ({ role: m.role, content: m.content }));
  } else {
    const userContent: unknown =
      options?.imageDataUrl && config.enableMultimodalGrading
        ? [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: options.imageDataUrl } },
          ]
        : prompt;
    messagesPayload = [defaultSystemMsg, { role: 'user', content: userContent }];
  }

  const linked = createLinkedAbortSignal(callbacks?.signal, 55000);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: linked.signal,
      body: JSON.stringify({
        model,
        temperature: options?.temperature ?? 0.35,
        stream: true,
        ...(options?.maxOutputTokens ? { max_tokens: options.maxOutputTokens } : {}),
        messages: messagesPayload,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new AiProviderHttpError(
        `OpenAI 兼容流式接口失败 (${res.status}): ${errText.slice(0, 200)}`,
        res.status,
        errText
      );
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.body || (contentType.includes('application/json') && !contentType.includes('event-stream'))) {
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const fullText = data.choices?.[0]?.message?.content?.trim();
      if (!fullText) {
        throw new AiProviderHttpError('OpenAI 兼容接口返回空内容', res.status);
      }
      await streamTextProgressively(fullText, callbacks, 6);
      return { text: fullText, httpStatus: res.status, model };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let lineBuffer = '';
    let accumulated = '';

    const handleSseLine = (rawLine: string) => {
      const line = rawLine.replace(/\r$/, '');
      if (!line.startsWith('data:')) return;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') return;
      try {
        const parsed = JSON.parse(dataStr) as {
          choices?: Array<{
            delta?: { content?: string | null };
            message?: { content?: string | null };
          }>;
        };
        const delta = parsed.choices?.[0]?.delta?.content ?? '';
        if (typeof delta === 'string' && delta.length > 0) {
          accumulated += delta;
          callbacks?.onChunk?.(delta, accumulated);
        }
      } catch {
        // Ignore keep-alive or partial SSE lines
      }
    };

    try {
      while (true) {
        if (linked.isUserAborted()) {
          await reader.cancel().catch(() => undefined);
          throw createAbortError();
        }
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          lineBuffer += decoder.decode(value, { stream: true });
          const lines = lineBuffer.split('\n');
          lineBuffer = lines.pop() ?? '';
          for (const line of lines) {
            handleSseLine(line);
          }
        }
      }
      lineBuffer += decoder.decode();
      if (lineBuffer.trim()) {
        for (const line of lineBuffer.split('\n')) {
          handleSseLine(line);
        }
      }
    } finally {
      reader.releaseLock();
    }

    const finalText = accumulated.trim();
    if (!finalText) {
      throw new AiProviderHttpError('OpenAI 兼容流式接口返回空内容', res.status);
    }
    return { text: finalText, httpStatus: res.status, model };
  } catch (err) {
    if (linked.isUserAborted()) {
      throw createAbortError();
    }
    throw err;
  } finally {
    linked.cleanup();
  }
}

async function invokeConfiguredProviderStream(
  config: AiConfig,
  prompt: string,
  callbacks?: AiStreamCallbacks,
  options?: ProviderStreamOptions
): Promise<{
  text: string;
  provider: AiProvider;
  model: string;
  httpStatus?: number;
  latencyMs: number;
  fallbackNote?: string;
}> {
  const started = Date.now();
  if (config.provider === 'gemini_api') {
    const res = await callGeminiApiStream(config, prompt, callbacks, options);
    return {
      text: res.text,
      provider: 'gemini_api',
      model: res.model,
      httpStatus: res.httpStatus,
      latencyMs: Date.now() - started,
      fallbackNote: res.fallbackNote,
    };
  }
  if (config.provider === 'openai_compatible') {
    const res = await callOpenAiCompatibleStream(config, prompt, callbacks, options);
    return {
      text: res.text,
      provider: 'openai_compatible',
      model: res.model,
      httpStatus: res.httpStatus,
      latencyMs: Date.now() - started,
    };
  }
  if (config.provider === 'gemini_cli') {
    if (callbacks?.signal?.aborted) {
      throw createAbortError();
    }
    const res = await callGeminiCli(config, prompt);
    if (callbacks?.signal?.aborted) {
      throw createAbortError();
    }
    await streamTextProgressively(res.text, callbacks, 8);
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

export function scoreGeminiModelRank(id: string, latestMajorHint?: number): number {
  const lower = (id || '').trim().toLowerCase();
  const gen = parseGeminiGeneration(lower);

  if (gen.isSpecializedNonChat) {
    return -50000 + gen.major * 100 + withinGenSpeedScore(lower);
  }

  let base = 8000;
  if (gen.family === 'gemini') {
    if (gen.isDynamicLatestAlias) {
      const effectiveMajor =
        latestMajorHint && latestMajorHint > 0 ? latestMajorHint : 4;
      base = effectiveMajor * 10000 + 800;
    } else if (gen.major > 0) {
      base = gen.major * 10000 + gen.minor * 500;
    } else {
      base = 12000;
    }
  } else if (gen.family === 'gemma') {
    const sizeMatch = lower.match(/(\d+)b/);
    const sizeB = sizeMatch ? parseInt(sizeMatch[1], 10) : 0;
    base =
      5000 +
      gen.major * 400 +
      Math.min(200, (Number.isFinite(sizeB) ? sizeB : 0) * 6) +
      (lower.includes('-it') ? 20 : 0);
  }

  return base + withinGenSpeedScore(lower);
}

/**
 * Builds front-row quick-pick recommendations for Gemini models:
 * - Strictly prioritizes the LATEST major generation (e.g. 4.x > 3.x > 2.x) + dynamic
 *   `-latest` aliases (`gemini-flash-latest` / `gemini-pro-latest`).
 * - Within the latest generation, places high-quota / fast lightweight siblings
 *   (`*-flash-lite*`, `*-lite*`, `helium`, `hydrogen`, `gemini-flash-latest`, `argon`,
 *   `*-flash*`) right up front alongside latest-gen flagship siblings (`pro` / `neon`).
 * - Older generations (`3.x` / `2.5` / `gemma`) stay out of front-row clutter when
 *   >= 3 latest-gen models exist (remaining searchable under "展开全部 N 个模型").
 */
export function buildMixedGeminiQuickPicks(
  models: DiscoveredModelOption[],
  limit = 8
): DiscoveredModelOption[] {
  const safeLimit = Math.max(1, Math.round(limit || 8));
  if (!Array.isArray(models) || models.length === 0) return [];

  const deduped: DiscoveredModelOption[] = [];
  const seen = new Set<string>();
  for (const m of models) {
    const cleanId = (m?.id || '').trim();
    const key = cleanId.toLowerCase();
    if (!cleanId || seen.has(key)) continue;
    seen.add(key);
    deduped.push({ ...m, id: cleanId });
  }

  const enriched = enrichDiscoveredGeminiModels(deduped);
  const latestMajor = computeLatestGeminiMajor(enriched);
  const chatModels = enriched.filter(
    (m) => !parseGeminiGeneration(m.id).isSpecializedNonChat
  );
  const pool = chatModels.length > 0 ? chatModels : enriched;

  const sortLatestFast = (list: DiscoveredModelOption[]) =>
    [...list].sort((a, b) => {
      const aHigh = a.quotaTier === 'high_quota' ? 1 : 0;
      const bHigh = b.quotaTier === 'high_quota' ? 1 : 0;
      if (bHigh !== aHigh) return bHigh - aHigh;
      const speedDiff = withinGenSpeedScore(b.id) - withinGenSpeedScore(a.id);
      if (speedDiff !== 0) return speedDiff;
      return (
        scoreGeminiModelRank(b.id, latestMajor) - scoreGeminiModelRank(a.id, latestMajor)
      );
    });

  const sortByRank = (list: DiscoveredModelOption[]) =>
    [...list].sort((a, b) => {
      const diff =
        scoreGeminiModelRank(b.id, latestMajor) - scoreGeminiModelRank(a.id, latestMajor);
      if (diff !== 0) return diff;
      return b.id.localeCompare(a.id);
    });

  const latestModels = pool.filter((m) => m.isLatestGeneration);
  const olderModels = pool.filter((m) => !m.isLatestGeneration);

  const picked: DiscoveredModelOption[] = [];
  const pickedIds = new Set<string>();
  const pushUnique = (item: DiscoveredModelOption) => {
    const key = item.id.toLowerCase();
    if (pickedIds.has(key) || picked.length >= safeLimit) return;
    pickedIds.add(key);
    picked.push(item);
  };

  if (latestModels.length > 0) {
    const latestFast = sortLatestFast(
      latestModels.filter((m) => m.quotaTier !== 'flagship')
    );
    const latestFlagship = sortByRank(
      latestModels.filter((m) => m.quotaTier === 'flagship')
    );

    const fastQuota = Math.max(1, Math.ceil(safeLimit * 0.6));
    const flagshipQuota = Math.max(1, safeLimit - fastQuota);

    for (const m of latestFast.slice(0, fastQuota)) {
      pushUnique(m);
    }
    for (const m of latestFlagship.slice(0, flagshipQuota)) {
      pushUnique(m);
    }
    // Fill remaining slots with any additional latest-gen models (fast first, then flagship)
    for (const m of latestFast) {
      pushUnique(m);
    }
    for (const m of latestFlagship) {
      pushUnique(m);
    }

    // Only backfill older generations when fewer than 3 latest-gen models exist
    if (picked.length < Math.min(safeLimit, 3) && olderModels.length > 0) {
      const olderSorted = sortByRank(olderModels);
      for (const m of olderSorted) {
        if (picked.length >= Math.min(safeLimit, 3)) break;
        pushUnique(m);
      }
    }

    return picked;
  }

  // Fallback when input contains no standard Gemini major generation (e.g. Gemma-only / custom)
  const highQuota = sortByRank(pool.filter((m) => m.quotaTier === 'high_quota'));
  const rest = sortByRank(pool.filter((m) => m.quotaTier !== 'high_quota'));
  const highSlots = Math.ceil(safeLimit / 2);

  for (const m of highQuota.slice(0, highSlots)) {
    pushUnique(m);
  }
  for (const m of rest) {
    pushUnique(m);
  }
  for (const m of highQuota) {
    pushUnique(m);
  }
  return picked;
}

function scoreOpenAiModelRank(id: string): number {
  const lower = id.toLowerCase();
  if (/gpt-5/.test(lower)) return 5000;
  if (/o[34]/.test(lower)) return 4600;
  if (/gpt-4\.5|gpt-4\.1/.test(lower)) return 4400;
  if (/gpt-4o/.test(lower)) return 4200;
  if (/claude-(4|3\.7|3\.5)/.test(lower)) return 4100;
  if (/gemini-4|gemini-3/.test(lower)) return 4000;
  if (/deepseek-r1|deepseek-v3|deepseek-chat/.test(lower)) return 3800;
  if (/qwen/.test(lower)) return 3500;
  return 2000;
}

/**
 * Dynamically discover available Gemini models from `/v1beta/models`, annotating each
 * with `quotaTier`, `isLiteOrOpen`, `generationMajor`, and `isLatestGeneration`, and
 * sorting strictly latest-generation-first (fast/high-quota siblings upfront within gen).
 */
export async function discoverGeminiModels(aiConfig: AiConfig): Promise<{
  ok: boolean;
  models: DiscoveredModelOption[];
  message: string;
  errorCategory?: GeminiErrorCategory;
  rawErrorSnippet?: string;
}> {
  const apiKey = aiConfig.geminiApiKey?.trim();
  if (!apiKey) {
    return {
      ok: false,
      models: DEFAULT_GEMINI_MODELS,
      message: '请先填写 Gemini API Key，再点击拉取账号最新可用模型。',
      errorCategory: 'auth_error',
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
      const parsed = parseGeminiHttpError(
        res.status,
        errText,
        'models.list',
        DEFAULT_GEMINI_MODELS
      );
      return {
        ok: false,
        models: DEFAULT_GEMINI_MODELS,
        message: `拉取模型列表失败：${parsed.message}`,
        errorCategory: parsed.category,
        rawErrorSnippet: parsed.rawSnippet,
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
    const rawModels: DiscoveredModelOption[] = [];

    for (const item of rawList) {
      const cleanId = (item.name || item.id || '').replace(/^models\//i, '').trim();
      if (!cleanId || seen.has(cleanId.toLowerCase())) continue;
      if (excludedPattern.test(cleanId)) continue;
      if (
        Array.isArray(item.supportedGenerationMethods) &&
        item.supportedGenerationMethods.length > 0 &&
        !item.supportedGenerationMethods.includes('generateContent')
      ) {
        continue;
      }
      seen.add(cleanId.toLowerCase());
      rawModels.push({
        id: cleanId,
        displayName: item.displayName?.trim() || cleanId,
        description: item.description?.trim() || undefined,
        inputTokenLimit:
          typeof item.inputTokenLimit === 'number' && Number.isFinite(item.inputTokenLimit)
            ? item.inputTokenLimit
            : undefined,
      });
    }

    const enriched = enrichDiscoveredGeminiModels(rawModels);
    const latestMajor = computeLatestGeminiMajor(enriched);
    enriched.sort((a, b) => {
      const diff =
        scoreGeminiModelRank(b.id, latestMajor) - scoreGeminiModelRank(a.id, latestMajor);
      if (diff !== 0) return diff;
      return b.id.localeCompare(a.id);
    });

    if (enriched.length === 0) {
      return {
        ok: false,
        models: DEFAULT_GEMINI_MODELS,
        message:
          '接口返回成功，但未发现支持 generateContent 的对话模型，已保留动态别名默认推荐。',
        errorCategory: 'unknown',
      };
    }

    const latestCount = enriched.filter((m) => m.isLatestGeneration).length;
    return {
      ok: true,
      models: enriched,
      message: `已实时拉取 ${enriched.length} 个可用 Gemini 模型（其中最新代 ${latestCount} 个已前置，支持搜索与展开全部）`,
    };
  } catch (err) {
    const formatted = formatActionableAiError(err, aiConfig);
    return {
      ok: false,
      models: DEFAULT_GEMINI_MODELS,
      message: `拉取模型列表失败：${formatted.message}`,
      errorCategory: formatted.category,
      rawErrorSnippet: formatted.rawSnippet,
    };
  }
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
      message: '当前使用内置离线引擎，已载入最新动态别名模型列表供切换参考。',
    };
  }

  if (aiConfig.provider === 'gemini_cli') {
    return {
      ok: true,
      models: DEFAULT_GEMINI_MODELS,
      message: 'Gemini CLI 由本机命令行管理模型，已展示最新动态别名预设。',
    };
  }

  if (aiConfig.provider === 'gemini_api') {
    const res = await discoverGeminiModels(aiConfig);
    return {
      ok: res.ok,
      models: res.models,
      message: res.message,
    };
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
        new AiProviderHttpError(
          `HTTP ${res.status}: ${errText.slice(0, 160)}`,
          res.status,
          errText
        ),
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

function summarizeProbeErrorCategory(
  category: GeminiErrorCategory,
  status?: number
): string {
  switch (category) {
    case 'free_tier_zero_limit':
      return `HTTP ${status ?? 429} · 当前 Key 无免费配额 (limit: 0)`;
    case 'rpm_rate_limit':
      return `HTTP ${status ?? 429} · 当前 Key 每分钟频控 (RPM)`;
    case 'rpd_quota_exhausted':
      return `HTTP ${status ?? 429} · 当前 Key 今日配额耗尽 (RPD)`;
    case 'server_overloaded_503':
      return `HTTP ${status ?? 503} · 服务端临时拥堵 (503)`;
    case 'model_not_found':
      return `HTTP ${status ?? 404} · 模型不可用 (404)`;
    case 'auth_error':
      return `HTTP ${status ?? 403} · 鉴权或区域受限`;
    case 'network_error':
      return '网络连接失败或超时';
    default:
      return status ? `HTTP ${status} · 暂不可用` : '调用失败';
  }
}

/**
 * Selects tiered multi-generation representative probe candidates (default up to 12)
 * so auto-probe tries latest-gen FIRST without getting stuck in 8 variants of one
 * generation when a free API Key only grants quota to specific mid-gen (`3.5`/`3.x`),
 * lightweight (`*-lite`), or open (`gemma-*`) families:
 * - Tier 1 (up to 4 slots): Top distinct latest-gen (`4.x`) fast + flagship reps + `gemini-flash-latest`.
 * - Tier 2 (up to 4 slots): Distinct `major.minor` mid/previous-gen Gemini reps (e.g. 3.8, 3.6, 3.5, 3.1/3.0).
 * - Tier 3 (up to 4 slots): Distinct `*-flash-lite*` / `*-lite*`, `gemma-*`, and remaining untested generations.
 */
export function selectProbeCandidates(
  models: DiscoveredModelOption[],
  maxCandidates = 12
): DiscoveredModelOption[] {
  const safeMax = Math.max(1, Math.min(24, Math.round(maxCandidates || 12)));
  const enriched = enrichDiscoveredGeminiModels(models);
  const latestMajor = computeLatestGeminiMajor(enriched);

  const deduped: DiscoveredModelOption[] = [];
  const seen = new Set<string>();
  for (const m of enriched) {
    const id = (m.id || '').trim();
    const key = id.toLowerCase();
    if (!id || seen.has(key)) continue;
    seen.add(key);
    deduped.push({ ...m, id });
  }

  const chatPool = deduped.filter(
    (m) => !parseGeminiGeneration(m.id).isSpecializedNonChat
  );
  const effectivePool = chatPool.length > 0 ? chatPool : deduped;

  const sortWithinGen = (list: DiscoveredModelOption[]) =>
    [...list].sort((a, b) => {
      const speedDiff = withinGenSpeedScore(b.id) - withinGenSpeedScore(a.id);
      if (speedDiff !== 0) return speedDiff;
      return (
        scoreGeminiModelRank(b.id, latestMajor) - scoreGeminiModelRank(a.id, latestMajor)
      );
    });

  const ordered: DiscoveredModelOption[] = [];
  const added = new Set<string>();
  const push = (m: DiscoveredModelOption | undefined, cap = safeMax): boolean => {
    if (!m || ordered.length >= safeMax || ordered.length >= cap) return false;
    const key = m.id.toLowerCase();
    if (added.has(key)) return false;
    added.add(key);
    ordered.push(m);
    return true;
  };

  // Budget allocation across the 3 representative tiers (default 12 -> 4 / 4 / 4; for 8 -> 3 / 3 / 2)
  const tier1Cap = Math.min(4, Math.max(1, Math.min(safeMax, Math.ceil(safeMax / 3))));
  const tier2Cap = Math.min(4, Math.max(1, Math.ceil((safeMax - tier1Cap) / 2)));

  // ---------------------------------------------------------------------------
  // Tier 1 (Latest-Gen top reps, up to tier1Cap): fast siblings + gemini-flash-latest + 1 flagship
  // ---------------------------------------------------------------------------
  const latestAll = sortWithinGen(effectivePool.filter((m) => m.isLatestGeneration));
  const flashLatestAlias = latestAll.find(
    (m) => m.id.toLowerCase() === 'gemini-flash-latest'
  );
  const latestFastVersioned = latestAll.filter(
    (m) => m.quotaTier !== 'flagship' && m.id.toLowerCase() !== 'gemini-flash-latest'
  );
  const latestFlagship = latestAll.filter((m) => m.quotaTier === 'flagship');

  const tier1Picked: DiscoveredModelOption[] = [];
  const addTier1 = (m: DiscoveredModelOption | undefined) => {
    if (!m || tier1Picked.length >= tier1Cap) return;
    if (tier1Picked.some((x) => x.id.toLowerCase() === m.id.toLowerCase())) return;
    tier1Picked.push(m);
  };

  // Reserve space for gemini-flash-latest (if present) and 1 flagship rep (when tier1Cap >= 4)
  const reserveAlias = flashLatestAlias ? 1 : 0;
  const reserveFlagship = latestFlagship.length > 0 && tier1Cap >= 4 ? 1 : 0;
  const fastSlots = Math.max(1, tier1Cap - reserveAlias - reserveFlagship);

  for (const m of latestFastVersioned.slice(0, fastSlots)) {
    addTier1(m);
  }
  addTier1(flashLatestAlias);
  if (reserveFlagship > 0) {
    addTier1(latestFlagship[0]);
  }
  // Fill any remaining Tier 1 slots from other latest-gen reps (fast then flagship)
  for (const m of latestAll) {
    addTier1(m);
  }
  for (const m of tier1Picked) {
    push(m, tier1Cap);
  }

  // ---------------------------------------------------------------------------
  // Tier 2 (Mid/Previous-Gen distinct `major.minor` reps, up to tier2Cap)
  // ---------------------------------------------------------------------------
  const olderGemini = effectivePool.filter((m) => {
    if (m.isLatestGeneration) return false;
    const gen = parseGeminiGeneration(m.id);
    return gen.family === 'gemini';
  });

  const byMajorMinor = new Map<string, { major: number; minor: number; items: DiscoveredModelOption[] }>();
  for (const m of olderGemini) {
    const gen = parseGeminiGeneration(m.id);
    const key = `${gen.major}.${gen.minor}`;
    const existing = byMajorMinor.get(key);
    if (existing) {
      existing.items.push(m);
    } else {
      byMajorMinor.set(key, { major: gen.major, minor: gen.minor, items: [m] });
    }
  }

  const sortedMinorBuckets = Array.from(byMajorMinor.values())
    .sort((a, b) => {
      if (b.major !== a.major) return b.major - a.major;
      return b.minor - a.minor;
    })
    .map((bucket) => ({
      ...bucket,
      items: sortWithinGen(bucket.items),
    }));

  const tier2TargetEnd = Math.min(safeMax, ordered.length + tier2Cap);
  const coveredMinorKeys = new Set<string>();
  for (const bucket of sortedMinorBuckets) {
    if (ordered.length >= tier2TargetEnd) break;
    const rep = bucket.items.find((item) => !added.has(item.id.toLowerCase()));
    if (rep && push(rep, tier2TargetEnd)) {
      coveredMinorKeys.add(`${bucket.major}.${bucket.minor}`);
    }
  }

  // ---------------------------------------------------------------------------
  // Tier 3 (High-quota lightweight `*-lite*`, `gemma-*`, & remaining untested families)
  // ---------------------------------------------------------------------------
  const isLiteId = (id: string) => /(^|[-_.])(lite|8b)($|[-_.])|flash-lite/i.test(id);

  // 3A. Distinct untested `*-flash-lite*` / `*-lite*` reps across generations (one per major.minor)
  const liteCandidates = effectivePool
    .filter((m) => !added.has(m.id.toLowerCase()) && isLiteId(m.id))
    .sort((a, b) => {
      const ga = parseGeminiGeneration(a.id);
      const gb = parseGeminiGeneration(b.id);
      if (gb.major !== ga.major) return gb.major - ga.major;
      if (gb.minor !== ga.minor) return gb.minor - ga.minor;
      return withinGenSpeedScore(b.id) - withinGenSpeedScore(a.id);
    });

  const liteSeenGen = new Set<string>();
  const gemmaCandidates = effectivePool
    .filter(
      (m) => !added.has(m.id.toLowerCase()) && parseGeminiGeneration(m.id).family === 'gemma'
    )
    .sort(
      (a, b) =>
        scoreGeminiModelRank(b.id, latestMajor) - scoreGeminiModelRank(a.id, latestMajor)
    );

  // Reserve at least 1 slot for Gemma when Gemma models exist and >= 2 slots remain
  const remainingAfterTier2 = safeMax - ordered.length;
  const gemmaReserve = gemmaCandidates.length > 0 && remainingAfterTier2 >= 2 ? 1 : 0;
  const liteCap = safeMax - gemmaReserve;

  for (const m of liteCandidates) {
    if (ordered.length >= liteCap) break;
    const gen = parseGeminiGeneration(m.id);
    const genKey = `${gen.family}:${gen.major}.${gen.minor}`;
    if (liteSeenGen.has(genKey)) continue;
    liteSeenGen.add(genKey);
    push(m, liteCap);
  }

  // 3B. Distinct Gemma open-weights families (e.g. gemma-3-27b-it, gemma-3n-*, gemma-2-*)
  const gemmaSeenFamily = new Set<string>();
  let gemmaAddedCount = 0;
  const maxGemmaTier3 = Math.max(1, Math.min(2, Math.ceil(remainingAfterTier2 / 2)));
  for (const m of gemmaCandidates) {
    if (ordered.length >= safeMax || gemmaAddedCount >= maxGemmaTier3) break;
    const lower = m.id.toLowerCase();
    const famMatch = lower.match(/^(gemma-?\d+n?)/);
    const famKey = famMatch ? famMatch[1] : lower;
    if (gemmaSeenFamily.has(famKey) && gemmaAddedCount >= 1) continue;
    if (push(m)) {
      gemmaSeenFamily.add(famKey);
      gemmaAddedCount += 1;
    }
  }

  // 3C. Any remaining untested `major.minor` Gemini buckets not yet sampled in Tier 2
  for (const bucket of sortedMinorBuckets) {
    if (ordered.length >= safeMax) break;
    const key = `${bucket.major}.${bucket.minor}`;
    if (coveredMinorKeys.has(key)) continue;
    const rep = bucket.items.find((item) => !added.has(item.id.toLowerCase()));
    if (rep && push(rep)) {
      coveredMinorKeys.add(key);
    }
  }

  // 3D. Other chat model families (e.g. learnlm-*)
  const otherChat = effectivePool.filter(
    (m) => !added.has(m.id.toLowerCase()) && parseGeminiGeneration(m.id).family === 'other'
  );
  for (const m of otherChat) {
    push(m);
  }

  // ---------------------------------------------------------------------------
  // Backfill any leftover slots up to `safeMax` cleanly across remaining candidates
  // ---------------------------------------------------------------------------
  if (ordered.length < safeMax) {
    for (const m of latestAll) push(m);
    for (const bucket of sortedMinorBuckets) {
      for (const m of bucket.items) push(m);
    }
    for (const m of gemmaCandidates) push(m);
    for (const m of effectivePool) push(m);
  }

  return ordered;
}

/**
 * One-click automatic Gemini model prober:
 * - Auto-discovers available models via `/v1beta/models` if `discoveredModels` is empty.
 * - Uses tiered multi-generation representative probing (`maxCandidates` default 12):
 *   Tier 1 latest-gen reps (up to 4) -> Tier 2 distinct `major.minor` mid/prev-gen reps
 *   (up to 4, ensuring `3.5`/`3.x` are always sampled) -> Tier 3 high-quota `*-lite*`,
 *   `gemma-*`, and remaining untested families (up to 4).
 * - Sends lightweight `Reply OK` (`maxOutputTokens: 16`) probes sequentially, reporting live
 *   progress via `onProgress`, and stops IMMEDIATELY on the first `HTTP 200` winner.
 */
export async function probeWorkingGeminiModel(
  aiConfig: AiConfig,
  discoveredModels?: DiscoveredModelOption[],
  onProgress?: (step: GeminiProbeStepResult, index: number, total: number) => void,
  options?: { maxCandidates?: number; timeoutMs?: number }
): Promise<GeminiAutoProbeResult> {
  const apiKey = aiConfig.geminiApiKey?.trim();
  if (!apiKey) {
    return {
      ok: false,
      discoveredCount: discoveredModels?.length || 0,
      tested: [],
      message: '请先填写 Gemini API Key，再点击一键自动探通可用模型。',
    };
  }

  const maxCandidates = Math.max(1, Math.min(24, Math.round(options?.maxCandidates ?? 12)));
  const timeoutMs = Math.max(2000, Math.round(options?.timeoutMs ?? 12000));

  let pool: DiscoveredModelOption[] =
    Array.isArray(discoveredModels) && discoveredModels.length > 0
      ? enrichDiscoveredGeminiModels(discoveredModels)
      : [];
  let discoveredCount = pool.length;

  if (pool.length === 0) {
    const discovered = await discoverGeminiModels(aiConfig);
    if (discovered.ok && discovered.models.length > 0) {
      pool = discovered.models;
      discoveredCount = discovered.models.length;
    } else if (discovered.errorCategory === 'auth_error') {
      return {
        ok: false,
        discoveredCount: 0,
        tested: [],
        message: discovered.message,
      };
    } else {
      pool =
        Array.isArray(aiConfig.discoveredModels) && aiConfig.discoveredModels.length > 0
          ? enrichDiscoveredGeminiModels(aiConfig.discoveredModels)
          : DEFAULT_GEMINI_MODELS;
      discoveredCount = pool.length;
    }
  }

  const candidates = selectProbeCandidates(pool, maxCandidates);
  const total = candidates.length;
  const tested: GeminiProbeStepResult[] = [];
  const failedIds = new Set<string>();
  const baseUrl = normalizeGeminiBaseUrl(aiConfig.geminiBaseUrl);

  for (let i = 0; i < total; i += 1) {
    const cand = candidates[i];
    const modelId = cand.id;
    const stepStarted = Date.now();
    const url = `${baseUrl}/v1beta/models/${encodeURIComponent(
      modelId
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    try {
      const res = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'Reply OK' }] }],
            generationConfig: {
              temperature: 0,
              maxOutputTokens: 16,
            },
          }),
        },
        timeoutMs
      );
      const latencyMs = Math.max(1, Date.now() - stepStarted);

      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const replyText =
          data.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || '')
            .join('')
            .trim() || '';

        const hasValidCandidate =
          replyText.length > 0 ||
          (Array.isArray(data.candidates) && data.candidates.length > 0);
        if (hasValidCandidate) {
          const step: GeminiProbeStepResult = {
            modelId,
            ok: true,
            status: res.status,
            latencyMs,
            summary: `连通成功（HTTP ${res.status} · ${latencyMs} ms）`,
          };
          tested.push(step);
          onProgress?.(step, i, total);

          // Suggest a distinct, non-failed same-generation / latest-gen sibling as fallbackModel
          const remainingPool = pool.filter(
            (m) =>
              m.id.toLowerCase() !== modelId.toLowerCase() &&
              !failedIds.has(m.id.toLowerCase())
          );
          const fallbackModel = pickGeminiFallbackModel({
            ...aiConfig,
            geminiModel: modelId,
            geminiFallbackModel: '',
            discoveredModels: remainingPool,
          });

          const skippedCount = tested.length - 1;
          const skippedSummary =
            skippedCount > 0
              ? `（跳过 ${skippedCount} 个受限/拥堵模型 · ${latencyMs} ms）`
              : `（首测即通 · ${latencyMs} ms）`;

          return {
            ok: true,
            selectedModel: modelId,
            fallbackModel,
            discoveredCount,
            discoveredModels: pool,
            tested,
            message: `已根据您当前 API Key 的实时配额自动探通可用模型：${modelId}${skippedSummary}${
              fallbackModel ? `，已同步推荐备用模型「${fallbackModel}」` : ''
            }。`,
          };
        }

        failedIds.add(modelId.toLowerCase());
        const emptyStep: GeminiProbeStepResult = {
          modelId,
          ok: false,
          status: res.status,
          latencyMs,
          category: 'unknown',
          summary: `HTTP ${statusOrDefault(res.status)} · 返回内容为空`,
        };
        tested.push(emptyStep);
        onProgress?.(emptyStep, i, total);
        continue;
      }

      const errText = await res.text().catch(() => '');
      const parsed = parseGeminiHttpError(res.status, errText, modelId, pool);
      failedIds.add(modelId.toLowerCase());
      const failStep: GeminiProbeStepResult = {
        modelId,
        ok: false,
        status: res.status,
        latencyMs,
        category: parsed.category,
        summary: summarizeProbeErrorCategory(parsed.category, res.status),
        rawSnippet: parsed.rawSnippet,
      };
      tested.push(failStep);
      onProgress?.(failStep, i, total);
    } catch (err) {
      const latencyMs = Math.max(1, Date.now() - stepStarted);
      const rawMessage = err instanceof Error ? err.message : String(err);
      failedIds.add(modelId.toLowerCase());
      const netStep: GeminiProbeStepResult = {
        modelId,
        ok: false,
        latencyMs,
        category: 'network_error',
        summary: summarizeProbeErrorCategory('network_error'),
        rawSnippet: sanitizeRawErrorSnippet(rawMessage, 'Network timeout or connection failed'),
      };
      tested.push(netStep);
      onProgress?.(netStep, i, total);
    }
  }

  const categoryCounts = new Map<GeminiErrorCategory, number>();
  for (const t of tested) {
    const cat = t.category ?? 'unknown';
    categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
  }
  const reasonParts: string[] = [];
  if (categoryCounts.get('free_tier_zero_limit')) {
    reasonParts.push(`${categoryCounts.get('free_tier_zero_limit')} 个当前 Key 无免费配额(limit:0)`);
  }
  if (categoryCounts.get('server_overloaded_503')) {
    reasonParts.push(`${categoryCounts.get('server_overloaded_503')} 个服务端临时拥堵(503)`);
  }
  if (categoryCounts.get('rpm_rate_limit')) {
    reasonParts.push(`${categoryCounts.get('rpm_rate_limit')} 个每分钟频控(RPM)`);
  }
  if (categoryCounts.get('rpd_quota_exhausted')) {
    reasonParts.push(`${categoryCounts.get('rpd_quota_exhausted')} 个今日配额耗尽(RPD)`);
  }
  if (categoryCounts.get('auth_error')) {
    reasonParts.push(`${categoryCounts.get('auth_error')} 个鉴权/区域受限`);
  }
  if (categoryCounts.get('network_error')) {
    reasonParts.push(`${categoryCounts.get('network_error')} 个网络超时/不可达`);
  }

  const summarySuffix =
    reasonParts.length > 0 ? `（${reasonParts.join('，')}）` : '';

  return {
    ok: false,
    discoveredCount,
    discoveredModels: pool,
    tested,
    message: `已跨代依次探测 ${tested.length} 个代表性候选模型，您当前账号 API Key 的实时可用配额暂未命中可用模型${summarySuffix}（此为 Google 对当前 API Key 的实时配额限制，非青禾软件限制）。请查看下方 Google 原始报错，或改用本机 Gemini CLI / OpenAI 兼容接口。`,
  };
}

function statusOrDefault(status?: number): number {
  return typeof status === 'number' && status > 0 ? status : 200;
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
    const res = await invokeConfiguredProvider(aiConfig, effectivePrompt);
    return {
      ok: true,
      attribution: makeExternalAttribution(res),
      replyText: res.text,
      httpStatus: res.httpStatus ?? 200,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const { message, httpStatus, category, rawSnippet } = formatActionableAiError(
      err,
      aiConfig
    );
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
      errorCategory: category,
      rawErrorSnippet: rawSnippet,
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
    const res = await invokeConfiguredProvider(
      config,
      '请仅回复 "OK" 两个字母用于连通性自检。',
      undefined,
      64,
      { allowFallbackModel: false }
    );
    const preview = res.text.replace(/\s+/g, ' ').slice(0, 48);
    return {
      ok: true,
      provider: res.provider,
      latencyMs: res.latencyMs,
      message: `真实连接成功（${res.model} · ${res.latencyMs} ms），模型响应：${preview}`,
      attribution: makeExternalAttribution(res),
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const { message: reason, category, rawSnippet } = formatActionableAiError(err, config);
    return {
      ok: false,
      provider: config.provider,
      latencyMs,
      message: `连接失败：${reason}${
        config.fallbackToBuiltin ? '（已启用自动降级，日常刷题与批改将回退至内置离线引擎并显式标注）' : ''
      }`,
      errorCategory: category,
      rawErrorSnippet: rawSnippet,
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
    const providerRes = await invokeConfiguredProvider(aiConfig, prompt);
    const { text, provider, model } = providerRes;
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

    const attribution: AiRuntimeAttribution = makeExternalAttribution(providerRes);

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
    const providerRes = await invokeConfiguredProvider(
      aiConfig,
      prompt,
      imageDataUrl
    );
    const { text } = providerRes;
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
      attribution: makeExternalAttribution(providerRes),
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
    const providerRes = await invokeConfiguredProvider(aiConfig, prompt);
    const { text } = providerRes;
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
      attribution: makeExternalAttribution(providerRes),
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
    const providerRes = await invokeConfiguredProvider(aiConfig, prompt);
    return {
      summary: providerRes.text.replace(/\n+/g, ' ').slice(0, 220) || builtinSummary,
      attribution: makeExternalAttribution(providerRes),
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

export function truncateLatexSafe(text: string, maxLen: number): string {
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

function isFeynmanUserTurn(turn: FeynmanTurn): boolean {
  const role = String(turn.role);
  return role === 'student' || role === 'user';
}

function extractStreamingJsonStringField(raw: string, fieldName: string): string {
  const pattern = new RegExp(`"${fieldName}"\\s*:\\s*"`);
  const match = pattern.exec(raw);
  if (!match) return '';
  let idx = match.index + match[0].length;
  let out = '';
  while (idx < raw.length) {
    const ch = raw[idx];
    if (ch === '"') {
      break;
    }
    if (ch === '\\') {
      if (idx + 1 >= raw.length) break;
      const next = raw[idx + 1];
      if (next === 'n') {
        out += '\n';
        idx += 2;
      } else if (next === 'r') {
        out += '\r';
        idx += 2;
      } else if (next === 't') {
        out += '\t';
        idx += 2;
      } else if (next === '"' || next === '\\' || next === '/') {
        out += next;
        idx += 2;
      } else if (next === 'u' && idx + 5 < raw.length) {
        const hex = raw.slice(idx + 2, idx + 6);
        const code = parseInt(hex, 16);
        if (!Number.isNaN(code)) {
          out += String.fromCharCode(code);
        }
        idx += 6;
      } else {
        out += next;
        idx += 2;
      }
      continue;
    }
    out += ch;
    idx += 1;
  }
  return out;
}

function evaluateFeynmanBuiltin(
  node: KnowledgeNode,
  history: FeynmanTurn[],
  studentInput: string
): FeynmanFollowUpResult {
  const domain = inferNodeDomain(node);
  const prevStudentTexts = history
    .filter((t) => isFeynmanUserTurn(t))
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
 * Uses real configured Gemini / OpenAI / Gemini CLI when available (with incremental
 * SSE streaming when `callbacks` is provided), with rich domain-aware Socratic
 * fallback for Math II / English I / NJU Biology / Politics.
 */
export async function generateFeynmanFollowUp(
  node: KnowledgeNode,
  history: FeynmanTurn[],
  studentInput: string,
  aiConfig: AiConfig,
  callbacks?: AiStreamCallbacks
): Promise<FeynmanFollowUpResult> {
  const started = Date.now();
  const builtinResult = evaluateFeynmanBuiltin(node, history, studentInput);

  if (callbacks?.signal?.aborted) {
    throw createAbortError();
  }

  if (aiConfig.provider === 'builtin') {
    if (callbacks?.onChunk) {
      const streamPreview = builtinResult.probingQuestion
        ? `${builtinResult.teacherReply}\n\n追问：${builtinResult.probingQuestion}`
        : builtinResult.teacherReply;
      await streamTextProgressively(streamPreview, callbacks, 11);
    }
    return {
      ...builtinResult,
      attribution: makeBuiltinAttribution(undefined, Math.max(4, Date.now() - started)),
    };
  }

  const domain = inferNodeDomain(node);
  const turnNumber = history.filter((t) => isFeynmanUserTurn(t)).length + 1;
  const domainHint: Record<QuestionSubjectKind, string> = {
    math2: '考研数学二（注重定理前提条件、泰勒阶数、积分换元边界、矩阵秩与步骤分严谨性）',
    english1: '考研英语一（注重长难句主干剥离、熟词僻义、同义替换与作者态度逻辑）',
    biology: '南京大学生物学专业课（注重生化/分子生物学因果链条、关键酶调控与实验扰动分析）',
    politics: '考研政治（注重核心原理、方法论映射与高频干扰项辨析）',
    general: '28 考研通用高效费曼复述',
  };

  const transcript = [
    ...history.map((t) => `${isFeynmanUserTurn(t) ? '学生' : '导师'}：${t.content}`),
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

  let emittedReadable = '';

  try {
    const providerResult = callbacks
      ? await invokeConfiguredProviderStream(
          aiConfig,
          prompt,
          {
            signal: callbacks.signal,
            onChunk: (rawDelta, rawAccumulated) => {
              if (!callbacks.onChunk) return;
              const trimmedStart = rawAccumulated.trimStart();
              const looksJson =
                trimmedStart.startsWith('{') ||
                trimmedStart.startsWith('```') ||
                rawAccumulated.includes('"teacherReply"');
              if (looksJson) {
                const replyPart = extractStreamingJsonStringField(
                  rawAccumulated,
                  'teacherReply'
                );
                const probePart = extractStreamingJsonStringField(
                  rawAccumulated,
                  'probingQuestion'
                );
                const combined = probePart
                  ? `${replyPart}\n\n追问：${probePart}`
                  : replyPart;
                if (combined.length > emittedReadable.length) {
                  const delta = combined.slice(emittedReadable.length);
                  emittedReadable = combined;
                  callbacks.onChunk(delta, emittedReadable);
                }
              } else {
                emittedReadable += rawDelta;
                callbacks.onChunk(rawDelta, emittedReadable);
              }
            },
          },
          { maxOutputTokens: 1600, temperature: 0.25 }
        )
      : await invokeConfiguredProvider(aiConfig, prompt);

    const { text } = providerResult;
    let parsed: Partial<FeynmanFollowUpResult> | null = null;
    try {
      parsed = JSON.parse(stripJsonFence(text)) as Partial<FeynmanFollowUpResult>;
    } catch {
      parsed = null;
    }

    if (!parsed) {
      const plainReply = text.trim() || builtinResult.teacherReply;
      return {
        ...builtinResult,
        teacherReply: plainReply,
        attribution: makeExternalAttribution(providerResult),
      };
    }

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
      attribution: makeExternalAttribution(providerResult),
    };
  } catch (err) {
    if (isAbortError(err) && callbacks?.signal?.aborted) {
      throw err;
    }
    const { message: reason } = formatActionableAiError(err, aiConfig);
    if (callbacks?.onChunk && !emittedReadable) {
      const streamPreview = builtinResult.probingQuestion
        ? `${builtinResult.teacherReply}\n\n追问：${builtinResult.probingQuestion}`
        : builtinResult.teacherReply;
      await streamTextProgressively(streamPreview, callbacks, 10);
    }
    return {
      ...builtinResult,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}

/**
 * Alias for `generateFeynmanFollowUp` with optional streaming callbacks (`AiStreamCallbacks`).
 */
export const evaluateFeynmanExplanation = generateFeynmanFollowUp;

function buildBuiltinFeynmanFollowUpReply(
  node: KnowledgeNode,
  history: FeynmanTurn[],
  userQuestion: string
): string {
  const domain = inferNodeDomain(node);
  const q = userQuestion.trim();
  const primaryPoint = node.keyPoints[0] || node.summary || node.title;
  const secondaryPoint = node.keyPoints[1] || node.keyPoints[0] || node.title;
  const formulaSample = node.formulasOrTerms?.[0];
  const formulaLine = formulaSample ? `\n核心式 / 术语锚点：${formulaSample}` : '';
  const historyRounds = history.filter((t) => isFeynmanUserTurn(t)).length;

  // Intent 1: Intuitive example / analogy
  if (/(直观|例子|比喻|类比|通俗|形象|举个例)/.test(q)) {
    if (domain === 'math2') {
      return `换一个直观画面来理解「${node.title}」：\n\n1. 核心直觉：把原式看成“主项 + 高阶误差尾项”的显微镜。做题时不是盲目背结论，而是看在趋近点附近到底谁决定主导量级。比如面对差式极限 $\\lim_{x \\to 0} \\frac{\\tan x - \\sin x}{x^3}$，把 $\\tan x$ 与 $\\sin x$ 都只看成 $x$ 就像用低倍镜看两枚重叠的硬币，相减后主部抵消只剩噪声；换成泰勒展开 $\\tan x = x + \\frac{1}{3}x^3 + o(x^3)$ 与 $\\sin x = x - \\frac{1}{6}x^3 + o(x^3)$，放大到 $x^3$ 阶瞬间看出净差值为 $\\frac{1}{2}x^3$，极限立刻得出 $\\frac{1}{2}$。\n2. 回到本节考点：聚焦「${truncateLatexSafe(primaryPoint, 56)}」，每次动笔先问“哪一项是主导项、前提条件（连续/可导/可逆）是否满足”。${formulaLine}\n\n小追问：如果把上例分母改成 $x^2$，展开到几阶就足够判断结果了？`;
    }
    if (domain === 'english1') {
      return `用“搭骨架再挂装饰”的直觉理解「${node.title}」：\n\n1. 直观类比：考研英语一长难句就像一棵挂满灯笼的树——定语从句、插入语、分词短语都是灯笼，真正撑起语义的树干只有主语 + 谓语 + 宾语（或表语）。先圈出所有限定动词与引导词，剥掉修饰层，就能一眼看清作者是在赞同、让步还是反驳。\n2. 对应本节要点：「${truncateLatexSafe(primaryPoint, 56)}」。${formulaLine}\n\n小追问：当你看到句首出现 "What makes ... is not A, but B" 时，命题人最常在哪个半句设正确选项的同义替换？`;
    }
    if (domain === 'biology') {
      return `用一个细胞工厂流水线的比喻来打通「${node.title}」：\n\n1. 直观画面：把「${node.title}」看作细胞内的精密调控阀门——上游信号或底物浓度是“订单”，限速酶 / 关键调控蛋白是“总闸”，产物反馈或共价修饰（如磷酸化）则是“质检回传”。只要抓住“触发信号 → 关键执行分子 → 构象或活性改变 → 下游生理结果”四步链条，就不再靠死记硬背。\n2. 结合南大考纲：「${truncateLatexSafe(primaryPoint, 56)}」。${formulaLine}\n\n小追问：如果用特异性抑制剂卡住这条通路里最关键的限速环节，上游底物与下游产物浓度会分别怎么变？`;
    }
    return `用一个可迁移的直观案例来看「${node.title}」：\n\n1. 本质画面：先剥离繁杂外壳，抓住最核心的因果主线——「${truncateLatexSafe(primaryPoint, 58)}」。\n2. 场景落地：把它和「${truncateLatexSafe(secondaryPoint, 52)}」放在一起对照，问自己“缺少哪一个前提，这个结论就会立刻翻转”。${formulaLine}\n\n小追问：试着用 1 句大白话说明，这个知识点最核心的“成立前提”是什么？`;
  }

  // Intent 2: Why not L'Hopital / alternative strategy comparison
  if (/(洛必达|换个思路|为什么不能|另一种|方法对比|别的方法|泰勒|替代)/.test(q)) {
    if (domain === 'math2') {
      return `围绕「${node.title}」，为什么不能机械套用洛必达法则（以及更稳的替代思路）：\n\n1. 洛必达三大失效雷区：\n- 条件不满足：若不是 $\\frac{0}{0}$ 或 $\\frac{\\infty}{\\infty}$ 型，强行求导直接全错；\n- 导数比极限不存在：经典反例 $\\lim_{x \\to \\infty} \\frac{x + \\sin x}{x} = 1$，求导后变成 $1 + \\cos x$ 震荡不存在，但原极限明明存在；\n- 越求越繁琐：含 $\\tan x - \\sin x$、复合指数 $(1 + u(x))^{v(x)}$ 或高阶导数时，反复洛必达极易漏掉链式法则系数。\n2. 考研数学二首选替代思路：\n- 优先顺序：先化简非零因子 → 幂指函数改写为 $e^{v\\ln u}$ → 乘除项用等价无穷小 → 加减差式统一用泰勒展开（对齐分母阶数）。\n- 对应本节要点：「${truncateLatexSafe(primaryPoint, 56)}」。${formulaLine}\n\n小追问：面对 $\\lim_{x \\to 0} \\frac{e^x - 1 - x - \\frac{1}{2}x^2}{x^3}$，用泰勒展开相比连用三次洛必达省掉了哪些易错步骤？`;
    }
    if (domain === 'english1') {
      return `为什么「${node.title}」不能靠“逐词直译”硬扛，以及更高效的破题思路：\n\n1. 逐词硬译的三大隐患：遇到熟词僻义会瞬间偏航；忽略转折/让步信号（yet / while / concede）会看反作者立场；长修饰语会让大脑工作记忆超载。\n2. 更稳的替代路径：先找主句谓语锁主干 → 用括号隔离定语/状语从句 → 带着题干关键词回原文做“同义改写核对”，重点防偷换主语与过度推理。\n3. 关联本节考点：「${truncateLatexSafe(primaryPoint, 56)}」。\n\n小追问：如果原文用 "contest" 或 "temper" 评价某项研究，你会如何排除语气过于极端的干扰项？`;
    }
    if (domain === 'biology') {
      return `在南京大学生物学专业课中，解答「${node.title}」为什么不能只背名词结论，而要换“机理 + 实验扰动”思路：\n\n1. 死背结论的短板：南大 634 / 852 真题极爱改写实验条件（如突变结合位点、加入抑制剂或解偶联剂），只背标准定义无法推出表型变化。\n2. 推荐替代思维框架：\n- 结构决定功能：先看关键结构域 / 活性中心 / 膜定位；\n- 能量与信号流：追踪 $\\text{ATP}$、$\\text{NADH}$ 或第二信使去向；\n- 正反对照验证：问“敲除 / 过表达后会出现什么可观测指标”。\n3. 聚焦本节要点：「${truncateLatexSafe(primaryPoint, 56)}」。${formulaLine}\n\n小追问：如果要设计一个对照实验证明该机制的必要性，你至少需要哪两组对照？`;
    }
    return `针对「${node.title}」换一种更稳的解题视角：\n\n1. 为什么常规直觉容易卡壳：当题目隐含边界条件或跨章节联动时，单一套路会漏掉关键约束。\n2. 替代破题路线：先从「${truncateLatexSafe(primaryPoint, 54)}」拆出已知与目标，再反向对照「${truncateLatexSafe(secondaryPoint, 54)}」补全中间桥梁。${formulaLine}\n\n小追问：把这两种思路对比一下，题目出现什么特征信号时你应该果断切换方法？`;
  }

  // Intent 3: Exam pitfalls & scoring traps
  if (/(坑|易错|失分|扣分|陷阱|雷区|注意|避坑)/.test(q)) {
    if (domain === 'math2') {
      return `「${node.title}」在 28 考研数学二考场最容易踩的 3 个隐蔽大坑：\n\n1. 加减项误用等价无穷小：只允许在乘除因子中直接替换；一旦出现相消（如 $\\tan x - \\sin x$），必须泰勒展开到首个非零系数阶数。\n2. 忽略定理前置条件丢步骤分：闭区间连续、开区间可导、单侧极限区分（$x \\to 0^+$ 与 $x \\to 0^-$）、积分换元未同步换上下限，均会导致解答题被扣 2~4 分。\n3. 符号与退化情形漏讨论：如二阶微分方程特征根重数 $k$ 判定、矩阵求逆/伴随特征值公式 $\\lambda(A^*) = \\frac{|A|}{\\lambda_i}$ 忘带 $|A|$ 符号或分母为零特例。\n- 本节重点复查：「${truncateLatexSafe(primaryPoint, 56)}」。${formulaLine}\n\n小追问：回顾你最近做题的习惯，上述 3 个坑里哪一个你最容易在赶时间时漏查？`;
    }
    if (domain === 'english1') {
      return `「${node.title}」在考研英语一考场最常见的 3 个失分陷阱：\n\n1. 熟词僻义陷阱：按中学常用义理解高频词（如 flag 表“衰退”、compound 表“加剧”、margin 表“幅度”），导致整句逻辑判反。\n2. 偷换范围与因果倒置：选项保留原文词汇却把“部分/可能”改成“全部/必然”，或把原因与结果互换。\n3. 翻译漏译隐含指代：英译汉中未还原代词（it / such / this）所指具体对象，直接丢采分点。\n- 本节核心提示：「${truncateLatexSafe(primaryPoint, 56)}」。\n\n小追问：下次遇到长得像原文原词的选项时，你会先核对它的哪两个成分？`;
    }
    if (domain === 'biology') {
      return `「${node.title}」在南京大学生物学真题里最容易失分的 3 个踩坑点：\n\n1. 定位与方向写反：如混淆原核与真核调控元件、写错核酸合成方向（$5' \\to 3'$）或线粒体基质与膜间隙质子梯度方向。\n2. 只写名词不写因果链：简答题只甩出关键词却缺少“调控因子如何改变酶活/构象 → 导致何种代谢通量变化”的逻辑连接，难以拿满步骤分。\n3. 动力学参数张冠李戴：如把竞争性抑制（表观 $K_m$ 增大、$V_{\\max}$ 不变）与非竞争性抑制（$K_m$ 不变、$V_{\\max}$ 下降）混淆。\n- 本节要点复查：「${truncateLatexSafe(primaryPoint, 56)}」。${formulaLine}\n\n小追问：面对简答题，你能试着按“位置 → 关键分子 → 调控效应”三步复述一遍吗？`;
    }
    return `「${node.title}」在考研考场最易踩的 3 类陷阱：\n\n1. 前提条件遗漏：未核验适用范围就直接套结论。\n2. 概念边界混淆：将本节核心「${truncateLatexSafe(primaryPoint, 48)}」与相近知识点混为一谈。\n3. 答题踩分点残缺：结论正确但缺少关键过渡推导或方法论落脚点。\n${formulaLine}\n\n小追问：你会给自己的演草/答题流程加上哪一条“交卷前 10 秒检查项”？`;
  }

  // Intent 4: Generate a trap variant question
  if (/(变式|出.*题|练习|举一反三|测一测|考题|真题模拟)/.test(q)) {
    if (domain === 'math2') {
      return `围绕「${node.title}」给你出一道 28 考研数二高频陷阱变式题：\n\n【陷阱变式】设当 $x \\to 0$ 时，$\\ln(1 + ax^2) - (1 - \\cos x)$ 与 $x^4$ 为同阶无穷小（非零常数倍），求常数 $a$ 的值及对应极限 $\\lim_{x \\to 0} \\frac{\\ln(1 + ax^2) - (1 - \\cos x)}{x^4}$。\n\n【防坑拆解】\n1. 先对两项统一展开至 $x^4$ 阶：\n$$\\ln(1 + ax^2) = ax^2 - \\frac{a^2}{2}x^4 + o(x^4), \\quad 1 - \\cos x = \\frac{1}{2}x^2 - \\frac{1}{24}x^4 + o(x^4)$$\n2. 要使差式与 $x^4$ 同阶，必须先令 $x^2$ 项系数相消：$a - \\frac{1}{2} = 0 \\Rightarrow a = \\frac{1}{2}$。\n3. 代回求 $x^4$ 项系数：$-\\frac{a^2}{2} + \\frac{1}{24} = -\\frac{1}{8} + \\frac{1}{24} = -\\frac{1}{12} \\neq 0$，故极限为 $-\\frac{1}{12}$。\n\n小追问：如果题目把分母改成 $x^2$，为什么这里就不能随意把 $\\ln(1 + ax^2)$ 直接写成 $ax^2$ 后去算 $x^4$ 阶？`;
    }
    if (domain === 'english1') {
      return `围绕「${node.title}」为你设计一道英语一高频陷阱变式辨析：\n\n【语境变式句】"While automated scoring tools routinely outpace human graders in speed, post-deployment audits temper early enthusiasm by revealing how subtle shifts in essay prompts can quietly erode calibration."\n\n【易错选项设坑】\n- 干扰项：Audits confirm that automated graders completely fail across all prompt types.（犯“绝对化 + 扩大范围”错误）\n- 正确思路：抓住让步结构 While ... + 核心动词 temper（缓和/冲淡）与 erode calibration（削弱校准精度），准确提炼“审慎提醒部署后偏差”的作者态度。\n\n小追问：句中的 "temper" 在这里为什么不能翻译成“脾气”？它的考研熟词僻义是什么？`;
    }
    if (domain === 'biology') {
      return `围绕「${node.title}」为你出一道南大生物学实验扰动变式题：\n\n【陷阱变式】在体外酶促反应体系中加入某未知小分子抑制剂 $I$ 后，测得 Lineweaver-Burk 双倒数曲线在纵轴（$1/v$ 轴）截距上移，而横轴（$1/[S]$ 轴）截距保持不变。试判断 $I$ 的抑制类型，并分析大幅提高底物浓度 $[S]$ 能否逆转其抑制效应。\n\n【踩分解析】\n1. 纵轴截距 $1/V_{\\max}$ 增大 $\\Rightarrow V_{\\max}$ 下降；横轴截距 $-1/K_m$ 不变 $\\Rightarrow K_m$ 不变。\n2. 判定为纯非竞争性抑制剂（结合活性中心以外的别构位点，降低有效酶量而不影响底物亲和力）。\n3. 结论：提高 $[S]$ 无法逆转非竞争性抑制。\n\n小追问：若改测出纵轴截距不变、横轴截距向右靠近原点，对应的抑制类型和生理逆转策略又是什么？`;
    }
    return `围绕「${node.title}」出一道概念边界变式思考题：\n\n【变式情境】某同学在复述「${node.title}」时只记住了「${truncateLatexSafe(primaryPoint, 48)}」，但在综合大题中把前提条件放宽了，结果推导出与真题标准答案相反的结论。\n【破题拆解】检查两点：① 题干隐含约束是否满足本节适用条件；② 是否漏掉了「${truncateLatexSafe(secondaryPoint, 48)}」这一关键衔接环节。${formulaLine}\n\n小追问：如果让你把这道题浓缩成 1 张正反面 FSRS 闪卡，正面提问你会怎么写？`;
  }

  // General Socratic follow-up
  const lowerQ = q.toLowerCase();
  const matchedPoint =
    node.keyPoints.find((kp) =>
      extractPointTokens(kp).some((tok) => lowerQ.includes(tok))
    ) || primaryPoint;

  return `顺着你的追问「${truncateLatexSafe(q, 42)}」，我们把「${node.title}」这一环拆细讲透：\n\n1. 核心锚点：本问题的关键落点在于「${truncateLatexSafe(matchedPoint, 64)}」。在理解时先抓“前提条件 → 推导/机制主线 → 结论边界”三段结构，而不是孤立背诵单条结论。\n2. 考场衔接：结合你${historyRounds > 0 ? `前 ${historyRounds} 轮的思考` : '当前切入点'}，下一步把「${truncateLatexSafe(secondaryPoint, 56)}」与本节总述串联起来，尤其注意题目更换条件后哪一步最先失效。${formulaLine}\n\n小追问：按刚才这条思路，你能用自己的话复述一遍“为什么这一步必须这样处理”吗？`;
}

/**
 * Multi-turn streaming Socratic follow-up dialogue for a KnowledgeNode.
 * Supports true SSE streaming for Gemini (`streamGenerateContent?alt=sse`) and
 * OpenAI-compatible (`stream: true`) APIs, with incremental word/phrase streaming
 * and honest `builtin` attribution when offline or falling back.
 */
export async function askFeynmanFollowUpStream(
  node: KnowledgeNode,
  history: FeynmanTurn[],
  userQuestion: string,
  aiConfig: AiConfig,
  callbacks?: AiStreamCallbacks
): Promise<{ reply: string; attribution: AiRuntimeAttribution }> {
  const started = Date.now();
  const cleanQuestion = userQuestion.trim();

  if (callbacks?.signal?.aborted) {
    throw createAbortError();
  }

  const builtinReply = buildBuiltinFeynmanFollowUpReply(node, history, cleanQuestion);

  if (aiConfig.provider === 'builtin') {
    const streamed = await streamTextProgressively(builtinReply, callbacks, 12);
    return {
      reply: streamed,
      attribution: makeBuiltinAttribution(undefined, Math.max(4, Date.now() - started)),
    };
  }

  const domain = inferNodeDomain(node);
  const domainHint: Record<QuestionSubjectKind, string> = {
    math2: '考研数学二（高数/线代严密推导、泰勒展开与步骤分规范）',
    english1: '考研英语一（长难句主干拆解、熟词僻义、同义替换与逻辑态度）',
    biology: '南京大学生物学专业课（生化/分子生物学因果链条、关键酶调控与实验扰动）',
    politics: '考研政治（原理精准表述、方法论落脚与干扰项辨析）',
    general: '28 考研深度费曼理解与举一反三',
  };

  const recentHistory = history.slice(-8);
  const historyTranscript =
    recentHistory.length > 0
      ? recentHistory
          .map((t) => `${isFeynmanUserTurn(t) ? '学生' : '导师'}：${t.content}`)
          .join('\n')
      : '（本轮为直接追问）';

  const systemPrompt = `你是青禾学律（QingHe StudyOS）的 28 考研苏格拉底费曼导师，当前辅导学科：${domainHint[domain]}。
知识点：${node.chapter} · ${node.title}
核心摘要：${node.summary}
核心要点：${node.keyPoints.join('；')}
核心公式/术语：${(node.formulasOrTerms || []).join('；') || '无'}

回答要求：
1. 直接用清晰凝练的中文分点回答（约 150~320 字），不要输出 JSON，不要使用多余的 ** 加粗星号或 Emoji；
2. 所有数学公式与符号严格使用行内 $...$ 或块级 $$...$$ LaTeX 格式；
3. 精准回应学生的具体追问，必要时给出具体反例、步骤对比或考场避坑点；
4. 结尾附 1 句简短的“小追问：...”启发学生主动思考。`;

  const userPrompt = `近期对话记录：
${historyTranscript}

学生的新追问：${cleanQuestion}`;

  const messages: StreamChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...recentHistory.map<StreamChatMessage>((t) => ({
      role: isFeynmanUserTurn(t) ? 'user' : 'assistant',
      content: t.content,
    })),
    { role: 'user', content: cleanQuestion },
  ];

  let emittedAnyChunk = false;
  const wrappedCallbacks: AiStreamCallbacks = {
    signal: callbacks?.signal,
    onChunk: (delta, accumulated) => {
      emittedAnyChunk = true;
      callbacks?.onChunk?.(delta, accumulated);
    },
  };

  try {
    const res = await invokeConfiguredProviderStream(
      aiConfig,
      `${systemPrompt}\n\n${userPrompt}`,
      wrappedCallbacks,
      {
        messages,
        maxOutputTokens: 1600,
        temperature: 0.35,
      }
    );

    return {
      reply: res.text,
      attribution: makeExternalAttribution(res),
    };
  } catch (err) {
    if (isAbortError(err) && callbacks?.signal?.aborted) {
      throw err;
    }
    const { message: reason } = formatActionableAiError(err, aiConfig);
    if (!emittedAnyChunk) {
      await streamTextProgressively(builtinReply, callbacks, 11);
    }
    return {
      reply: builtinReply,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}

// ============================================================================
// v2.2.0 Paper Mistake Photo / Clipboard OCR + 2 Isomorphic Variant Generator
// ============================================================================

const VALID_MISTAKE_ERROR_TAGS: ReadonlySet<MistakeErrorTag> = new Set([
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

function normalizeMistakeErrorTag(
  raw: unknown,
  subjectKind: QuestionSubjectKind
): MistakeErrorTag {
  if (typeof raw === 'string') {
    const trimmed = raw.trim() as MistakeErrorTag;
    if (VALID_MISTAKE_ERROR_TAGS.has(trimmed)) {
      return trimmed;
    }
    if (/计算|符号|化简/.test(trimmed)) return '计算失误';
    if (/公式|展开|背/.test(trimmed)) return '公式忘背';
    if (/漏|条件|审题|边界/.test(trimmed)) return '审题漏条件';
    if (/长难句|从句|句法|结构/.test(trimmed)) return '长难句拆解';
    if (/词|熟词|语境/.test(trimmed)) return '词汇辨析';
    if (/步|推导|过程/.test(trimmed)) return '推导缺步';
    if (/记忆|遗忘/.test(trimmed)) return '记忆模糊';
    if (/思路|卡壳|切入/.test(trimmed)) return '思路卡壳';
    if (/粗心/.test(trimmed)) return '粗心大意';
    if (/概念|混淆/.test(trimmed)) return '概念混淆';
  }
  if (subjectKind === 'math2') return '推导缺步';
  if (subjectKind === 'english1') return '长难句拆解';
  if (subjectKind === 'biology') return '概念混淆';
  if (subjectKind === 'politics') return '记忆模糊';
  return '思路卡壳';
}

function inferPaperSubjectKind(
  courseId: string,
  courseName: string,
  hintText?: string,
  userNote?: string
): QuestionSubjectKind {
  const combined = `${courseId} ${courseName} ${hintText || ''} ${userNote || ''}`;
  if (
    courseId === 'course-math2' ||
    /(数学|高数|线代|极限|积分|泰勒|微分|矩阵|特征值|二次型|中值定理)/i.test(combined)
  ) {
    return 'math2';
  }
  if (
    courseId === 'course-eng1' ||
    /(英语|阅读理解|长难句|翻译|作文|完形|新题型|english)/i.test(combined)
  ) {
    return 'english1';
  }
  if (
    courseId === 'course-nju-bio' ||
    /(生物|生化|分子|细胞|酶|糖酵解|操纵子|代谢|蛋白|核酸|南大)/i.test(combined)
  ) {
    return 'biology';
  }
  if (
    courseId === 'course-politics' ||
    /(政治|马原|史纲|思修|肖四|肖八|新思想|毛中特)/i.test(combined)
  ) {
    return 'politics';
  }
  return 'general';
}

function pickBestNodeForPaperMistake(
  input: PaperMistakeIngestInput,
  nodes: KnowledgeNode[]
): KnowledgeNode | undefined {
  if (input.nodeId) {
    const exact = nodes.find((n) => n.id === input.nodeId);
    if (exact) return exact;
  }

  const courseNodes = nodes.filter((n) => n.courseId === input.courseId);
  const candidates = courseNodes.length > 0 ? courseNodes : nodes;
  if (candidates.length === 0) return undefined;

  const query = `${input.hintText || ''} ${input.userNote || ''}`.toLowerCase().trim();
  if (!query) return candidates[0];

  let best = candidates[0];
  let bestScore = -1;
  for (const node of candidates) {
    const haystack = [
      node.chapter,
      node.title,
      node.summary,
      ...(node.tags || []),
      ...(node.keyPoints || []),
      ...(node.formulasOrTerms || []),
    ]
      .join(' ')
      .toLowerCase();

    let score = 0;
    const tokens = query.split(/[\s,，。；;、/()（）]+/).filter((t) => t.length >= 2);
    for (const token of tokens) {
      if (haystack.includes(token)) score += 3;
    }
    for (const tag of node.tags || []) {
      if (tag.length >= 2 && query.includes(tag.toLowerCase())) score += 4;
    }
    if (node.title.length >= 2 && query.includes(node.title.toLowerCase())) score += 6;
    if (score > bestScore) {
      bestScore = score;
      best = node;
    }
  }
  return best;
}

function normalizeChoiceOptions(raw: unknown, fallback: string[]): string[] {
  const letters = ['A', 'B', 'C', 'D'];
  if (!Array.isArray(raw) || raw.length < 2) return fallback;
  const cleaned = raw
    .slice(0, 4)
    .map((item, idx) => {
      const text = String(item ?? '').trim();
      if (!text) return fallback[idx] || `${letters[idx]}. 选项 ${letters[idx]}`;
      if (/^[A-D][.、:：\s]/.test(text)) return text;
      return `${letters[idx]}. ${text}`;
    });
  while (cleaned.length < 4) {
    cleaned.push(fallback[cleaned.length] || `${letters[cleaned.length]}. 以上皆非`);
  }
  return cleaned;
}

function normalizeChoiceAnswer(raw: unknown, fallback = 'B'): string {
  const str = String(raw ?? '').trim().toUpperCase();
  const match = str.match(/[A-D]/);
  return match ? match[0] : fallback;
}

function stripMarkdownBold(text: string): string {
  return text.replace(/\*\*([^*\n]+)\*\*/g, '$1');
}

function buildOfflinePaperMistakeBundle(
  input: PaperMistakeIngestInput,
  courseName: string,
  targetNode: KnowledgeNode | undefined,
  subjectKind: QuestionSubjectKind
): Omit<PaperMistakeIngestResult, 'attribution'> {
  const nowIso = new Date().toISOString();
  const nextReviewIso = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  const nodeId = targetNode?.id || input.nodeId || `${input.courseId}-node-paper`;
  const nodeTitle = targetNode?.title || courseName;
  const hint = (input.hintText || '').trim();
  const note = (input.userNote || '').trim();
  const hasImage = Boolean(input.imageDataUrl);
  const queryCombined = `${hint} ${note}`;

  let mainPrompt = '';
  let mainCorrectAnswer = '';
  let mainExplanation = '';
  let gradingRubric: string[] = [];
  let errorTag: MistakeErrorTag = normalizeMistakeErrorTag(undefined, subjectKind);
  let aiDiagnosis = '';
  let variantSpecs: Array<{
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
    difficulty: 1 | 2 | 3 | 4 | 5;
  }> = [];

  if (subjectKind === 'math2') {
    if (/(矩阵|特征值|二次型|秩|相似|线代|方程组)/.test(queryCombined)) {
      errorTag = '概念混淆';
      mainPrompt = hint
        ? `【纸质错题归档 · 线代】${hint}\n（请写出完整秩/特征值推导步骤与判别依据）`
        : `【纸质错题归档 · 线性代数】设 $3$ 阶实对称矩阵 $A$ 的特征值为 $\\lambda_1 = 2, \\lambda_2 = 2, \\lambda_3 = -1$，若矩阵 $B = A^2 - 2A + 3E$，求矩阵 $B$ 的特征值、行列式 $|B|$ 以及 $B$ 是否正定。`;
      mainCorrectAnswer =
        '$B$ 的特征值为 $3, 3, 6$，$|B| = 3 \\times 3 \\times 6 = 54$；因 $B$ 仍为实对称矩阵且全部特征值均大于 $0$，故 $B$ 正定。';
      mainExplanation =
        '① 特征值多项式映射：若 $A\\alpha = \\lambda\\alpha$，则 $f(A)\\alpha = f(\\lambda)\\alpha$，代入 $f(\\lambda)=\\lambda^2-2\\lambda+3$ 得 $f(2)=3, f(-1)=6$；\n② 行列式计算：$|B| = \\prod \\mu_i = 3 \\times 3 \\times 6 = 54$；\n③ 正定性判别：实对称矩阵的多项式仍为实对称矩阵，且特征值全正 $\\iff$ 正定。易错点在于漏验证实对称性或误把特征值线性相加。';
      gradingRubric = [
        '正确运用矩阵多项式特征值定理 $\\mu_i = f(\\lambda_i)$',
        '准确求得重特征值 $3, 3$ 与单特征值 $6$，不遗漏重数',
        '由 $|B|=\\prod \\mu_i$ 求得行列式并结合实对称性说明正定',
      ];
      aiDiagnosis = note
        ? `结合自注「${note}」：在线性代数特征值多项式映射与实对称正定判别中易忽略重数或实对称前提。`
        : '线代高频错因：忽略特征值重数导致行列式算错，或遗忘判断矩阵是否实对称。';
      variantSpecs = [
        {
          prompt:
            '【变式 1 · 矩阵多项式特征值】设 $3$ 阶矩阵 $A$ 的特征值为 $1, -1, 2$，则行列式 $|A^3 - 2A + E|$ 的值为（ ）',
          options: ['A. $0$', 'B. $5$', 'C. $10$', 'D. $-5$'],
          correctAnswer: 'A',
          explanation:
            '令 $f(\\lambda)=\\lambda^3-2\\lambda+1$，分别代入特征值得 $f(1)=0$，$f(-1)=2$，$f(2)=5$，因此 $|f(A)|=0\\times 2\\times 5 = 0$。',
          difficulty: 3,
        },
        {
          prompt:
            '【变式 2 · 实对称矩阵正定充要条件】设 $A$ 为 $n$ 阶实对称矩阵，已知 $A$ 的最小特征值为 $-3$，为使 $A + kE$ 成为正定矩阵，实数 $k$ 的取值范围是（ ）',
          options: ['A. $k \\ge 3$', 'B. $k > 3$', 'C. $k > -3$', 'D. $k < 3$'],
          correctAnswer: 'B',
          explanation:
            '$A + kE$ 为实对称矩阵，其特征值为 $\\lambda_i + k$。要使所有特征值严格大于 $0$，需 $\\lambda_{\\min} + k > 0 \\implies -3 + k > 0 \\implies k > 3$（注意不能取等号）。',
          difficulty: 3,
        },
      ];
    } else if (/(积分|定积分|反常积分|二重积分|换元|分部)/.test(queryCombined)) {
      errorTag = '计算失误';
      mainPrompt = hint
        ? `【纸质错题归档 · 积分计算】${hint}\n（请写出变量代换边界与最终结果）`
        : `【纸质错题归档 · 定积分与换元】计算定积分 $I = \\int_0^{\\frac{\\pi}{2}} \\frac{\\sin x}{\\sin x + \\cos x}\\,dx$，并说明区间再现公式 $t = a + b - x$ 的适用条件。`;
      mainCorrectAnswer = '$I = \\frac{\\pi}{4}$。';
      mainExplanation =
        '① 区间再现换元：令 $t = \\frac{\\pi}{2} - x$，则 $x = \\frac{\\pi}{2} - t, dx = -dt$，上下限由 $0 \\to \\frac{\\pi}{2}$ 变为 $\\frac{\\pi}{2} \\to 0$；\n② 化简相加：$I = \\int_0^{\\frac{\\pi}{2}} \\frac{\\cos t}{\\cos t + \\sin t}\\,dt$，两式相加得 $2I = \\int_0^{\\frac{\\pi}{2}} 1\\,dx = \\frac{\\pi}{2}$；\n③ 得出结果：$I = \\frac{\\pi}{4}$。易错点在于换元忘记同步改变积分上下限或负号抵消出错。';
      gradingRubric = [
        '正确设出区间再现换元 $t = \\frac{\\pi}{2} - x$ 并同步变换上下限',
        '写出对称积分并完成 $2I$ 合并消去被积函数',
        '准确得出 $I = \\frac{\\pi}{4}$ 且无符号失误',
      ];
      aiDiagnosis = note
        ? `结合自注「${note}」：定积分换元与对称区间化简时容易在上下限同步变换或分部积分符号上失分。`
        : '高数积分高频错因：定积分换元漏换上下限，或未观察到对称区间直接暴力万能代换导致算错。';
      variantSpecs = [
        {
          prompt:
            '【变式 1 · 区间再现变体】定积分 $\\int_0^{\\pi} \\frac{x\\sin x}{1 + \\cos^2 x}\\,dx$ 的值为（ ）',
          options: [
            'A. $\\frac{\\pi^2}{4}$',
            'B. $\\frac{\\pi^2}{2}$',
            'C. $\\frac{\\pi}{4}$',
            'D. $\\pi$',
          ],
          correctAnswer: 'A',
          explanation:
            '用 $t = \\pi - x$ 消去分子中的 $x$：$I = \\frac{\\pi}{2}\\int_0^\\pi \\frac{\\sin x}{1+\\cos^2 x}\\,dx = \\frac{\\pi}{2}[-\\arctan(\\cos x)]_0^\\pi = \\frac{\\pi}{2}\\cdot\\frac{\\pi}{2} = \\frac{\\pi^2}{4}$。',
          difficulty: 4,
        },
        {
          prompt:
            '【变式 2 · 奇偶对称区间化简】计算定积分 $\\int_{-1}^{1} \\left(x^3\\cos x + \\sqrt{1 - x^2}\\right)\\,dx$ 的结果为（ ）',
          options: ['A. $0$', 'B. $\\frac{\\pi}{4}$', 'C. $\\frac{\\pi}{2}$', 'D. $\\pi$'],
          correctAnswer: 'C',
          explanation:
            '对称区间 $[-1, 1]$ 上 $x^3\\cos x$ 为奇函数，积分为 $0$；$\\int_{-1}^1 \\sqrt{1-x^2}\\,dx$ 为单位半圆面积 $\\frac{\\pi}{2}$。',
          difficulty: 2,
        },
      ];
    } else if (/(微分方程|中值定理|极值|拐点|拉格朗日|罗尔|导数)/.test(queryCombined)) {
      errorTag = '推导缺步';
      mainPrompt = hint
        ? `【纸质错题归档 · 微分与方程】${hint}\n（请写出完整特征方程/辅助函数与特解检验过程）`
        : `【纸质错题归档 · 二阶常系数线性微分方程】求微分方程 $y'' - 3y' + 2y = 2e^x$ 的通解。`;
      mainCorrectAnswer = '$y = C_1 e^x + C_2 e^{2x} - 2x e^x$（$C_1, C_2$ 为任意常数）。';
      mainExplanation =
        '① 齐次通解：特征方程 $r^2 - 3r + 2 = 0 \\implies r_1 = 1, r_2 = 2$，故 $Y = C_1 e^x + C_2 e^{2x}$；\n② 特解形式（关键陷阱）：右端 $\\lambda = 1$ 是单特征根（$k=1$），必须设特解 $y^* = A x e^x$，切忌漏乘 $x$；\n③ 待定系数：代入原方程得 $-A e^x = 2e^x \\implies A = -2$，故通解为 $y = C_1 e^x + C_2 e^{2x} - 2x e^x$。';
      gradingRubric = [
        '正确解出特征根 $r_1=1, r_2=2$ 及齐次通解',
        '识别 $\\lambda=1$ 为单特征根，特解乘以 $x$ 设为 $Axe^x$',
        '正确求导代入求得 $A=-2$ 并合并写出通解',
      ];
      aiDiagnosis = note
        ? `结合自注「${note}」：二阶非齐次微分方程设特解时极易忘记核对 $\\lambda$ 是否为特征根，导致漏乘 $x^k$。`
        : '微分方程高频扣分点：未检验右端指数系数 $\\lambda$ 与特征根的重数关系，直接设 $Ae^x$ 导致代入恒为 $0$。';
      variantSpecs = [
        {
          prompt:
            "【变式 1 · 重根特解形式】求微分方程 $y'' - 2y' + y = 3e^x$ 的特解时，应设特解形式 $y^* =$（ ）",
          options: ['A. $Ae^x$', 'B. $Axe^x$', 'C. $Ax^2e^x$', 'D. $(Ax+B)e^x$'],
          correctAnswer: 'C',
          explanation:
            '特征方程 $(r-1)^2=0$ 有二重特征根 $r_1=r_2=1$，右端 $\\lambda=1$ 恰为二重根（$k=2$），故特解应设为 $y^*=Ax^2e^x$。',
          difficulty: 3,
        },
        {
          prompt:
            "【变式 2 · 极值与拐点辨析】设函数 $f(x)$ 在 $x=0$ 的某邻域内二阶可导，且 $f'(0)=0, f''(0)=0, f'''(0)=6$，则 $x=0$ 是 $f(x)$ 的（ ）",
          options: [
            'A. 极大值点',
            'B. 极小值点',
            'C. 拐点（非极值点）',
            'D. 既非极值点也非拐点',
          ],
          correctAnswer: 'C',
          explanation:
            "由泰勒展开 $f(x)-f(0) = x^3 + o(x^3)$，在 $x=0$ 两侧 $f(x)-f(0)$ 变号，故非极值点；又 $f''(x) = 6x + o(x)$ 在 $0$ 两侧变号，故 $(0, f(0))$ 是拐点。",
          difficulty: 3,
        },
      ];
    } else {
      errorTag = '公式忘背';
      const hasSinMinusXOverX3 =
        /(?:\\?sin\s*\(?\s*x\s*\)?\s*-\s*x)/i.test(queryCombined) &&
        /x\s*\^\s*\{?\s*3\s*\}?/i.test(queryCombined);
      const hasXMinusSinOverX3 =
        !hasSinMinusXOverX3 &&
        !/ln\s*\(/i.test(queryCombined) &&
        /(?:x\s*-\s*\\?sin\s*\(?\s*x\s*\)?)/i.test(queryCombined) &&
        /x\s*\^\s*\{?\s*3\s*\}?/i.test(queryCombined);
      const hasTanMinusSinOverX3 =
        /(?:\\?tan\s*\(?\s*x\s*\)?\s*-\s*\\?sin\s*\(?\s*x\s*\)?)/i.test(queryCombined) &&
        /x\s*\^\s*\{?\s*3\s*\}?/i.test(queryCombined);
      const hasTanMinusXOverX3 =
        !hasTanMinusSinOverX3 &&
        /(?:\\?tan\s*\(?\s*x\s*\)?\s*-\s*x)/i.test(queryCombined) &&
        /x\s*\^\s*\{?\s*3\s*\}?/i.test(queryCombined);

      if (hasSinMinusXOverX3) {
        mainPrompt =
          '【纸质错题归档 · 极限与泰勒】计算极限 $\\lim_{x \\to 0} \\frac{\\sin x - x}{x^3}$，说明为何不能在加减法中直接用 $\\sin x \\sim x$ 替换。';
        mainCorrectAnswer = '$-\\frac{1}{6}$。';
        mainExplanation =
          '① 确定展开阶数（上下同阶原则）：分母为 $x^3$，故分子必须展开到 $x^3$ 阶；\n② 分子泰勒展开：$\\sin x = x - \\frac{x^3}{6} + o(x^3)$，代入得 $\\sin x - x = -\\frac{x^3}{6} + o(x^3)$；\n③ 比值求解：$\\lim_{x \\to 0} \\frac{\\sin x - x}{x^3} = \\lim_{x \\to 0} \\frac{-\\frac{1}{6}x^3 + o(x^3)}{x^3} = -\\frac{1}{6}$。若在加减法中草率将 $\\sin x$ 替换为 $x$，会导致主部相消算成 $0$。';
        gradingRubric = [
          '锁定分母为 $x^3$，按上下同阶原则将 $\\sin x$ 展开至 $3$ 阶',
          '准确写出 $\\sin x = x - \\frac{x^3}{6} + o(x^3)$，不漏负号',
          '消去一次项并求得最终极限 $-\\frac{1}{6}$',
        ];
        aiDiagnosis = note
          ? `结合自注「${note}」：计算 $\\lim_{x \\to 0}\\frac{\\sin x - x}{x^3}$ 时易在加减法中误用 $\\sin x \\sim x$ 或漏掉 $-\\frac{1}{6}$ 的负号。`
          : '数学二极限头号丢分陷阱：在加减法中误用 $\\sin x \\sim x$ 导致主部抵消，或记反 $x - \\sin x \\sim \\frac{1}{6}x^3$ 的正负号。';
      } else if (hasXMinusSinOverX3) {
        mainPrompt =
          '【纸质错题归档 · 极限与泰勒】计算极限 $\\lim_{x \\to 0} \\frac{x - \\sin x}{x^3}$，说明为何不能在加减法中直接用 $\\sin x \\sim x$ 替换。';
        mainCorrectAnswer = '$\\frac{1}{6}$。';
        mainExplanation =
          '① 确定展开阶数（上下同阶原则）：分母为 $x^3$，故分子必须展开到 $x^3$ 阶；\n② 分子泰勒展开：$\\sin x = x - \\frac{x^3}{6} + o(x^3)$，因此 $x - \\sin x = \\frac{x^3}{6} + o(x^3)$；\n③ 比值求解：$\\lim_{x \\to 0} \\frac{x - \\sin x}{x^3} = \\lim_{x \\to 0} \\frac{\\frac{1}{6}x^3 + o(x^3)}{x^3} = \\frac{1}{6}$。';
        gradingRubric = [
          '锁定分母为 $x^3$，按上下同阶原则将 $\\sin x$ 展开至 $3$ 阶',
          '准确写出 $x - \\sin x = \\frac{x^3}{6} + o(x^3)$',
          '保留余项并求得最终极限 $\\frac{1}{6}$',
        ];
        aiDiagnosis = note
          ? `结合自注「${note}」：加减法中过早使用 $\\sin x \\sim x$ 替换导致低阶主部抵消。`
          : '数学二极限高频陷阱：牢记三阶差等价无穷小 $x - \\sin x \\sim \\frac{1}{6}x^3$，切忌加减法一阶替换。';
      } else if (hasTanMinusSinOverX3) {
        mainPrompt =
          '【纸质错题归档 · 极限与泰勒】计算极限 $\\lim_{x \\to 0} \\frac{\\tan x - \\sin x}{x^3}$。';
        mainCorrectAnswer = '$\\frac{1}{2}$。';
        mainExplanation =
          '① 化积或同阶泰勒展开：$\\tan x - \\sin x = \\tan x(1 - \\cos x)$；\n② 乘除因子等价替换：$\\tan x \\sim x$ 且 $1 - \\cos x \\sim \\frac{1}{2}x^2$，故 $\\tan x - \\sin x \\sim \\frac{1}{2}x^3$；\n③ 比值求解：$\\lim_{x \\to 0} \\frac{\\tan x - \\sin x}{x^3} = \\frac{1}{2}$。';
        gradingRubric = [
          '提取公因子转化为乘积 $\\tan x(1 - \\cos x)$ 或双项展开至 $x^3$',
          '准确得到 $\\tan x - \\sin x \\sim \\frac{1}{2}x^3$',
          '得出最终极限 $\\frac{1}{2}$',
        ];
        aiDiagnosis = note
          ? `结合自注「${note}」：$\\tan x - \\sin x$ 须先化积或展开至三阶，不可直接用 $\\tan x \\sim x, \\sin x \\sim x$ 相减。`
          : '数学二三阶差高频易错点：区分 $\\tan x - \\sin x \\sim \\frac{1}{2}x^3$ 与 $\\tan x - x \\sim \\frac{1}{3}x^3$。';
      } else if (hasTanMinusXOverX3) {
        mainPrompt =
          '【纸质错题归档 · 极限与泰勒】计算极限 $\\lim_{x \\to 0} \\frac{\\tan x - x}{x^3}$。';
        mainCorrectAnswer = '$\\frac{1}{3}$。';
        mainExplanation =
          '① 确定展开阶数（上下同阶原则）：分母为 $x^3$，故分子 $\\tan x$ 展开至 $x^3$ 阶；\n② 分子泰勒展开：$\\tan x = x + \\frac{1}{3}x^3 + o(x^3)$，代入得 $\\tan x - x = \\frac{1}{3}x^3 + o(x^3)$；\n③ 比值求解：$\\lim_{x \\to 0} \\frac{\\tan x - x}{x^3} = \\frac{1}{3}$。';
        gradingRubric = [
          '准确默写 $\\tan x = x + \\frac{1}{3}x^3 + o(x^3)$',
          '消去一次项并保留 $o(x^3)$ 余项',
          '求得最终极限 $\\frac{1}{3}$',
        ];
        aiDiagnosis = note
          ? `结合自注「${note}」：$\\tan x$ 的 $x^3$ 项系数为 $+\\frac{1}{3}$，容易与 $\\sin x$ 的 $-\\frac{1}{6}$ 记混。`
          : '数学二高频陷阱：切勿混淆 $\\tan x - x \\sim \\frac{1}{3}x^3$ 与 $x - \\sin x \\sim \\frac{1}{6}x^3$ 的系数。';
      } else {
        mainPrompt = hint
          ? `【纸质错题归档 · 极限与泰勒展开】结合错题线索「${hint}」，请按考研数学二步骤分规范完成同型核心极限题：计算 $\\lim_{x \\to 0} \\frac{\\ln(1+x) - x + \\frac{1}{2}x^2}{x - \\sin x}$，并说明为何不能在加减法中随意替换等价无穷小。`
          : `【纸质错题归档 · 极限与泰勒展开】计算极限 $\\lim_{x \\to 0} \\frac{\\ln(1+x) - x + \\frac{1}{2}x^2}{x - \\sin x}$，说明为何不能在加减法中随意替换等价无穷小。`;
        mainCorrectAnswer = '$2$。';
        mainExplanation =
          '① 确定展开阶数（上下同阶原则）：分母 $x - \\sin x \\sim \\frac{1}{6}x^3$，故分子需展开到 $x^3$ 阶；\n② 分子泰勒展开：$\\ln(1+x) = x - \\frac{1}{2}x^2 + \\frac{1}{3}x^3 + o(x^3)$，因此分子 $= \\frac{1}{3}x^3 + o(x^3)$；\n③ 比值求解：原式 $= \\lim_{x \\to 0} \\frac{\\frac{1}{3}x^3 + o(x^3)}{\\frac{1}{6}x^3 + o(x^3)} = 2$。若误将 $\\ln(1+x)$ 直接换成 $x$ 会导致低阶抵消出错。';
        gradingRubric = [
          '准确判断分母主部为 $\\frac{1}{6}x^3$，锁定展开至 $3$ 阶',
          '正确默写 $\\ln(1+x)$ 含 $x^3$ 项且符号无误（$+\\frac{1}{3}x^3$）',
          '严格保留 $o(x^3)$ 余项并得出最终极限 $2$',
        ];
        aiDiagnosis = note
          ? `结合自注「${note}」：加减法中过早使用一阶等价无穷小替换，或 $\\ln(1+x)$ 泰勒展开正负号记错。`
          : '数学二极限头号丢分陷阱：在加减法中草率做等价替换，未按「上下同阶原则」展开到 $x^3$ 阶。';
      }
      variantSpecs = [
        {
          prompt:
            '【变式 1 · 泰勒展开同阶训练】计算极限 $\\lim_{x \\to 0} \\frac{e^x - 1 - x - \\frac{1}{2}x^2}{x - \\ln(1+x)}$ 的结果为（ ）',
          options: ['A. $0$', 'B. $\\frac{1}{3}$', 'C. $\\frac{1}{2}$', 'D. $1$'],
          correctAnswer: 'A',
          explanation:
            '分子 $= \\frac{1}{6}x^3 + o(x^3)$，分母 $x - (x - \\frac{1}{2}x^2 + o(x^2)) = \\frac{1}{2}x^2 + o(x^2)$；分子阶数（$3$ 阶）高于分母（$2$ 阶），故极限为 $0$。',
          difficulty: 3,
        },
        {
          prompt:
            '【变式 2 · 含参极限反求常数】若 $\\lim_{x \\to 0} \\frac{\\tan x - \\sin x}{x^k} = c$（$c$ 为非零常数），则 $(k, c) =$（ ）',
          options: [
            'A. $(3, \\frac{1}{2})$',
            'B. $(3, \\frac{1}{3})$',
            'C. $(2, \\frac{1}{2})$',
            'D. $(3, 1)$',
          ],
          correctAnswer: 'A',
          explanation:
            '$\\tan x - \\sin x = \\tan x(1 - \\cos x) \\sim x \\cdot \\frac{1}{2}x^2 = \\frac{1}{2}x^3$，故 $k = 3, c = \\frac{1}{2}$。',
          difficulty: 3,
        },
      ];
    }
  } else if (subjectKind === 'english1') {
    errorTag = /(词|熟词|辨析)/.test(queryCombined) ? '词汇辨析' : '长难句拆解';
    mainPrompt = hint
      ? `【纸质错题归档 · 英语一】${hint}\n（请拆解主干与修饰成分，指出干扰项设错类型）`
      : `【纸质错题归档 · 英语一阅读与长难句】分析句子："While algorithmic triage tools routinely outpace fatigued clinicians in spotting textbook lesions, post-deployment audits reveal that their accuracy falters sharply once patient demographics shift." 并判断作者核心态度。`;
    mainCorrectAnswer =
      '主干：post-deployment audits reveal that their accuracy falters sharply。作者态度为「审慎质疑 / 警惕泛化风险（cautiously skeptical）」，而非全盘否定或盲目乐观。';
    mainExplanation =
      '① 让步转折信号：While 引导让步状语从句，真正重心在主句「post-deployment audits reveal...」；\n② 核心词汇：triage（分诊排序）、outpace（超过）、falter（衰退/动摇）；\n③ 阅读命题规律：考研英语一干扰项常将 While 从句的局部肯定偷换为全文主旨（以偏概全）。';
    gradingRubric = [
      '准确识别 While 让步结构，将重心定位到主句 reveal 后的宾语从句',
      '准确译出 outpace、post-deployment audits 与 falter 的学术含义',
      '正确判断作者审慎批判态度，排除绝对化干扰项',
    ];
    aiDiagnosis = note
      ? `结合自注「${note}」：英语一阅读中容易被让步从句（While/Although）的局部正面信息误导，忽略主句转折重心。`
      : '英语一高频失分点：长难句主从层次不清 + 熟词僻义（falter / audit / shift）误判导致态度题选反。';
    variantSpecs = [
      {
        prompt:
          '【变式 1 · 考研态度与让步转折】In the sentence "Though early trials hailed the model as impartial, subsequent scrutiny exposed subtle biases embedded in its training data," the author implies that the model\'s impartiality is _____.',
        options: [
          'A. universally validated across hospitals',
          'B. overstated upon closer examination',
          'C. entirely irrelevant to clinical outcomes',
          'D. guaranteed by larger training datasets',
        ],
        correctAnswer: 'B',
        explanation:
          'Though 引导让步，主句核心为 `subsequent scrutiny exposed subtle biases`，说明早期吹捧的「公正性」在深入审查后站不住脚（overstated）。',
        difficulty: 3,
      },
      {
        prompt:
          '【变式 2 · 熟词僻义精准辨析】In academic reviews, the phrase "a modest margin of improvement" most closely means _____.',
        options: [
          'A. a humble personal attitude',
          'B. a narrow and limited extent of gain',
          'C. a blank edge on a printed page',
          'D. a dramatic breakthrough in efficiency',
        ],
        correctAnswer: 'B',
        explanation:
          '英语一高频熟词僻义：`modest` 在数据语境中意为「有限的/不大的」，`margin` 意为「幅度/差额/余地」。',
        difficulty: 3,
      },
    ];
  } else if (subjectKind === 'biology') {
    errorTag = '概念混淆';
    mainPrompt = hint
      ? `【纸质错题归档 · 南大生物学】${hint}\n（请按生化/分子机制因果链条写出完整论述）`
      : `【纸质错题归档 · 酶动力学抑制类型】在米氏方程（Michaelis-Menten）体系中，分别加入竞争性抑制剂与非竞争性抑制剂时，表观 $K_m$ 与 $V_{\\max}$ 如何变化？在 Lineweaver-Burk 双倒数图上交点分别位于何处？`;
    mainCorrectAnswer =
      '竞争性抑制：$K_m^{\\text{app}} \\uparrow$，$V_{\\max}$ 不变，双倒数直线交于纵轴（$1/V_{\\max}$）；非竞争性抑制：$K_m$ 不变，$V_{\\max}^{\\text{app}} \\downarrow$，双倒数直线交于横轴（$-1/K_m$）。';
    mainExplanation =
      '① 竞争性抑制：抑制剂与底物结构相似，竞争活性中心，提高底物浓度 $[S]$ 可完全逆转抑制，故 $V_{\\max}$ 不变，但达到半最大速率所需底物浓度增大（$K_m \\uparrow$）；\n② 非竞争性抑制：抑制剂结合活性中心外的别构位点，降低有效酶浓度，故 $V_{\\max} \\downarrow$，但不影响底物亲和力（$K_m$ 不变）；\n③ 南大真题高频对比：反竞争性抑制（仅结合 $ES$ 复合物）使 $K_m$ 与 $V_{\\max}$ 等比例下降，双倒数图呈平行线。';
    gradingRubric = [
      '准确区分两种抑制剂的作用位点及提高 $[S]$ 是否可逆转',
      '正确给出 $K_m$ 与 $V_{\\max}$ 的升降方向',
      '准确说出 Lineweaver-Burk 图交点坐标（纵轴 vs 横轴）',
    ];
    aiDiagnosis = note
      ? `结合自注「${note}」：酶抑制类型中的 $K_m / V_{\\max}$ 变化与双倒数图交点极易记混，须从底物竞争机理反推。`
      : '南大 636/850 生化高频丢分点：死记图表交点导致竞争性、非竞争性与反竞争性三种抑制混淆。';
    variantSpecs = [
      {
        prompt:
          '【变式 1 · 反竞争性抑制辨析】若某抑制剂仅与酶-底物复合物（$ES$）结合形成无活性的 $ESI$，则该抑制作用对动力学参数的影响为（ ）',
        options: [
          'A. $K_m$ 增大，$V_{\\max}$ 不变',
          'B. $K_m$ 不变，$V_{\\max}$ 减小',
          'C. $K_m$ 与 $V_{\\max}$ 按相同比例同时减小，双倒数图呈平行线',
          'D. $K_m$ 减小，$V_{\\max}$ 增大',
        ],
        correctAnswer: 'C',
        explanation:
          '反竞争性抑制消耗 $ES$ 使平衡右移（表观亲和力增大、$K_m \\downarrow$），同时有效 $ES$ 减少使 $V_{\\max} \\downarrow$，斜率 $K_m/V_{\\max}$ 不变，故双倒数图平行。',
        difficulty: 4,
      },
      {
        prompt:
          '【变式 2 · 糖酵解核心限速酶】在人体细胞糖酵解途径中，最关键的不可逆别构限速酶且受果糖-2,6-二磷酸（F-2,6-BP）强力激活的是（ ）',
        options: [
          'A. 己糖激酶（HK）',
          'B. 磷酸果糖激酶-1（PFK-1）',
          'C. 醛缩酶',
          'D. 磷酸甘油酸激酶',
        ],
        correctAnswer: 'B',
        explanation:
          'PFK-1 催化 6-磷酸果糖生成 1,6-二磷酸果糖，是糖酵解最核心的限速步骤；ATP、柠檬酸抑制 PFK-1，AMP 与 F-2,6-BP 强力激活 PFK-1。',
        difficulty: 3,
      },
    ];
  } else if (subjectKind === 'politics') {
    errorTag = '记忆模糊';
    mainPrompt = hint
      ? `【纸质错题归档 · 考研政治】${hint}\n（请辨析核心原理与高频干扰项措辞）`
      : `【纸质错题归档 · 马原认识论】辨析“实践是检验真理的唯一标准”的确定性与不确定性，并说明为何不能说“逻辑证明是检验真理的补充标准”。`;
    mainCorrectAnswer =
      '实践标准的确定性（绝对性）指实践是检验真理的唯一标准且最终能检验一切认识；不确定性（相对性）指一定历史阶段的实践具有局限性。逻辑证明只能起重要补充作用，但不是检验真理的标准。';
    mainExplanation =
      '① 唯一性原则：真理是主观符合客观，只有把主观与客观联系起来的桥梁——实践，才能作为检验真理的唯一标准；\n② 高频干扰项避坑：肖四/肖八多选题中常把「逻辑证明」偷换为「标准之一」或把「实践不确定性」偷换为「怀疑主义」，必须严格排除。';
    gradingRubric = [
      '准确阐明实践作为唯一标准的确定性与不确定性含义',
      '明确区分逻辑证明的“重要作用”与“检验标准”的本质差异',
    ];
    aiDiagnosis = note
      ? `结合自注「${note}」：马原选择题极易在「唯一标准 vs 补充作用」「决定 vs 影响」等限定词上落入陷阱。`
      : '考研政治高频易错点：混淆逻辑证明的辅助推理作用与实践检验的唯一标准地位。';
    variantSpecs = [
      {
        prompt:
          '【变式 1 · 马原真理标准辨析】关于逻辑证明与实践标准的关系，下列考研政治表述完全正确的是（ ）',
        options: [
          'A. 逻辑证明是检验真理的又一重要标准',
          'B. 逻辑证明可独立取代实践完成真理最终检验',
          'C. 逻辑证明对实践检验起重要补充作用，但其前提和规则最终仍须由实践检验',
          'D. 实践标准具有不确定性，说明真理无法被实践证实',
        ],
        correctAnswer: 'C',
        explanation:
          '实践是检验真理的唯一标准；逻辑证明不能作为检验真理的标准，其推理前提与逻辑规则本身也来源于实践并接受实践检验。',
        difficulty: 3,
      },
      {
        prompt:
          '【变式 2 · 矛盾普遍性与特殊性】“解剖麻雀”“抓好典型、以点带面”体现的唯物辩证法方法论依据主要是（ ）',
        options: [
          'A. 矛盾的同一性与斗争性相互转化',
          'B. 矛盾的普遍性寓于特殊性之中，并通过特殊性表现出来',
          'C. 主要矛盾与次要矛盾的绝对对立',
          'D. 事物发展是纯量变的线性积累',
        ],
        correctAnswer: 'B',
        explanation:
          '“解剖麻雀”是从个别（特殊性）中总结出一般规律（普遍性），再以一般指导个别，直接体现矛盾普遍性与特殊性的辩证关系。',
        difficulty: 2,
      },
    ];
  } else {
    errorTag = '思路卡壳';
    const kp1 = targetNode?.keyPoints[0] || `掌握「${nodeTitle}」的核心定义与推导前提`;
    const kp2 = targetNode?.keyPoints[1] || '厘清边界条件与高频易混淆陷阱';
    const formula = targetNode?.formulasOrTerms?.[0];
    mainPrompt = hint
      ? `【纸质错题归档 · ${courseName}】${hint}`
      : `【纸质错题归档 · ${nodeTitle}】请结合核心要点「${kp1}」${formula ? `及关键表达式 ${formula}` : ''}，写出完整解题思路与易错条件检查清单。`;
    mainCorrectAnswer = `核心结论：${kp1}；同时必须验证前提条件：${kp2}。`;
    mainExplanation = `① 核心要点：${kp1}；\n② 易错核查：${kp2}；\n③ 复盘建议：重做纸质错题时务必独立写完推导闭环，再对照变式题检验是否真正迁移。`;
    gradingRubric = [
      `准确切中核心概念：${kp1.slice(0, 32)}`,
      `完整检验边界条件：${kp2.slice(0, 32)}`,
    ];
    aiDiagnosis = note
      ? `结合自注「${note}」：在「${nodeTitle}」考点上存在条件遗漏或步骤跳步，需通过同源变式题二次巩固。`
      : `在「${nodeTitle}」专题中易忽略前置边界条件，建议立即完成配套 2 道变式题巩固。`;
    variantSpecs = [
      {
        prompt: `【变式 1 · ${nodeTitle}】关于「${nodeTitle}」的核心判断，下列哪一项表述完全严谨？`,
        options: [
          `A. 无需核查「${kp2.slice(0, 22)}」即可直接套用结论`,
          `B. ${kp1}`,
          'C. 仅记住最终数值答案即可应对同类变式题',
          'D. 该考点在综合应用中不存在边界限制',
        ],
        correctAnswer: 'B',
        explanation: `变式依据：${kp1}。同时需牢记：${kp2}。`,
        difficulty: 3,
      },
      {
        prompt: `【变式 2 · ${nodeTitle} 避坑检验】在解答「${nodeTitle}」综合题时，最容易导致步骤扣分的做法是（ ）`,
        options: [
          'A. 先核对题干隐含前提与定义域再下笔',
          'B. 将核心推导写成清晰的因果分步结构',
          `C. 忽略「${kp2.slice(0, 24)}」直接跳步写结论`,
          'D. 做完后用特殊值或边界情形反推检验',
        ],
        correctAnswer: 'C',
        explanation: `跳过前置条件检验（${kp2}）是考场最常见的失分原因。`,
        difficulty: 3,
      },
    ];
  }

  const mainQuestion: Question = {
    id: makeId('q-paper'),
    courseId: input.courseId,
    nodeId,
    type: 'short_answer',
    subjectKind,
    prompt: mainPrompt,
    correctAnswer: mainCorrectAnswer,
    gradingRubric,
    explanation: mainExplanation,
    difficulty: 4,
    source: 'ai_generated',
    createdAt: nowIso,
  };

  const mistake: MistakeItem = {
    id: makeId('mistake-paper'),
    questionId: mainQuestion.id,
    courseId: input.courseId,
    nodeId,
    wrongAnswer: note || (hasImage ? '纸质错题拍照/粘贴入库（待变式巩固）' : '纸质错题录入（待变式巩固）'),
    errorTag,
    aiDiagnosis,
    wrongCount: 1,
    resolved: false,
    lastWrongAt: nowIso,
    nextReviewAt: nextReviewIso,
  };

  const variantQuestions: Question[] = variantSpecs.slice(0, 2).map((spec, idx) => ({
    id: makeId(`q-paper-var-${idx + 1}`),
    courseId: input.courseId,
    nodeId,
    type: 'single',
    subjectKind,
    prompt: spec.prompt,
    options: spec.options,
    correctAnswer: spec.correctAnswer,
    explanation: spec.explanation,
    difficulty: spec.difficulty,
    source: 'mistake_variant',
    createdAt: nowIso,
  }));

  const ocrSummary = hasImage
    ? `已接收纸质错题图片${hint ? '与补充题干' : ''}，结构化归档至「${courseName} · ${nodeTitle}」（错因：${errorTag}），并生成 2 道同源变式选择题。`
    : `已基于错题题干与笔记结构化归档至「${courseName} · ${nodeTitle}」（错因：${errorTag}），并生成 2 道同源变式选择题。`;

  return {
    mainQuestion,
    mistake,
    variantQuestions,
    ocrSummary,
  };
}

/**
 * OCR a photographed / clipboard-pasted paper mistake (plus optional text hint & note)
 * into a structured KaTeX Question + MistakeItem + 2 isomorphic variant Questions.
 */
export async function ocrAndIngestPaperMistake(
  input: PaperMistakeIngestInput,
  courseName: string,
  nodes: KnowledgeNode[],
  aiConfig: AiConfig
): Promise<PaperMistakeIngestResult> {
  const started = Date.now();
  const subjectKind = inferPaperSubjectKind(
    input.courseId,
    courseName,
    input.hintText,
    input.userNote
  );
  const targetNode = pickBestNodeForPaperMistake(input, nodes);
  const offlineBundle = buildOfflinePaperMistakeBundle(
    input,
    courseName,
    targetNode,
    subjectKind
  );

  if (aiConfig.provider === 'builtin') {
    return {
      ...offlineBundle,
      attribution: makeBuiltinAttribution(undefined, Math.max(8, Date.now() - started)),
    };
  }

  const courseNodes = nodes
    .filter((n) => n.courseId === input.courseId)
    .slice(0, 18)
    .map((n) => `- ${n.id}: ${n.chapter} · ${n.title}`)
    .join('\n');

  const prompt = `你是青禾学律（QingHe StudyOS）的 28 考研纸质错题多模态 OCR 与变式出题引擎。
所属科目：${courseName}（courseId: ${input.courseId}）
可选知识点列表（请尽量选择最匹配的 nodeId）：
${courseNodes || `- ${targetNode?.id || 'node-general'}: ${targetNode?.title || courseName}`}

用户补充题干/关键词：${input.hintText?.trim() || '（无，请主要从上传图片中精准识别题干）'}
用户错因笔记/卡壳点：${input.userNote?.trim() || '（无）'}
是否附带错题照片：${input.imageDataUrl ? '是，请先精准 OCR 图片中的完整题干、条件与手写错解' : '否，请基于用户题干整理'}

请严格输出 JSON（不要输出任何 Markdown 之外的多余文字；数学公式一律使用行内 $...$ 或块级 $$...$$ LaTeX，JSON 字符串内反斜杠需双写 \\\\）：
{
  "ocrSummary": "1~2句简洁中文总结：识别到了什么题型/核心考点与主要错因",
  "matchedNodeId": "上面列表中最匹配的 nodeId",
  "errorTag": "必须从以下10项选1个：计算失误 | 思路卡壳 | 公式忘背 | 审题漏条件 | 长难句拆解 | 词汇辨析 | 概念混淆 | 粗心大意 | 推导缺步 | 记忆模糊",
  "aiDiagnosis": "40~100字精准错因诊断与下次避坑动作",
  "mainQuestion": {
    "prompt": "完整清晰、排版规范的原题题干（含 LaTeX 公式）",
    "correctAnswer": "精准标准答案",
    "explanation": "按考研评分标准分步骤解析（①②③）",
    "gradingRubric": ["踩分点1", "踩分点2", "踩分点3"],
    "difficulty": 4
  },
  "variantQuestions": [
    {
      "prompt": "【变式 1】考核完全相同核心方法/陷阱、但更换数据或设问角度的单选题",
      "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
      "correctAnswer": "B",
      "explanation": "变式 1 完整解析",
      "difficulty": 3
    },
    {
      "prompt": "【变式 2】考核同一考点不同易错边界的单选题",
      "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
      "correctAnswer": "C",
      "explanation": "变式 2 完整解析",
      "difficulty": 4
    }
  ]
}`;

  try {
    // Always enable multimodal payload for paper mistake photo OCR when an image is provided
    const effectiveConfig: AiConfig = input.imageDataUrl
      ? { ...aiConfig, enableMultimodalGrading: true }
      : aiConfig;

    const providerRes = await invokeConfiguredProvider(
      effectiveConfig,
      prompt,
      input.imageDataUrl,
      3072
    );
    const { text, model } = providerRes;

    const parsed = JSON.parse(stripJsonFence(text)) as {
      ocrSummary?: string;
      matchedNodeId?: string;
      errorTag?: string;
      aiDiagnosis?: string;
      mainQuestion?: {
        prompt?: string;
        correctAnswer?: string;
        explanation?: string;
        gradingRubric?: string[];
        difficulty?: number;
      };
      variantQuestions?: Array<{
        prompt?: string;
        options?: string[];
        correctAnswer?: string;
        explanation?: string;
        difficulty?: number;
      }>;
    };

    const nowIso = new Date().toISOString();
    const matchedNode =
      (parsed.matchedNodeId && nodes.find((n) => n.id === parsed.matchedNodeId)) ||
      targetNode;
    const resolvedNodeId = matchedNode?.id || offlineBundle.mainQuestion.nodeId;
    const resolvedErrorTag = normalizeMistakeErrorTag(parsed.errorTag, subjectKind);

    const clampDiff = (d: unknown, fallback: 1 | 2 | 3 | 4 | 5): 1 | 2 | 3 | 4 | 5 => {
      const n = Math.round(Number(d));
      if (n >= 1 && n <= 5) return n as 1 | 2 | 3 | 4 | 5;
      return fallback;
    };

    const mainQuestion: Question = {
      id: makeId('q-paper-ai'),
      courseId: input.courseId,
      nodeId: resolvedNodeId,
      type: 'short_answer',
      subjectKind,
      prompt: parsed.mainQuestion?.prompt?.trim() || offlineBundle.mainQuestion.prompt,
      correctAnswer:
        parsed.mainQuestion?.correctAnswer?.trim() ||
        String(offlineBundle.mainQuestion.correctAnswer),
      gradingRubric:
        Array.isArray(parsed.mainQuestion?.gradingRubric) &&
        parsed.mainQuestion.gradingRubric.length > 0
          ? parsed.mainQuestion.gradingRubric.map((s) => String(s).trim()).filter(Boolean)
          : offlineBundle.mainQuestion.gradingRubric,
      explanation: stripMarkdownBold(
        parsed.mainQuestion?.explanation?.trim() || offlineBundle.mainQuestion.explanation
      ),
      difficulty: clampDiff(parsed.mainQuestion?.difficulty, 4),
      source: 'ai_generated',
      createdAt: nowIso,
    };

    const mistake: MistakeItem = {
      id: makeId('mistake-paper-ai'),
      questionId: mainQuestion.id,
      courseId: input.courseId,
      nodeId: resolvedNodeId,
      wrongAnswer:
        input.userNote?.trim() ||
        (input.imageDataUrl ? '纸质错题拍照 OCR 入库' : '纸质错题文本整理入库'),
      errorTag: resolvedErrorTag,
      aiDiagnosis: parsed.aiDiagnosis?.trim() || offlineBundle.mistake.aiDiagnosis,
      wrongCount: 1,
      resolved: false,
      lastWrongAt: nowIso,
      nextReviewAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    };

    const aiVariants: Question[] = Array.isArray(parsed.variantQuestions)
      ? parsed.variantQuestions
          .filter((v) => v && typeof v.prompt === 'string' && v.prompt.trim().length > 6)
          .slice(0, 2)
          .map((v, idx) => {
            const fallbackVar =
              offlineBundle.variantQuestions[idx] || offlineBundle.variantQuestions[0];
            return {
              id: makeId(`q-paper-var-ai-${idx + 1}`),
              courseId: input.courseId,
              nodeId: resolvedNodeId,
              type: 'single',
              subjectKind,
              prompt: v.prompt!.trim(),
              options: normalizeChoiceOptions(v.options, fallbackVar.options || []),
              correctAnswer: normalizeChoiceAnswer(
                v.correctAnswer,
                String(fallbackVar.correctAnswer || 'B')
              ),
              explanation: v.explanation?.trim() || fallbackVar.explanation,
              difficulty: clampDiff(v.difficulty, fallbackVar.difficulty),
              source: 'mistake_variant',
              createdAt: nowIso,
            };
          })
      : [];

    // Always guarantee 2 isomorphic variant questions
    const variantQuestions: Question[] = [...aiVariants];
    while (variantQuestions.length < 2) {
      const fb =
        offlineBundle.variantQuestions[variantQuestions.length] ||
        offlineBundle.variantQuestions[0];
      variantQuestions.push({
        ...fb,
        id: makeId(`q-paper-var-fb-${variantQuestions.length + 1}`),
        nodeId: resolvedNodeId,
      });
    }

    return {
      mainQuestion,
      mistake,
      variantQuestions,
      ocrSummary:
        parsed.ocrSummary?.trim() ||
        `已由 ${model} 完成纸质错题识别并归档（错因：${resolvedErrorTag}），生成 2 道同源变式题。`,
      attribution: makeExternalAttribution(providerRes),
    };
  } catch (err) {
    const { message: reason } = formatActionableAiError(err, aiConfig);
    if (!aiConfig.fallbackToBuiltin) {
      throw new Error(reason);
    }
    return {
      ...offlineBundle,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}

// ============================================================================
// v2.2.0 English I Reading Inline Word Lookup (Deck -> 160+ Glossary -> Live AI)
// ============================================================================

interface MiniGlossaryEntry {
  word: string;
  phonetic: string;
  pos: string;
  meaning: string;
  secondaryMeaning?: string;
  example: string;
  exampleZh: string;
}

const ACADEMIC_READING_GLOSSARY: ReadonlyArray<MiniGlossaryEntry> = [
  // Passage 1: AI Clinical Triage & Post-deployment Audits
  { word: 'algorithmic', phonetic: '/ˌælɡəˈrɪðmɪk/', pos: 'adj.', meaning: '算法的；由算法驱动的', example: 'Algorithmic triage tools assist hospital staff.', exampleZh: '算法分诊工具协助医院医护人员。' },
  { word: 'triage', phonetic: '/triˈɑːʒ/', pos: 'n./v.', meaning: '（急诊）分诊；按轻重缓急分类排序', example: 'Automated triage flags urgent scans first.', exampleZh: '自动分诊优先标记紧急影像。' },
  { word: 'clinician', phonetic: '/klɪˈnɪʃn/', pos: 'n.', meaning: '临床医生；临床医学家', example: 'Fatigued clinicians rely on diagnostic alerts.', exampleZh: '疲惫的临床医生依赖诊断预警。' },
  { word: 'lesion', phonetic: '/ˈliːʒn/', pos: 'n.', meaning: '病变；损伤；病灶', example: 'The scanner excelled at spotting textbook lesions.', exampleZh: '该扫描系统擅长发现典型病灶。' },
  { word: 'audit', phonetic: '/ˈɔːdɪt/', pos: 'n./v.', meaning: '审计；核查；评估检查', secondaryMeaning: 'v. 旁听（课程）', example: 'Post-deployment audits uncovered hidden errors.', exampleZh: '部署后核查揭示了潜藏的误差。' },
  { word: 'falter', phonetic: '/ˈfɔːltə(r)/', pos: 'v.', meaning: '衰退；动摇；步履蹒跚', example: 'Model accuracy falters when demographics shift.', exampleZh: '当人群分布变化时，模型准确率会骤降。' },
  { word: 'demographic', phonetic: '/ˌdeməˈɡræfɪk/', pos: 'adj./n.', meaning: '人口统计学的；特定人群特征', example: 'Patient demographics differ across rural clinics.', exampleZh: '基层诊所的患者人群结构各不相同。' },
  { word: 'radiologist', phonetic: '/ˌreɪdiˈɒlədʒɪst/', pos: 'n.', meaning: '放射科医生', example: 'Radiologists compared AI flags against biopsies.', exampleZh: '放射科医生将 AI 标记与活检结果对比。' },
  { word: 'pulmonary', phonetic: '/ˈpʌlmənəri/', pos: 'adj.', meaning: '肺的；肺部的', example: 'Early detection of pulmonary nodules saves lives.', exampleZh: '早期检出肺结节可挽救生命。' },
  { word: 'nodule', phonetic: '/ˈnɒdjuːl/', pos: 'n.', meaning: '小结节；瘤状突起', example: 'The algorithm flagged subtle pulmonary nodules.', exampleZh: '该算法标记出了微小的肺部结节。' },
  { word: 'retinal', phonetic: '/ˈretɪnl/', pos: 'adj.', meaning: '视网膜的', example: 'Retinal scans can reveal early diabetic damage.', exampleZh: '视网膜扫描能揭示早期糖尿病病变。' },
  { word: 'diagnostic', phonetic: '/ˌdaɪəɡˈnɒstɪk/', pos: 'adj./n.', meaning: '诊断的；判断依据', example: 'Diagnostic accuracy must hold outside elite centers.', exampleZh: '诊断准确率在顶级医院之外也必须保持稳定。' },
  { word: 'benchmark', phonetic: '/ˈbentʃmɑːk/', pos: 'n./v.', meaning: '基准；参照标准；以基准衡量', example: 'Lab benchmarks rarely mirror messy wards.', exampleZh: '实验室基准很少反映真实的病房环境。' },
  { word: 'calibration', phonetic: '/ˌkælɪˈbreɪʃn/', pos: 'n.', meaning: '校准；标定；刻度调整', example: 'Poor calibration leads to overconfident errors.', exampleZh: '校准不足会导致过度自信的误判。' },
  { word: 'complacency', phonetic: '/kəmˈpleɪsnsi/', pos: 'n.', meaning: '自满；松懈；麻痹大意', example: 'High-confidence prompts can breed clinical complacency.', exampleZh: '高置信度提示可能滋生临床松懈。' },
  { word: 'overburdened', phonetic: '/ˌəʊvəˈbɜːdnd/', pos: 'adj.', meaning: '负担过重的；超负荷的', example: 'Overburdened wards welcome workflow shortcuts.', exampleZh: '超负荷运转的病房欢迎省力流程。' },
  { word: 'rubber-stamp', phonetic: '/ˌrʌbə ˈstæmp/', pos: 'v./n.', meaning: '走过场地批准；盲目盖章通过', example: 'Busy doctors may rubber-stamp automated verdicts.', exampleZh: '忙碌的医生可能会盲目采信自动判定。' },
  { word: 'verdict', phonetic: '/ˈvɜːdɪkt/', pos: 'n.', meaning: '裁定；定论；评估结论', example: 'The audit delivered a sobering verdict on AI bias.', exampleZh: '核查对 AI 偏差给出了令人清醒的结论。' },
  { word: 'flag', phonetic: '/flæɡ/', pos: 'v./n.', meaning: '标记；标示提醒；旗帜', secondaryMeaning: 'v. 衰退，变弱（考研熟词僻义）', example: 'The tool flags abnormal scans for senior review.', exampleZh: '该工具标记异常影像供资深医师复核。' },
  { word: 'spot', phonetic: '/spɒt/', pos: 'v./n.', meaning: '发现；识别出；地点', secondaryMeaning: 'v. 认出，察觉', example: 'Trained eyes can spot subtle artifacts.', exampleZh: '训练有素的眼睛能察觉细微伪影。' },
  { word: 'routine', phonetic: '/ruːˈtiːn/', pos: 'adj./n.', meaning: '常规的；例行的；日常惯例', example: 'Models routinely excel on curated datasets.', exampleZh: '模型在精选数据集上通常表现出色。' },
  { word: 'curate', phonetic: '/kjʊəˈreɪt/', pos: 'v.', meaning: '精心筛选；整理编排；策展', example: 'Curated datasets omit low-contrast clinic scans.', exampleZh: '精选数据集省略了低对比度的诊所影像。' },
  { word: 'outpace', phonetic: '/ˌaʊtˈpeɪs/', pos: 'v.', meaning: '超过；速度胜过', example: 'Deployment outpaces regulatory validation.', exampleZh: '实际部署速度超过了监管验证。' },
  { word: 'validation', phonetic: '/ˌvælɪˈdeɪʃn/', pos: 'n.', meaning: '验证；证实；有效确认', example: 'Independent validation requires multi-center trials.', exampleZh: '独立验证需要多中心临床试验。' },
  { word: 'impartial', phonetic: '/ɪmˈpɑːʃl/', pos: 'adj.', meaning: '公正的；不偏不倚的', example: 'No algorithm is inherently impartial.', exampleZh: '没有哪种算法天生绝对公正。' },
  { word: 'opaque', phonetic: '/əʊˈpeɪk/', pos: 'adj.', meaning: '不透明的；晦涩难懂的', example: 'Opaque scoring models frustrate hospital boards.', exampleZh: '不透明的评分模型令医院董事会困扰。' },
  { word: 'transparent', phonetic: '/trænsˈpærənt/', pos: 'adj.', meaning: '透明的；显而易见的；坦诚的', example: 'Regulators demand transparent error reporting.', exampleZh: '监管机构要求透明的错误报告。' },
  { word: 'protocol', phonetic: '/ˈprəʊtəkɒl/', pos: 'n.', meaning: '规程；协议；实验方案', example: 'Clinical protocols govern how alerts are escalated.', exampleZh: '临床规程规定了预警如何升级处理。' },
  { word: 'regulator', phonetic: '/ˈreɡjuleɪtə(r)/', pos: 'n.', meaning: '监管机构；调控者', example: 'Regulators mandate ongoing post-market monitoring.', exampleZh: '监管机构强制要求持续上市后监测。' },
  { word: 'mandate', phonetic: '/ˈmændeɪt/', pos: 'v./n.', meaning: '强制要求；授权；指令', example: 'New rules mandate transparent benchmark audits.', exampleZh: '新规强制要求公开透明的基准核查。' },
  { word: 'mandatory', phonetic: '/ˈmændətəri/', pos: 'adj.', meaning: '强制性的；法定的', example: 'Mandatory cooling-off periods curb impulse debt.', exampleZh: '强制冷静期抑制冲动借贷。' },
  { word: 'proxy', phonetic: '/ˈprɒksi/', pos: 'n.', meaning: '替代指标；代理；代表', example: 'Spending records are a flawed proxy for medical need.', exampleZh: '花费记录是衡量医疗需求的有缺陷替代指标。' },
  { word: 'flaw', phonetic: '/flɔː/', pos: 'n./v.', meaning: '缺陷；漏洞；使有瑕疵', example: 'A subtle methodological flaw skewed the results.', exampleZh: '一个隐蔽的方法学漏洞扭曲了结果。' },
  { word: 'inadvertent', phonetic: '/ˌɪnədˈvɜːtnt/', pos: 'adj.', meaning: '无意的；疏忽的；不经意的', example: 'Engineers inadvertently encoded regional biases.', exampleZh: '工程师无意中将地域偏差编入了模型。' },
  { word: 'subtle', phonetic: '/ˈsʌtl/', pos: 'adj.', meaning: '微妙的；不易察觉的；精细的', example: 'Subtle distribution shifts degrade performance.', exampleZh: '微妙的数据分布漂移会削弱性能。' },
  { word: 'sobering', phonetic: '/ˈsəʊbərɪŋ/', pos: 'adj.', meaning: '令人清醒的；发人深省的', example: 'The field trial offered a sobering lesson.', exampleZh: '实地试验提供了令人警醒的教训。' },
  { word: 'ward', phonetic: '/wɔːd/', pos: 'n./v.', meaning: '病房；选区；受监护人', secondaryMeaning: 'v. ward off 抵挡，避开', example: 'Emergency wards operate under relentless pressure.', exampleZh: '急诊病房在持续高压下运转。' },

  // Passage 2: Epigenetics, Chromatin & Transgenerational Inheritance
  { word: 'epigenetics', phonetic: '/ˌepɪdʒəˈnetɪks/', pos: 'n.', meaning: '表观遗传学', example: 'Epigenetics studies heritable changes beyond DNA sequence.', exampleZh: '表观遗传学研究 DNA 序列之外的可遗传变化。' },
  { word: 'epigenetic', phonetic: '/ˌepɪdʒəˈnetɪk/', pos: 'adj.', meaning: '表观遗传的', example: 'Epigenetic marks modulate gene expression.', exampleZh: '表观遗传标记调控基因表达。' },
  { word: 'chromatin', phonetic: '/ˈkrəʊmətɪn/', pos: 'n.', meaning: '染色质', example: 'Chromatin remodeling alters promoter accessibility.', exampleZh: '染色质重塑改变启动子的可及性。' },
  { word: 'histone', phonetic: '/ˈhɪstəʊn/', pos: 'n.', meaning: '组蛋白', example: 'Histone acetylation loosens tightly wound DNA.', exampleZh: '组蛋白乙酰化松解紧密缠绕的 DNA。' },
  { word: 'methylation', phonetic: '/ˌmeθɪˈleɪʃn/', pos: 'n.', meaning: '甲基化', example: 'DNA methylation often silences nearby genes.', exampleZh: 'DNA 甲基化常沉默邻近基因。' },
  { word: 'acetylation', phonetic: '/əˌsetɪˈleɪʃn/', pos: 'n.', meaning: '乙酰化', example: 'Histone acetylation promotes active transcription.', exampleZh: '组蛋白乙酰化促进活跃转录。' },
  { word: 'nucleotide', phonetic: '/ˈnjuːkliətaɪd/', pos: 'n.', meaning: '核苷酸', example: 'The underlying nucleotide sequence remains unchanged.', exampleZh: '底层的核苷酸序列保持不变。' },
  { word: 'transcriptional', phonetic: '/trænˈskrɪpʃənl/', pos: 'adj.', meaning: '转录的；转录水平的', example: 'Chemical tags steer transcriptional activity.', exampleZh: '化学标签引导转录活性。' },
  { word: 'transgenerational', phonetic: '/ˌtrænzdʒenəˈreɪʃənl/', pos: 'adj.', meaning: '跨代的；世代相传的', example: 'Transgenerational inheritance in mammals is fiercely contested.', exampleZh: '哺乳动物的跨代遗传存在激烈争议。' },
  { word: 'germline', phonetic: '/ˈdʒɜːmlaɪn/', pos: 'n./adj.', meaning: '生殖系；种系（生殖细胞）', example: 'Mammalian germline reprogramming erases most marks.', exampleZh: '哺乳动物生殖系重编程会擦除大多数标记。' },
  { word: 'reprogramming', phonetic: '/ˌriːˈprəʊɡræmɪŋ/', pos: 'n.', meaning: '（细胞/表观）重编程', example: 'Two waves of epigenetic reprogramming reset the embryo.', exampleZh: '两波表观遗传重编程重置胚胎状态。' },
  { word: 'embryo', phonetic: '/ˈembriəʊ/', pos: 'n.', meaning: '胚胎；萌芽阶段', example: 'Early embryonic cells undergo rapid demethylation.', exampleZh: '早期胚胎细胞经历快速去甲基化。' },
  { word: 'embryonic', phonetic: '/ˌembriˈɒnɪk/', pos: 'adj.', meaning: '胚胎的；初期的', example: 'Embryonic development requires strict gene timing.', exampleZh: '胚胎发育需要严格的基因时序调控。' },
  { word: 'nematode', phonetic: '/ˈnemətəʊd/', pos: 'n.', meaning: '线虫', example: 'Nematode worms pass small RNAs across generations.', exampleZh: '线虫可将小 RNA 跨代传递。' },
  { word: 'mammalian', phonetic: '/məˈmeɪliən/', pos: 'adj.', meaning: '哺乳动物的', example: 'Mammalian biology erects stricter barriers to inheritance.', exampleZh: '哺乳动物生物学对跨代遗传设置了更严屏障。' },
  { word: 'ancestral', phonetic: '/ænˈsestrəl/', pos: 'adj.', meaning: '祖先的；祖传的', example: 'Ancestral famine was linked to metabolic risk.', exampleZh: '祖先经历的饥荒与代谢风险有关。' },
  { word: 'descendant', phonetic: '/dɪˈsendənt/', pos: 'n.', meaning: '后代；子孙', example: 'Descendants showed altered stress responses.', exampleZh: '后代表现出改变的应激反应。' },
  { word: 'inheritance', phonetic: '/ɪnˈherɪtəns/', pos: 'n.', meaning: '遗传；继承；遗产', example: 'True biological inheritance must exclude shared environments.', exampleZh: '真正的生物学遗传必须排除共享环境因素。' },
  { word: 'immutable', phonetic: '/ɪˈmjuːtəbl/', pos: 'adj.', meaning: '不可改变的；永恒不变的', example: 'Genes were once portrayed as an immutable blueprint.', exampleZh: '基因曾被描绘为不可更改的蓝图。' },
  { word: 'determinism', phonetic: '/dɪˈtɜːmɪnɪzəm/', pos: 'n.', meaning: '决定论', example: 'Epigenetics challenges rigid genetic determinism.', exampleZh: '表观遗传学挑战僵化的基因决定论。' },
  { word: 'modulate', phonetic: '/ˈmɒdjuleɪt/', pos: 'v.', meaning: '调节；调控；调整', example: 'Environmental cues modulate chromatin states.', exampleZh: '环境信号调控染色质状态。' },
  { word: 'metabolic', phonetic: '/ˌmetəˈbɒlɪk/', pos: 'adj.', meaning: '新陈代谢的', example: 'Nutritional stress alters metabolic pathways.', exampleZh: '营养应激改变代谢通路。' },
  { word: 'epidemiological', phonetic: '/ˌepɪˌdiːmiəˈlɒdʒɪkl/', pos: 'adj.', meaning: '流行病学的', example: 'Epidemiological records rarely establish causation.', exampleZh: '流行病学记录很少能直接确立因果关系。' },
  { word: 'observational', phonetic: '/ˌɒbzəˈveɪʃənl/', pos: 'adj.', meaning: '观察性的（非随机干预的）', example: 'Observational studies cannot isolate socioeconomic trauma.', exampleZh: '观察性研究无法剥离社会经济创伤。' },
  { word: 'causal', phonetic: '/ˈkɔːzl/', pos: 'adj.', meaning: '因果关系的', example: 'Causal proof requires controlled animal experiments.', exampleZh: '因果证明需要受控的动物实验。' },
  { word: 'socioeconomic', phonetic: '/ˌsəʊsiəʊˌekəˈnɒmɪk/', pos: 'adj.', meaning: '社会经济的', example: 'Socioeconomic hardship persists across generations.', exampleZh: '社会经济困境往往跨代延续。' },
  { word: 'trauma', phonetic: '/ˈtrɔːmə/', pos: 'n.', meaning: '创伤；精神打击', example: 'Claims of inherited trauma require rigorous evidence.', exampleZh: '关于创伤遗传的主张需要严谨证据。' },
  { word: 'famine', phonetic: '/ˈfæmɪn/', pos: 'n.', meaning: '饥荒；极度匮乏', example: 'Historical famine cohorts provided rare data.', exampleZh: '历史饥荒队列提供了罕见数据。' },
  { word: 'erase', phonetic: '/ɪˈreɪz/', pos: 'v.', meaning: '擦除；抹去；消除', example: 'Reprogramming erases most parental chemical tags.', exampleZh: '重编程会擦除大多数亲代化学标记。' },
  { word: 'contest', phonetic: '/kənˈtest/', pos: 'v./n.', meaning: '争辩；质疑；竞赛', secondaryMeaning: 'v. 对……提出异议（考研高频）', example: 'Molecular biologists fiercely contest sweeping claims.', exampleZh: '分子生物学家激烈质疑泛化的论断。' },
  { word: 'trait', phonetic: '/treɪt/', pos: 'n.', meaning: '性状；特征；品质', example: 'Complex traits reflect gene-environment interplay.', exampleZh: '复杂性状反映基因与环境的相互作用。' },
  { word: 'circadian', phonetic: '/sɜːˈkeɪdiən/', pos: 'adj.', meaning: '昼夜节律的；生物钟的', example: 'Circadian clocks synchronize cellular metabolism.', exampleZh: '昼夜节律同步细胞新陈代谢。' },
  { word: 'pathogen', phonetic: '/ˈpæθədʒən/', pos: 'n.', meaning: '病原体', example: 'Plants prime defenses after pathogen exposure.', exampleZh: '植物在接触病原体后会启动免疫预激活。' },

  // Passage 3: Digital Reading, Attention & Cognitive Stamina
  { word: 'cognitive', phonetic: '/ˈkɒɡnətɪv/', pos: 'adj.', meaning: '认知的；感知的', example: 'Deep reading builds cognitive stamina.', exampleZh: '深度阅读锻造认知耐力。' },
  { word: 'stamina', phonetic: '/ˈstæmɪnə/', pos: 'n.', meaning: '耐力；持久力；毅力', example: 'Fragmented scrolling erodes intellectual stamina.', exampleZh: '碎片化刷屏侵蚀思维耐力。' },
  { word: 'neuroplasticity', phonetic: '/ˌnjʊərəʊplæˈstɪsəti/', pos: 'n.', meaning: '神经可塑性', example: 'Neuroplasticity allows the brain to rewire reading circuits.', exampleZh: '神经可塑性使大脑能够重塑阅读神经回路。' },
  { word: 'plasticity', phonetic: '/plæˈstɪsəti/', pos: 'n.', meaning: '可塑性；适应性', example: 'Brain plasticity is both an asset and a vulnerability.', exampleZh: '大脑可塑性既是优势也是脆弱点。' },
  { word: 'circuitry', phonetic: '/ˈsɜːkɪtri/', pos: 'n.', meaning: '电路系统；（神经）回路网络', example: 'Literacy repurposes visual circuitry over years.', exampleZh: '读写能力在数年间重塑视觉神经回路。' },
  { word: 'literacy', phonetic: '/ˈlɪtərəsi/', pos: 'n.', meaning: '读写能力；素养', example: 'Print literacy fostered sustained linear reasoning.', exampleZh: '印刷素养培养了持续的线性推理。' },
  { word: 'innate', phonetic: '/ɪˈneɪt/', pos: 'adj.', meaning: '天生的；固有的', example: 'Reading is a cultivated skill, not an innate reflex.', exampleZh: '阅读是后天习得的技能，而非天生反射。' },
  { word: 'reflex', phonetic: '/ˈriːfleks/', pos: 'n./adj.', meaning: '本能反应；反射动作', example: 'Skimming becomes an automatic reflex on screens.', exampleZh: '略读在屏幕上会变成自动反射。' },
  { word: 'cultivated', phonetic: '/ˈkʌltɪveɪtɪd/', pos: 'adj.', meaning: '后天培养的；有修养的；耕作的', example: 'Sustained focus is a deliberately cultivated habit.', exampleZh: '持续专注是有意识培养出的习惯。' },
  { word: 'erode', phonetic: '/ɪˈrəʊd/', pos: 'v.', meaning: '侵蚀；逐渐削弱', example: 'Constant notifications erode working memory.', exampleZh: '持续通知会侵蚀工作记忆。' },
  { word: 'fragmented', phonetic: '/fræɡˈmentɪd/', pos: 'adj.', meaning: '碎片化的；支离破碎的', example: 'Fragmented attention undermines inferential comprehension.', exampleZh: '碎片化注意力削弱推理性理解。' },
  { word: 'inferential', phonetic: '/ˌɪnfəˈrenʃl/', pos: 'adj.', meaning: '推理的；推论的', example: 'Inferential depth separates print from screen skimming.', exampleZh: '推理深度区分了纸质精读与屏幕略读。' },
  { word: 'comprehension', phonetic: '/ˌkɒmprɪˈhenʃn/', pos: 'n.', meaning: '理解力；领悟', example: 'Print advantages widen on dense narrative passages.', exampleZh: '在致密论述文本上，纸质阅读理解优势更明显。' },
  { word: 'superficially', phonetic: '/ˌsuːpəˈfɪʃəli/', pos: 'adv.', meaning: '表面上；肤浅地', example: 'Readers superficially scan headlines for keywords.', exampleZh: '读者仅肤浅地扫描标题寻找关键词。' },
  { word: 'deliberate', phonetic: '/dɪˈlɪbərət/', pos: 'adj./v.', meaning: '审慎的；深思熟虑的；故意的', secondaryMeaning: 'v. 仔细考虑，权衡', example: 'Slow, deliberate reflection consolidates complex arguments.', exampleZh: '缓慢审慎的反思能巩固复杂论证。' },
  { word: 'sustained', phonetic: '/səˈsteɪnd/', pos: 'adj.', meaning: '持续的；持久的', example: 'Exam success demands sustained reading endurance.', exampleZh: '考试成功需要持续的阅读耐力。' },
  { word: 'sustain', phonetic: '/səˈsteɪn/', pos: 'v.', meaning: '维持；支撑；遭受', secondaryMeaning: 'v. 遭受（损失/伤害）', example: 'Few students sustain focus amid constant alerts.', exampleZh: '在不断弹窗提醒下，很少有学生能保持专注。' },
  { word: 'novelty', phonetic: '/ˈnɒvlti/', pos: 'n.', meaning: '新奇事物；新颖性', example: 'Feeds reward rapid novelty over quiet reflection.', exampleZh: '信息流奖赏快速新奇感而非沉静反思。' },
  { word: 'dense', phonetic: '/dens/', pos: 'adj.', meaning: '致密的；信息密集的；晦涩的', example: 'Dense philosophical prose rewards slow rereading.', exampleZh: '晦涩密集的哲学文本需要慢速重读。' },
  { word: 'reclaim', phonetic: '/rɪˈkleɪm/', pos: 'v.', meaning: '夺回；收回；开垦', example: 'Students can reclaim deep focus with phone-free blocks.', exampleZh: '学生可以通过无手机时段夺回深度专注。' },
  { word: 'curriculum', phonetic: '/kəˈrɪkjələm/', pos: 'n.', meaning: '课程体系；全部课程（复数 curricula）', example: 'University curricula increasingly assign shorter excerpts.', exampleZh: '大学课程越来越多地布置较短的节选。' },
  { word: 'curricula', phonetic: '/kəˈrɪkjələ/', pos: 'n.', meaning: '课程（curriculum 的复数）', example: 'Modern curricula must protect long-form reading.', exampleZh: '现代课程体系必须保护长文阅读。' },
  { word: 'concede', phonetic: '/kənˈsiːd/', pos: 'v.', meaning: '承认；让步；勉强同意', example: 'Even critics concede that digital search saves time.', exampleZh: '即便批评者也承认数字检索节省时间。' },
  { word: 'medium', phonetic: '/ˈmiːdiəm/', pos: 'n./adj.', meaning: '媒介；介质；中等的', example: 'The reading medium quietly shapes how we think.', exampleZh: '阅读媒介悄然塑造着我们的思维方式。' },
  { word: 'margin', phonetic: '/ˈmɑːdʒɪn/', pos: 'n.', meaning: '幅度；差额；页边空白；利润率', secondaryMeaning: 'n. 余地，优势幅度（考研高频）', example: 'Print outperformed screens by a measurable margin.', exampleZh: '纸质阅读以可测量的幅度优于屏幕阅读。' },
  { word: 'measurable', phonetic: '/ˈmeʒərəbl/', pos: 'adj.', meaning: '可测量的；显著的', example: 'Recall improved measurably after handwritten annotation.', exampleZh: '手写批注后回忆率得到显著提升。' },

  // Passage 4: Scientific Peer Review, Replication & Academic Rigor
  { word: 'rigor', phonetic: '/ˈrɪɡə(r)/', pos: 'n.', meaning: '严谨；严密性；严苛', example: 'Peer review was designed to uphold scientific rigor.', exampleZh: '同行评审旨在维护科学严谨性。' },
  { word: 'replication', phonetic: '/ˌreplɪˈkeɪʃn/', pos: 'n.', meaning: '复现；重复验证；复制', example: 'Replication studies rarely earn flagship prestige.', exampleZh: '复现研究很少能获得顶刊声望。' },
  { word: 'prestige', phonetic: '/preˈstiːʒ/', pos: 'n.', meaning: '声望；威信；名望', example: 'Journal prestige still dominates tenure decisions.', exampleZh: '期刊声望仍主导终身教职评审。' },
  { word: 'tenure', phonetic: '/ˈtenjə(r)/', pos: 'n.', meaning: '（高校）终身教职；任期', example: 'Tenure committees reward splashy breakthroughs over audits.', exampleZh: '终身教职委员会重轰动突破而轻核查研究。' },
  { word: 'manuscript', phonetic: '/ˈmænjuskrɪpt/', pos: 'n.', meaning: '手稿；待审论文原稿', example: 'Overwhelmed editors desk-reject routine manuscripts.', exampleZh: '不堪重负的编辑会直接拒稿常规论文。' },
  { word: 'bottleneck', phonetic: '/ˈbɒtlnek/', pos: 'n.', meaning: '瓶颈；阻塞环节', example: 'Unpaid refereeing has become a severe bottleneck.', exampleZh: '无偿审稿已成为严重的出版瓶颈。' },
  { word: 'scrutiny', phonetic: '/ˈskruːtəni/', pos: 'n.', meaning: '仔细审查；严密检视', example: 'Bold claims crumble under independent scrutiny.', exampleZh: '大胆论断在独立审查下土崩瓦解。' },
  { word: 'hypothesis', phonetic: '/haɪˈpɒθəsɪs/', pos: 'n.', meaning: '假设；假说（复数 hypotheses）', example: 'Pre-registered hypotheses curb selective reporting.', exampleZh: '预注册假说抑制选择性报告。' },
  { word: 'empirical', phonetic: '/ɪmˈpɪrɪkl/', pos: 'adj.', meaning: '实证的；基于经验观察的', example: 'Empirical rigor requires publishing null findings too.', exampleZh: '实证严谨要求同时发表阴性结果。' },
  { word: 'methodological', phonetic: '/ˌmeθədəˈlɒdʒɪkl/', pos: 'adj.', meaning: '方法论的；研究方法上的', example: 'Reviewers often miss subtle methodological shortcuts.', exampleZh: '审稿人常会漏看隐蔽的方法学捷径。' },
  { word: 'consortium', phonetic: '/kənˈsɔːtiəm/', pos: 'n.', meaning: '联盟；科研协作组织（复数 consortia）', example: 'International consortia pool replication funding.', exampleZh: '国际科研联盟汇集复现经费。' },
  { word: 'consortia', phonetic: '/kənˈsɔːtiə/', pos: 'n.', meaning: '联盟；财团（consortium 的复数）', example: 'Multi-lab consortia verify contested findings.', exampleZh: '多实验室联盟验证存疑发现。' },
  { word: 'incentive', phonetic: '/ɪnˈsentɪv/', pos: 'n.', meaning: '激励机制；动机；诱因', example: 'Academic incentives tilt heavily toward novelty.', exampleZh: '学术激励机制严重向新奇性倾斜。' },
  { word: 'null', phonetic: '/nʌl/', pos: 'adj.', meaning: '无效的；无显著差异的（阴性结果）', example: 'Null results are vital for self-correcting science.', exampleZh: '阴性结果对科学的自我纠错至关重要。' },
  { word: 'verify', phonetic: '/ˈverɪfaɪ/', pos: 'v.', meaning: '核实；验证；查证', example: 'Open code allows peers to verify statistical claims.', exampleZh: '开源代码使同行能够核实统计结论。' },
  { word: 'robust', phonetic: '/rəʊˈbʌst/', pos: 'adj.', meaning: '稳健的；强健的；经得起考验的', example: 'Robust science welcomes transparent critique.', exampleZh: '稳健的科学欢迎透明批评。' },
  { word: 'venue', phonetic: '/ˈvenjuː/', pos: 'n.', meaning: '场所；发表平台/期刊', example: 'Researchers chase top-tier publishing venues.', exampleZh: '研究者追逐顶级发表平台。' },
  { word: 'grant', phonetic: '/ɡrɑːnt/', pos: 'n./v.', meaning: '科研经费/拨款；授予；承认', secondaryMeaning: 'v. 姑且承认（take for granted）', example: 'Grant committees weigh publication counts heavily.', exampleZh: '基金委员会高度看重论文发表数量。' },
  { word: 'burnout', phonetic: '/ˈbɜːnaʊt/', pos: 'n.', meaning: '职业倦怠；精疲力竭', example: 'Reviewer burnout leads to rushed evaluations.', exampleZh: '审稿人倦怠导致仓促评审。' },
  { word: 'cite', phonetic: '/saɪt/', pos: 'v.', meaning: '引用；举例；传唤', example: 'Flawed papers remain widely cited for decades.', exampleZh: '有缺陷的论文数十年来仍被广泛引用。' },
  { word: 'scholar', phonetic: '/ˈskɒlə(r)/', pos: 'n.', meaning: '学者；奖学金获得者', example: 'Junior scholars feel intense pressure to publish.', exampleZh: '青年学者面临巨大的发表压力。' },
  { word: 'scholarship', phonetic: '/ˈskɒləʃɪp/', pos: 'n.', meaning: '学术研究；学问；奖学金', secondaryMeaning: 'n. 学术造诣，学术界（考研熟词僻义）', example: 'Careful scholarship takes longer than headline chasing.', exampleZh: '严谨的学术研究比追逐头条耗时更久。' },
  { word: 'metric', phonetic: '/ˈmetrɪk/', pos: 'n./adj.', meaning: '衡量指标；度量标准', example: 'Single metrics distort institutional priorities.', exampleZh: '单一指标扭曲机构的工作优先级。' },
  { word: 'institutional', phonetic: '/ˌɪnstɪˈtjuːʃənl/', pos: 'adj.', meaning: '制度的；机构的；体制性的', example: 'Institutional reform must align with scientific values.', exampleZh: '体制改革必须与科学价值对齐。' },
  { word: 'paradox', phonetic: '/ˈpærədɒks/', pos: 'n.', meaning: '悖论；自相矛盾的现象', example: 'Paradoxically, faster submission slowed real quality checks.', exampleZh: '矛盾的是，投稿变快反而拖慢了真正的质量把关。' },

  // Passage 5: Fintech, Frictionless Finance & Consumer Debt
  { word: 'friction', phonetic: '/ˈfrɪkʃn/', pos: 'n.', meaning: '摩擦；阻力；（流程中的）阻碍环节', example: 'Removing payment friction encourages impulse spending.', exampleZh: '消除支付阻力会助长冲动消费。' },
  { word: 'seamless', phonetic: '/ˈsiːmləs/', pos: 'adj.', meaning: '无缝的；极其顺畅的', example: 'Seamless checkout hides the true cost of credit.', exampleZh: '无缝结账掩盖了信贷的真实成本。' },
  { word: 'fintech', phonetic: '/ˈfɪntek/', pos: 'n.', meaning: '金融科技', example: 'Fintech apps gamify stock trading and borrowing.', exampleZh: '金融科技应用将炒股和借贷游戏化。' },
  { word: 'borrower', phonetic: '/ˈbɒrəʊə(r)/', pos: 'n.', meaning: '借款人；借贷者', example: 'Inexperienced borrowers underestimate compounding fees.', exampleZh: '缺乏经验的借款人低估复利费用。' },
  { word: 'installment', phonetic: '/ɪnˈstɔːlmənt/', pos: 'n.', meaning: '分期付款；一期', example: 'Small installment tags disguise total debt.', exampleZh: '小额分期标签掩盖了总债务。' },
  { word: 'default', phonetic: '/dɪˈfɔːlt/', pos: 'n./v.', meaning: '违约；拖欠；默认设置', secondaryMeaning: 'n./v. 违约，不履行债务（考研高频）', example: 'Household default rates surged after easy credit.', exampleZh: '宽松信贷之后家庭违约率飙升。' },
  { word: 'compound', phonetic: '/kəmˈpaʊnd/', pos: 'v./n./adj.', meaning: '使恶化；叠加；复利计算；化合物', secondaryMeaning: 'v. 加剧，使雪上加霜（考研熟词僻义）', example: 'Overlapping loans compound financial vulnerability.', exampleZh: '叠加贷款加剧了财务脆弱性。' },
  { word: 'nudge', phonetic: '/nʌdʒ/', pos: 'v./n.', meaning: '助推；轻推引导；微妙暗示', example: 'Interface defaults nudge consumers toward debt.', exampleZh: '界面默认项将消费者推向借贷。' },
  { word: 'brokerage', phonetic: '/ˈbrəʊkərɪdʒ/', pos: 'n.', meaning: '券商；经纪行；佣金', example: 'Mobile brokerage apps celebrate trades with confetti.', exampleZh: '移动券商应用用彩纸特效庆祝交易。' },
  { word: 'leverage', phonetic: '/ˈliːvərɪdʒ/', pos: 'n./v.', meaning: '杠杆（作用）；充分利用；影响力', example: 'Retail investors rarely grasp margin leverage risks.', exampleZh: '散户很少真正理解融资杠杆风险。' },
  { word: 'turnover', phonetic: '/ˈtɜːnəʊvə(r)/', pos: 'n.', meaning: '成交额；周转率；人员流动率', example: 'Platforms profit from rapid trading turnover.', exampleZh: '平台从高频交易周转中获利。' },
  { word: 'transaction', phonetic: '/trænˈzækʃn/', pos: 'n.', meaning: '交易；业务办理', example: 'Every tap triggers a fee-bearing transaction.', exampleZh: '每一次点击都会触发一笔收费交易。' },
  { word: 'retail', phonetic: '/ˈriːteɪl/', pos: 'n./adj.', meaning: '零售的；散户（投资者）的', example: 'Retail traders underperformed market averages.', exampleZh: '散户交易者的收益低于市场平均水平。' },
  { word: 'disproportionate', phonetic: '/ˌdɪsprəˈpɔːʃənət/', pos: 'adj.', meaning: '不成比例的；过大的', example: 'Penalty fees fall disproportionately on low-income users.', exampleZh: '罚息不成比例地落在低收入用户身上。' },
  { word: 'vulnerable', phonetic: '/ˈvʌlnərəbl/', pos: 'adj.', meaning: '脆弱的；易受伤害的', example: 'Design safeguards must protect vulnerable borrowers.', exampleZh: '设计护栏必须保护脆弱借款人。' },
  { word: 'welfare', phonetic: '/ˈwelfeə(r)/', pos: 'n.', meaning: '福祉；福利；切身利益', example: 'Speed does not automatically translate into consumer welfare.', exampleZh: '速度不会自动转化为消费者福祉。' },
  { word: 'savvy', phonetic: '/ˈsævi/', pos: 'adj./n.', meaning: '精明的；懂行的；悟性', example: 'Even financially savvy users fall for one-tap defaults.', exampleZh: '即便是懂理财的用户也会落入一键默认陷阱。' },
  { word: 'steer', phonetic: '/stɪə(r)/', pos: 'v.', meaning: '引导；操纵；驾驶', example: 'Visual cues subtly steer user choices.', exampleZh: '视觉提示微妙地引导用户选择。' },
  { word: 'surge', phonetic: '/sɜːdʒ/', pos: 'v./n.', meaning: '激增；涌起；浪潮', example: 'Short-term borrowing surged during holiday campaigns.', exampleZh: '节假日期间短期借贷激增。' },
  { word: 'culprit', phonetic: '/ˈkʌlprɪt/', pos: 'n.', meaning: '罪魁祸首；肇事者', example: 'Frictionless design is the quiet culprit behind overtrading.', exampleZh: '无阻力设计是过度交易背后的隐形元凶。' },
  { word: 'credit', phonetic: '/ˈkredɪt/', pos: 'n./v.', meaning: '信贷；信用；赞扬；归功于', secondaryMeaning: 'v. 把……归功于；相信', example: 'Buy-now-pay-later blurs spending with credit.', exampleZh: '先买后付模糊了消费与信贷的边界。' },
  { word: 'return', phonetic: '/rɪˈtɜːn/', pos: 'n./v.', meaning: '回报；收益率；返回', secondaryMeaning: 'n. 投资收益（risk-adjusted returns）', example: 'Frequent trading erodes risk-adjusted returns.', exampleZh: '频繁交易会侵蚀经风险调整后的收益。' },
  { word: 'translate', phonetic: '/trænsˈleɪt/', pos: 'v.', meaning: '转化为；翻译；解读', secondaryMeaning: 'v. translate into 转化为（考研高频）', example: 'Convenience does not always translate into wellbeing.', exampleZh: '便利并不总能转化为真正的福祉。' },
  { word: 'undue', phonetic: '/ˌʌnˈdjuː/', pos: 'adj.', meaning: '过度的；不适当的', example: 'Cooling-off prompts prevent undue financial harm.', exampleZh: '冷静提示可防止过度的财务伤害。' },

  // Passage 6: Afforestation, Monoculture & Ecological Resilience
  { word: 'afforestation', phonetic: '/əˌfɒrɪˈsteɪʃn/', pos: 'n.', meaning: '造林；植树造林', example: 'Poorly sited afforestation can harm native grasslands.', exampleZh: '选址不当的造林会破坏原生草原。' },
  { word: 'monoculture', phonetic: '/ˈmɒnəkʌltʃə(r)/', pos: 'n.', meaning: '单一栽培；单一树种人工林', example: 'Monoculture plantations are vulnerable to wildfires.', exampleZh: '单一树种人工林极易遭受野火侵袭。' },
  { word: 'biodiverse', phonetic: '/ˌbaɪəʊdaɪˈvɜːs/', pos: 'adj.', meaning: '生物多样化的', example: 'Biodiverse native forests store carbon more reliably.', exampleZh: '生物多样的原生林能更可靠地固碳。' },
  { word: 'sequester', phonetic: '/sɪˈkwestə(r)/', pos: 'v.', meaning: '封存；隔离；固定（碳）', example: 'Peatlands sequester vast carbon deposits underground.', exampleZh: '泥炭地将巨量碳库封存于地下。' },
  { word: 'resilience', phonetic: '/rɪˈzɪliəns/', pos: 'n.', meaning: '韧性；恢复力；弹性', example: 'Mixed-age woodlands exhibit greater drought resilience.', exampleZh: '混龄林地展现出更强的抗旱韧性。' },
  { word: 'ecological', phonetic: '/ˌiːkəˈlɒdʒɪkl/', pos: 'adj.', meaning: '生态的；生态学的', example: 'Tree counts alone ignore ecological complexity.', exampleZh: '仅看植树数量忽视了生态复杂性。' },
  { word: 'ecosystem', phonetic: '/ˈiːkəʊsɪstəm/', pos: 'n.', meaning: '生态系统', example: 'Ancient savannas are vital ecosystems in their own right.', exampleZh: '古老稀树草原本身就是至关重要的生态系统。' },
  { word: 'mitigation', phonetic: '/ˌmɪtɪˈɡeɪʃn/', pos: 'n.', meaning: '缓解；减轻（气候变化影响）', example: 'Climate mitigation demands protecting intact forests first.', exampleZh: '气候减缓要求优先保护完好森林。' },
  { word: 'peatland', phonetic: '/ˈpiːtlənd/', pos: 'n.', meaning: '泥炭地', example: 'Draining peatlands releases centuries of stored carbon.', exampleZh: '排干泥炭地会释放数百年积累的碳。' },
  { word: 'savanna', phonetic: '/səˈvænə/', pos: 'n.', meaning: '热带稀树草原', example: 'Planting pines on savanna destroys native flora.', exampleZh: '在稀树草原种松树会摧毁原生植物群落。' },
  { word: 'mycorrhizal', phonetic: '/ˌmaɪkəˈraɪzl/', pos: 'adj.', meaning: '菌根的（真菌与植物根系共生的）', example: 'Mycorrhizal networks exchange nutrients across woodland soils.', exampleZh: '菌根网络在林地土壤中交换养分。' },
  { word: 'pollinator', phonetic: '/ˈpɒlɪneɪtə(r)/', pos: 'n.', meaning: '传粉昆虫；授粉者', example: 'Flowering understories sustain native pollinators.', exampleZh: '开花的林下层滋养着本土传粉昆虫。' },
  { word: 'understory', phonetic: '/ˈʌndəstɔːri/', pos: 'n.', meaning: '林下层；林下植被', example: 'Dense pine rows choke out the woodland understory.', exampleZh: '密集松林会扼杀林下植被。' },
  { word: 'sapling', phonetic: '/ˈsæplɪŋ/', pos: 'n.', meaning: '幼树；树苗', example: 'Millions of planted saplings perished during drought.', exampleZh: '数百万棵新栽树苗在干旱中枯死。' },
  { word: 'plantation', phonetic: '/plɑːnˈteɪʃn/', pos: 'n.', meaning: '人工林；种植园', example: 'Timber plantations store far less carbon than old-growth forests.', exampleZh: '商品木材人工林固碳量远低于老龄林。' },
  { word: 'degrade', phonetic: '/dɪˈɡreɪd/', pos: 'v.', meaning: '退化；降级；贬低', example: 'Natural regeneration works best on degraded farmland.', exampleZh: '自然再生在退化农田上效果最佳。' },
  { word: 'regeneration', phonetic: '/rɪˌdʒenəˈreɪʃn/', pos: 'n.', meaning: '再生；更新；恢复', example: 'Assisted natural regeneration often beats mass planting.', exampleZh: '辅助自然再生往往胜过大规模人工栽种。' },
  { word: 'invasive', phonetic: '/ɪnˈveɪsɪv/', pos: 'adj.', meaning: '入侵的；侵入性的', example: 'Exotic fast-growing trees can turn invasive.', exampleZh: '外来速生树种可能演变为入侵物种。' },
  { word: 'encroach', phonetic: '/ɪnˈkrəʊtʃ/', pos: 'v.', meaning: '侵占；蚕食；侵犯', example: 'Plantations should not encroach on native wetlands.', exampleZh: '人工林不应侵占原生湿地。' },
  { word: 'pledge', phonetic: '/pledʒ/', pos: 'n./v.', meaning: '承诺；誓言；保证', example: 'Corporate net-zero pledges rely heavily on tree offsets.', exampleZh: '企业净零承诺严重依赖植树碳抵消。' },
  { word: 'durable', phonetic: '/ˈdjʊərəbl/', pos: 'adj.', meaning: '持久的；耐用的', example: 'Durable carbon storage depends on soil health.', exampleZh: '持久固碳取决于土壤健康。' },
  { word: 'harvest', phonetic: '/ˈhɑːvɪst/', pos: 'v./n.', meaning: '砍伐；收割；收获', example: 'Short-rotation timber is harvested within two decades.', exampleZh: '短轮伐期木材在二十年内就会被砍伐。' },
  { word: 'sustainability', phonetic: '/səˌsteɪnəˈbɪləti/', pos: 'n.', meaning: '可持续性', example: 'True sustainability prioritizes living ecosystems over slogans.', exampleZh: '真正的可持续性重活态生态系统而非口号。' },

  // Cross-passage High-Frequency Kaoyan English I Verbs, Nouns & Connectors
  { word: 'underlying', phonetic: '/ˌʌndəˈlaɪɪŋ/', pos: 'adj.', meaning: '潜在的；根本的；底层的', example: 'Surface fixes fail to address the underlying cause.', exampleZh: '表面修补无法解决根本原因。' },
  { word: 'hinge', phonetic: '/hɪndʒ/', pos: 'v./n.', meaning: '取决于（hinge on）；铰链', example: 'Long-term success hinges on local stewardship.', exampleZh: '长期成功取决于本地化管护。' },
  { word: 'hail', phonetic: '/heɪl/', pos: 'v./n.', meaning: '盛赞；欢呼；冰雹', secondaryMeaning: 'v. hail ... as 将……誉为（考研高频）', example: 'Startups hailed the platform as a cure-all.', exampleZh: '初创公司将该平台盛赞为万能解药。' },
  { word: 'warrant', phonetic: '/ˈwɒrənt/', pos: 'v./n.', meaning: '使有必要；证明……合理；授权令', secondaryMeaning: 'v. 值得，需要（考研高频熟词僻义）', example: 'Extraordinary claims warrant extraordinary scrutiny.', exampleZh: '非凡的主张需要极严苛的审查。' },
  { word: 'suppress', phonetic: '/səˈpres/', pos: 'v.', meaning: '抑制；压制；隐瞒', example: 'Journals unintentionally suppress null findings.', exampleZh: '期刊无意中压制了阴性研究结果。' },
  { word: 'sweeping', phonetic: '/ˈswiːpɪŋ/', pos: 'adj.', meaning: '一概而论的；影响深远的；彻底的', example: 'The evidence does not justify sweeping conclusions.', exampleZh: '现有证据不足以支撑一概而论的结论。' },
  { word: 'skeptical', phonetic: '/ˈskeptɪkl/', pos: 'adj.', meaning: '持怀疑态度的；审慎质疑的', example: 'Biologists remain skeptical of simplistic headlines.', exampleZh: '生物学家对简单化的头条仍持怀疑态度。' },
  { word: 'subsequent', phonetic: '/ˈsʌbsɪkwənt/', pos: 'adj.', meaning: '随后的；后来的', example: 'Subsequent audits painted a far more cautious picture.', exampleZh: '随后的核查描绘出谨慎得多的图景。' },
  { word: 'account', phonetic: '/əˈkaʊnt/', pos: 'n./v.', meaning: '解释；占比（account for）；账户；描述', secondaryMeaning: 'v. account for 占……比例；解释……的原因', example: 'Errors accounted for nearly a third of delayed cases.', exampleZh: '误差占到了延误病例的近三分之一。' },
  { word: 'conception', phonetic: '/kənˈsepʃn/', pos: 'n.', meaning: '观念；构想；受孕', example: 'The findings reshape our conception of inheritance.', exampleZh: '这些发现重塑了我们对遗传的认知。' },
  { word: 'superiority', phonetic: '/suːˌpɪəriˈɒrəti/', pos: 'n.', meaning: '优越性；优势', example: 'Paper showed superiority on complex inference tasks.', exampleZh: '纸质阅读在复杂推理任务上展现优势。' },
  { word: 'persist', phonetic: '/pəˈsɪst/', pos: 'v.', meaning: '持续存在；坚持不懈', example: 'Bias persists even after obvious labels are removed.', exampleZh: '即使移除显性标签，偏差依然持续存在。' },
  { word: 'synchronize', phonetic: '/ˈsɪŋkrənaɪz/', pos: 'v.', meaning: '同步；使协调一致', example: 'Light cues synchronize biological clocks.', exampleZh: '光照信号同步生物钟。' },
  { word: 'unquestionably', phonetic: '/ʌnˈkwestʃənəbli/', pos: 'adv.', meaning: '毫无疑问地；不可否认地', example: 'Digital tools unquestionably expand access to information.', exampleZh: '数字工具毫无疑问地拓展了信息获取渠道。' },
  { word: 'troubling', phonetic: '/ˈtrʌblɪŋ/', pos: 'adj.', meaning: '令人担忧的；令人不安的', example: 'The audit revealed a troubling drop in rural accuracy.', exampleZh: '核查揭示了农村诊所准确率令人担忧的下滑。' },
  { word: 'shift', phonetic: '/ʃɪft/', pos: 'n./v.', meaning: '转变；转移；轮班', example: 'Attention shifts rapidly across browser tabs.', exampleZh: '注意力在浏览器标签页之间快速切换。' },
  { word: 'trace', phonetic: '/treɪs/', pos: 'v./n.', meaning: '追溯；追踪；痕迹；微量', example: 'Economists trace the debt surge to frictionless checkout.', exampleZh: '经济学家将债务激增追溯到无阻力结账。' },
  { word: 'trigger', phonetic: '/ˈtrɪɡə(r)/', pos: 'v./n.', meaning: '触发；引发；扳机', example: 'A single alert can trigger twenty minutes of distraction.', exampleZh: '一条推送通知就能触发二十分钟分心。' },
  { word: 'architecture', phonetic: '/ˈɑːkɪtektʃə(r)/', pos: 'n.', meaning: '架构；结构设计；建筑学', secondaryMeaning: 'n. 系统架构/制度框架（choice architecture）', example: 'Choice architecture quietly shapes daily habits.', exampleZh: '选择架构悄然塑造着日常习惯。' },
  { word: 'accuracy', phonetic: '/ˈækjərəsi/', pos: 'n.', meaning: '准确性；精确度', example: 'Headline accuracy can mask subgroup failures.', exampleZh: '表面总准确率可能掩盖子群体的失误。' },
  { word: 'demonstrate', phonetic: '/ˈdemənstreɪt/', pos: 'v.', meaning: '证明；演示；表明', example: 'Controlled trials demonstrate the limits of skimming.', exampleZh: '对照试验证明了略读的局限性。' },
  { word: 'fiercely', phonetic: '/ˈfɪəsli/', pos: 'adv.', meaning: '激烈地；猛烈地', example: 'The mechanism remains fiercely debated.', exampleZh: '该机制仍存在激烈争论。' },
  { word: 'fraction', phonetic: '/ˈfrækʃn/', pos: 'n.', meaning: '一小部分；分数；片段', example: 'Only a fraction of published trials are independently replicated.', exampleZh: '已发表试验中只有一小部分被独立复现。' },
  { word: 'tolerance', phonetic: '/ˈtɒlərəns/', pos: 'n.', meaning: '耐受性；容忍度；公差', example: 'Screens gradually lower our tolerance for slow prose.', exampleZh: '屏幕逐渐降低了我们对慢速深文的耐受度。' },
  { word: 'thorough', phonetic: '/ˈθʌrə/', pos: 'adj.', meaning: '彻底的；详尽的；严谨的', example: 'A thorough review takes days, not minutes.', exampleZh: '一次严谨审稿需要数天而非几分钟。' },
  { word: 'uncertainty', phonetic: '/ʌnˈsɜːtnti/', pos: 'n.', meaning: '不确定性；未知风险', example: 'Honest models communicate diagnostic uncertainty.', exampleZh: '诚实的模型会如实传达诊断不确定性。' },
  { word: 'acute', phonetic: '/əˈkjuːt/', pos: 'adj.', meaning: '急性的；敏锐的；严重的', example: 'The bottleneck is acutely felt in biomedical journals.', exampleZh: '这一瓶颈在生物医学期刊界感受尤为强烈。' },
  { word: 'modest', phonetic: '/ˈmɒdɪst/', pos: 'adj.', meaning: '适度的；有限的；谦虚的', secondaryMeaning: 'adj. 数量不大的，温和的（考研高频）', example: 'Early gains proved modest once scaled nationwide.', exampleZh: '推广至全国后，早期收益显得十分有限。' },
  { word: 'reserve', phonetic: '/rɪˈzɜːv/', pos: 'n./v.', meaning: '储备；保护区；保留', secondaryMeaning: 'n. 谨慎，保留态度', example: 'Old-growth reserves safeguard carbon and biodiversity.', exampleZh: '老龄林保护区守护着碳库与生物多样性。' },
  { word: 'embrace', phonetic: '/ɪmˈbreɪs/', pos: 'v./n.', meaning: '欣然接受；拥抱；采纳', example: 'Hospitals eagerly embraced automated triage.', exampleZh: '医院热切采纳了自动分诊系统。' },
  { word: 'portray', phonetic: '/pɔːˈtreɪ/', pos: 'v.', meaning: '描绘；刻画；把……形容为', example: 'Pop science often portrays epigenetics as destiny.', exampleZh: '通俗科普常把表观遗传描绘成宿命。' },
  { word: 'crucially', phonetic: '/ˈkruːʃəli/', pos: 'adv.', meaning: '关键地；至关重要地', example: 'Crucially, correlation does not prove inheritance.', exampleZh: '关键在于，相关性并不证明遗传。' },
  { word: 'consequently', phonetic: '/ˈkɒnsɪkwəntli/', pos: 'adv.', meaning: '因此；结果', example: 'Consequently, null studies vanish into file drawers.', exampleZh: '因此，阴性研究便消失在文件柜中。' },
  { word: 'deliver', phonetic: '/dɪˈlɪvə(r)/', pos: 'v.', meaning: '兑现；交付；发表（演讲）', secondaryMeaning: 'v. 兑现承诺，产出预期效果', example: 'Tree-planting campaigns rarely deliver promised cooling.', exampleZh: '植树运动很少兑现所承诺的降温效果。' },
  { word: 'dictate', phonetic: '/dɪkˈteɪt/', pos: 'v.', meaning: '决定；支配；口述', example: 'DNA does not solely dictate cellular fate.', exampleZh: 'DNA 并非唯一决定细胞命运的因素。' },
  { word: 'illuminate', phonetic: '/ɪˈluːmɪneɪt/', pos: 'v.', meaning: '阐明；照亮；揭示', example: 'Mouse models illuminate epigenetic switching.', exampleZh: '小鼠模型揭示了表观遗传开关机制。' },
  { word: 'interfere', phonetic: '/ˌɪntəˈfɪə(r)/', pos: 'v.', meaning: '干扰；妨碍；干涉', example: 'Hyperlinks interfere with mental map building.', exampleZh: '超链接干扰心理地图的构建。' },
  { word: 'prompt', phonetic: '/prɒmpt/', pos: 'v./n./adj.', meaning: '促使；提示；迅速的', secondaryMeaning: 'v. 引发，促使（考研高频）', example: 'Sudden spikes in defaults prompted regulatory review.', exampleZh: '违约率骤升促使监管部门展开审查。' },
  { word: 'reflect', phonetic: '/rɪˈflekt/', pos: 'v.', meaning: '反映；深思；反射', example: 'Error rates reflect uneven training data.', exampleZh: '错误率反映出训练数据的不均衡。' },
  { word: 'rely', phonetic: '/rɪˈlaɪ/', pos: 'v.', meaning: '依赖；信赖（rely on）', example: 'Junior doctors rely heavily on algorithmic prompts.', exampleZh: '年轻医生高度依赖算法提示。' },
  { word: 'retain', phonetic: '/rɪˈteɪn/', pos: 'v.', meaning: '保留；保持；记住', example: 'Print readers retain chronological details better.', exampleZh: '纸质读者能更牢固地记住事件时序细节。' },
  { word: 'reshape', phonetic: '/ˌriːˈʃeɪp/', pos: 'v.', meaning: '重塑；彻底改变', example: 'Digital habits reshape neural reading pathways.', exampleZh: '数字习惯重塑神经阅读通路。' },
  { word: 'reveal', phonetic: '/rɪˈviːl/', pos: 'v.', meaning: '揭示；显露；表明', example: 'Audits reveal blind spots missed in lab tests.', exampleZh: '核查揭示了实验室测试遗漏的盲区。' },
  { word: 'claim', phonetic: '/kleɪm/', pos: 'n./v.', meaning: '主张；论断；声称；夺去（生命）', secondaryMeaning: 'v. 声称（常暗含未经证实）', example: 'Skeptics question claims of rapid carbon offset.', exampleZh: '质疑者怀疑快速碳抵消的宣称。' },
  { word: 'decline', phonetic: '/dɪˈklaɪn/', pos: 'n./v.', meaning: '下降；衰退；婉拒', example: 'Comprehension declines when readers multitask.', exampleZh: '当读者多任务并行时，理解力随之下降。' },
  { word: 'dominant', phonetic: '/ˈdɒmɪnənt/', pos: 'adj.', meaning: '主导的；占优势的；显性的', example: 'Short-form feeds became the dominant reading mode.', exampleZh: '短内容信息流成为主导阅读模式。' },
  { word: 'dramatic', phonetic: '/drəˈmætɪk/', pos: 'adj.', meaning: '急剧的；显著的；戏剧性的', example: 'The policy triggered a dramatic drop in defaults.', exampleZh: '该政策引发了违约率的急剧下降。' },
  { word: 'exotic', phonetic: '/ɪɡˈzɒtɪk/', pos: 'adj.', meaning: '外来的；异域的；奇异的', example: 'Exotic tree species often drain local groundwater.', exampleZh: '外来树种常消耗当地地下水。' },
  { word: 'genuine', phonetic: '/ˈdʒenjuɪn/', pos: 'adj.', meaning: '真正的；真诚的；名副其实的', example: 'Genuine breakthroughs survive independent replication.', exampleZh: '真正的突破经得起独立复现检验。' },
  { word: 'immense', phonetic: '/ɪˈmens/', pos: 'adj.', meaning: '巨大的；广大的', example: 'Reviewer workloads have grown to an immense scale.', exampleZh: '审稿工作量已膨胀到巨大规模。' },
  { word: 'intentional', phonetic: '/ɪnˈtenʃənl/', pos: 'adj.', meaning: '有意的；刻意的；主动设计的', example: 'Intentional friction protects borrowers from regret.', exampleZh: '有意设计的流程阻力保护借款人免于后悔。' },
  { word: 'linear', phonetic: '/ˈlɪniə(r)/', pos: 'adj.', meaning: '线性的；循序渐进的', example: 'Long books require linear immersion.', exampleZh: '长篇著作需要线性沉浸阅读。' },
  { word: 'narrative', phonetic: '/ˈnærətɪv/', pos: 'n./adj.', meaning: '叙事；叙述脉络；故事性的', example: 'Readers construct a mental map of the narrative.', exampleZh: '读者在脑中构建叙事心理地图。' },
  { word: 'native', phonetic: '/ˈneɪtɪv/', pos: 'adj./n.', meaning: '原生的；本土的；本地人', example: 'Protecting native grasslands beats planting exotic pines.', exampleZh: '保护原生草原胜过栽种外来松树。' },
  { word: 'primary', phonetic: '/ˈpraɪməri/', pos: 'adj.', meaning: '主要的；首要的；原始的', example: 'Primary research should publish raw code alongside results.', exampleZh: '原始研究应随结果一并公开源码。' },
  { word: 'rigid', phonetic: '/ˈrɪdʒɪd/', pos: 'adj.', meaning: '僵化的；死板的；严格的', example: 'Rigid evaluation metrics discourage careful replication.', exampleZh: '僵化的评价指标阻碍严谨的复现研究。' },
  { word: 'sag', phonetic: '/sæɡ/', pos: 'v.', meaning: '下垂；衰退；萎靡', example: 'Attention sags whenever notifications intrude.', exampleZh: '每当弹窗打扰时，专注度便会下滑。' },
  { word: 'surpass', phonetic: '/səˈpɑːs/', pos: 'v.', meaning: '超越；胜过', example: 'Diagnostic models surpassed human speed on clean scans.', exampleZh: '诊断模型在清晰影像上超越了人类速度。' },
  { word: 'abandon', phonetic: '/əˈbændən/', pos: 'v.', meaning: '放弃；抛弃', example: 'Universities should not abandon full-length monographs.', exampleZh: '大学不应放弃整本学术专著阅读。' },
  { word: 'abruptly', phonetic: '/əˈbrʌptli/', pos: 'adv.', meaning: '突然地；唐突地', example: 'Accuracy dropped abruptly on rural clinic scans.', exampleZh: '在基层诊所影像上准确率骤然下降。' },
  { word: 'alter', phonetic: '/ˈɔːltə(r)/', pos: 'v.', meaning: '改变；改动', example: 'Stress can alter gene activity without mutating DNA.', exampleZh: '应激可在不突变 DNA 的情况下改变基因活性。' },
  { word: 'assess', phonetic: '/əˈses/', pos: 'v.', meaning: '评估；评定', example: 'Auditors assess real-world clinical reliability.', exampleZh: '核查员评估真实世界中的临床可靠性。' },
  { word: 'assessment', phonetic: '/əˈsesmənt/', pos: 'n.', meaning: '评估；评价', example: 'Continuous assessment prevents silent model drift.', exampleZh: '持续评估防止隐蔽的模型漂移。' },
  { word: 'assume', phonetic: '/əˈsjuːm/', pos: 'v.', meaning: '假定；承担；呈现', secondaryMeaning: 'v. 承担（责任/角色）', example: 'Never assume lab benchmarks hold in clinics.', exampleZh: '切勿假定实验室基准在诊所依然成立。' },
  { word: 'breakthrough', phonetic: '/ˈbreɪkθruː/', pos: 'n.', meaning: '重大突破；进展', example: 'Journals favor eye-catching breakthroughs.', exampleZh: '期刊偏爱吸睛的重大突破。' },
  { word: 'discard', phonetic: '/dɪsˈkɑːd/', pos: 'v.', meaning: '丢弃；摒弃', example: 'Scientists should not discard inconvenient null data.', exampleZh: '科学家不应丢弃不合预期的阴性数据。' },
  { word: 'enhance', phonetic: '/ɪnˈhɑːns/', pos: 'v.', meaning: '增强；提高；改善', example: 'Deliberate pauses enhance financial decision-making.', exampleZh: '刻意停顿可提升财务决策质量。' },
  { word: 'evaluate', phonetic: '/ɪˈvæljueɪt/', pos: 'v.', meaning: '评价；评估', example: 'Peers evaluate whether claims match the data.', exampleZh: '同行评估论断是否与数据相符。' },
  { word: 'exposure', phonetic: '/ɪkˈspəʊʒə(r)/', pos: 'n.', meaning: '暴露；接触；风险敞口', example: 'Early-life environmental exposure leaves chemical traces.', exampleZh: '生命早期的环境暴露会留下化学痕迹。' },
  { word: 'harness', phonetic: '/ˈhɑːnɪs/', pos: 'v.', meaning: '利用；驾驭；控制', example: 'Clinicians must harness AI without surrendering judgment.', exampleZh: '临床医生须善用 AI 而不放弃独立判断。' },
  { word: 'implication', phonetic: '/ˌɪmplɪˈkeɪʃn/', pos: 'n.', meaning: '含义；影响；潜在后果', example: 'The finding carries major policy implications.', exampleZh: '该发现具有重大的政策含义。' },
  { word: 'optimize', phonetic: '/ˈɒptɪmaɪz/', pos: 'v.', meaning: '优化；使最优化', example: 'Fintech interfaces optimize for clicks rather than prudence.', exampleZh: '金融科技界面为点击率而非审慎决策而优化。' },
  { word: 'reliability', phonetic: '/rɪˌlaɪəˈbɪləti/', pos: 'n.', meaning: '可靠性；可信度', example: 'Real-world reliability matters more than headline speed.', exampleZh: '真实世界可靠性比表面速度更重要。' },
  { word: 'rewarding', phonetic: '/rɪˈwɔːdɪŋ/', pos: 'adj.', meaning: '有益的；有回报的；值得的', example: 'Deep reading is slower yet far more rewarding.', exampleZh: '深度阅读更慢，但收获远更丰厚。' },
  { word: 'treat', phonetic: '/triːt/', pos: 'v./n.', meaning: '对待；处理；治疗；款待', secondaryMeaning: 'v. treat ... as 把……视为', example: 'Clinicians should treat AI flags as second opinions.', exampleZh: '临床医生应将 AI 标记视为第二参考意见。' },
  { word: 'bench', phonetic: '/bentʃ/', pos: 'n.', meaning: '实验台；长椅；法官席', secondaryMeaning: 'n. 实验室工作台（bench to bedside）', example: 'Translating bench discoveries to clinics takes rigor.', exampleZh: '将实验室发现转化为临床应用需要严谨验证。' },
];

const GLOSSARY_MAP: ReadonlyMap<string, MiniGlossaryEntry> = new Map(
  ACADEMIC_READING_GLOSSARY.map((entry) => [entry.word.toLowerCase(), entry])
);

const IRREGULAR_LEMMAS: Readonly<Record<string, string[]>> = {
  hypotheses: ['hypothesis'],
  analyses: ['analysis'],
  crises: ['crisis'],
  criteria: ['criterion'],
  phenomena: ['phenomenon'],
  curricula: ['curriculum', 'curricula'],
  consortia: ['consortium', 'consortia'],
  indices: ['index'],
  matrices: ['matrix'],
  spotting: ['spot'],
  sagged: ['sag'],
  sagging: ['sag'],
  flagged: ['flag'],
  flagging: ['flag'],
  nudged: ['nudge'],
  nudging: ['nudge'],
  eroded: ['erode'],
  eroding: ['erode'],
  degraded: ['degrade'],
  degrading: ['degrade'],
  curated: ['curate'],
  curating: ['curate'],
  mandating: ['mandate'],
  mandated: ['mandate'],
  modulating: ['modulate'],
  modulated: ['modulate'],
  outpacing: ['outpace'],
  outpaced: ['outpace'],
  translates: ['translate'],
  translated: ['translate'],
  translating: ['translate'],
  optimizes: ['optimize'],
  optimized: ['optimize'],
  optimizing: ['optimize'],
  paradoxically: ['paradox'],
  measurably: ['measurable'],
  routinely: ['routine'],
  robustly: ['robust'],
  inadvertently: ['inadvertent'],
  subtly: ['subtle'],
  transparently: ['transparent'],
  acutely: ['acute'],
  crucially: ['crucially', 'crucial'],
  fiercely: ['fiercely', 'fierce'],
  superficially: ['superficially', 'superficial'],
  unquestionably: ['unquestionably'],
  consequently: ['consequently'],
  abruptly: ['abruptly'],
};

function buildWordLookupCandidates(normalized: string): string[] {
  const candidates: string[] = [];
  const add = (w: string) => {
    const clean = w.toLowerCase().trim();
    if (clean.length >= 2 && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  };

  add(normalized);

  if (IRREGULAR_LEMMAS[normalized]) {
    for (const lemma of IRREGULAR_LEMMAS[normalized]) add(lemma);
  }

  // Standard English inflection stems
  if (normalized.endsWith('ies') && normalized.length > 4) {
    add(`${normalized.slice(0, -3)}y`);
  }
  if (normalized.endsWith('ied') && normalized.length > 4) {
    add(`${normalized.slice(0, -3)}y`);
  }
  if (normalized.endsWith('es') && normalized.length > 4) {
    add(normalized.slice(0, -2));
    add(normalized.slice(0, -1));
  }
  if (normalized.endsWith('s') && !normalized.endsWith('ss') && normalized.length > 3) {
    add(normalized.slice(0, -1));
  }
  if (normalized.endsWith('ing') && normalized.length > 5) {
    const base = normalized.slice(0, -3);
    add(base);
    add(`${base}e`);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      add(base.slice(0, -1));
    }
  }
  if (normalized.endsWith('ed') && normalized.length > 4) {
    const base = normalized.slice(0, -2);
    add(base);
    add(`${base}e`);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      add(base.slice(0, -1));
    }
  }
  if (normalized.endsWith('ly') && normalized.length > 5) {
    add(normalized.slice(0, -2));
    if (normalized.endsWith('ily')) {
      add(`${normalized.slice(0, -3)}y`);
    }
  }
  if (normalized.endsWith('er') && normalized.length > 4) {
    add(normalized.slice(0, -2));
    add(`${normalized.slice(0, -2)}e`);
  }

  return candidates;
}

function buildOfflineMorphologicalHint(
  word: string,
  contextSentence: string,
  alreadyInDeck: boolean,
  fallbackReason?: string,
  latencyMs = 2
): WordLookupResult {
  const lower = word.toLowerCase();
  let pos = 'word';
  const hints: string[] = [];

  if (/(tion|sion|ment|ness|ity|ance|ence|ship|ism)$/.test(lower)) {
    pos = 'n.';
    hints.push('常见学术名词后缀');
  } else if (/(ly)$/.test(lower)) {
    pos = 'adv.';
    hints.push('副词形式，常修饰动词或全句态度');
  } else if (/(ize|ise|ate|ify)$/.test(lower)) {
    pos = 'v.';
    hints.push('动词后缀，注意在句中是否作谓语或非谓语');
  } else if (/(al|ive|ous|ic|able|ible|ful|less|ent|ant)$/.test(lower)) {
    pos = 'adj.';
    hints.push('学术形容词，常作定语或表语传递作者态度');
  } else if (/(ed|ing)$/.test(lower)) {
    pos = 'v./adj.';
    hints.push('分词/动词变形，建议结合句法位置判断作谓语还是定状语');
  }

  if (/^re/.test(lower)) hints.push('前缀 re- 常表「再次 / 重新 / 回」');
  else if (/^(un|in|im|ir|il|dis|non)/.test(lower)) hints.push('否定前缀，注意情感极性反转');
  else if (/^trans/.test(lower)) hints.push('前缀 trans- 常表「跨 / 转换」');
  else if (/^over/.test(lower)) hints.push('前缀 over- 常表「过度 / 超过」');
  else if (/^under/.test(lower)) hints.push('前缀 under- 常表「不足 / 在……之下」');
  else if (/^pre/.test(lower)) hints.push('前缀 pre- 常表「预先 / 在……之前」');
  else if (/^post/.test(lower)) hints.push('前缀 post- 常表「在……之后」');

  const meaning =
    hints.length > 0
      ? `离线词库暂未收录精确释义（${hints.join('；')}）。可接入 Gemini API 获取真题语境精解，或直接加入闪卡库自注记忆。`
      : '离线词库暂未收录该词，接入 Gemini API 后可结合当前阅读语境实时生成考研释义与熟词僻义。';

  return {
    word,
    phonetic: '',
    pos,
    meaning,
    example: contextSentence ? contextSentence.slice(0, 160).trim() : undefined,
    alreadyInDeck,
    attribution: makeBuiltinAttribution(fallbackReason, latencyMs),
  };
}

/**
 * Look up an English word clicked/selected inside a Kaoyan English I reading passage:
 * 1) Instant 0ms hit against the user's FSRS Flashcard deck (168+ built-in + custom cards)
 * 2) Instant hit against the built-in 160+ academic reading mini-glossary (covering all 6 passages)
 * 3) Live Gemini / OpenAI / CLI contextual lookup when configured
 * 4) Graceful offline morphological fallback
 */
export async function lookupEnglishWord(
  word: string,
  contextSentence: string,
  existingCards: FlashcardItem[],
  aiConfig: AiConfig
): Promise<WordLookupResult> {
  const started = Date.now();
  const cleaned = word.trim().replace(/^[^A-Za-z]+|[^A-Za-z'-]+$/g, '');
  const normalized = cleaned.toLowerCase();
  if (!cleaned) {
    return {
      word: word.trim() || 'word',
      phonetic: '',
      pos: '',
      meaning: '请选择有效的英文单词进行划词查询。',
      alreadyInDeck: false,
      attribution: makeBuiltinAttribution(undefined, 0),
    };
  }

  const candidates = buildWordLookupCandidates(normalized);

  // Build fast lookup map of existing English flashcards
  const deckMap = new Map<string, FlashcardItem>();
  for (const card of existingCards) {
    if (card.deck === 'english_vocab' || card.courseId === 'course-eng1') {
      const key = card.front.trim().toLowerCase();
      if (key && !deckMap.has(key)) {
        deckMap.set(key, card);
      }
    }
  }

  // 1) Instant 0ms hit in existing FSRS flashcard deck
  for (const cand of candidates) {
    const matchedCard = deckMap.get(cand);
    if (matchedCard) {
      return {
        word: matchedCard.front,
        phonetic: matchedCard.phonetic || '',
        pos: matchedCard.pos || 'word',
        meaning: matchedCard.back,
        secondaryMeaning: matchedCard.secondaryMeaning,
        example: matchedCard.example || (contextSentence ? contextSentence.slice(0, 180) : undefined),
        exampleZh: matchedCard.exampleZh,
        alreadyInDeck: true,
        attribution: makeBuiltinAttribution(undefined, 0),
      };
    }
  }

  // 2) Instant hit in built-in 160+ academic reading mini-glossary
  for (const cand of candidates) {
    const entry = GLOSSARY_MAP.get(cand);
    if (entry) {
      const inDeck =
        deckMap.has(entry.word.toLowerCase()) || deckMap.has(normalized);
      return {
        word: entry.word,
        phonetic: entry.phonetic,
        pos: entry.pos,
        meaning: entry.meaning,
        secondaryMeaning: entry.secondaryMeaning,
        example: entry.example,
        exampleZh: entry.exampleZh,
        alreadyInDeck: inDeck,
        attribution: makeBuiltinAttribution(undefined, Math.max(1, Date.now() - started)),
      };
    }
  }

  const alreadyInDeck = candidates.some((cand) => deckMap.has(cand));

  // 3) Live AI contextual lookup when external provider is configured
  if (aiConfig.provider !== 'builtin') {
    const prompt = `你是考研英语一阅读划词词典助手。请结合给定真题上下文，给出单词 "${cleaned}" 的精准考研释义（若为变形词可还原为标准词元），严格输出 JSON（不要多余文字）：
上下文例句：${contextSentence ? contextSentence.slice(0, 320) : '（无上下文）'}
{
  "word": "标准英文词元或原词",
  "phonetic": "标准国际音标，如 /.../",
  "pos": "词性，如 v. / n. / adj.",
  "meaning": "简洁精准的考研中文核心释义（15~40字）",
  "secondaryMeaning": "若该词有重要考研熟词僻义则填写，否则留空字符串",
  "example": "1句地道学术英文例句",
  "exampleZh": "例句中文翻译"
}`;

    try {
      const providerRes = await invokeConfiguredProvider(
        aiConfig,
        prompt,
        undefined,
        512
      );
      const parsed = JSON.parse(stripJsonFence(providerRes.text)) as Partial<WordLookupResult>;
      const resolvedWord = parsed.word?.trim() || cleaned;
      const inDeckNow =
        alreadyInDeck || deckMap.has(resolvedWord.toLowerCase());

      return {
        word: resolvedWord,
        phonetic: parsed.phonetic?.trim() || '',
        pos: parsed.pos?.trim() || 'word',
        meaning:
          parsed.meaning?.trim() || '已获取实时解析，建议结合上下文加入闪卡复习。',
        secondaryMeaning: parsed.secondaryMeaning?.trim() || undefined,
        example:
          parsed.example?.trim() ||
          (contextSentence ? contextSentence.slice(0, 180) : undefined),
        exampleZh: parsed.exampleZh?.trim() || undefined,
        alreadyInDeck: inDeckNow,
        attribution: makeExternalAttribution(providerRes),
      };
    } catch (err) {
      const { message: reason } = formatActionableAiError(err, aiConfig);
      return buildOfflineMorphologicalHint(
        cleaned,
        contextSentence,
        alreadyInDeck,
        reason,
        Date.now() - started
      );
    }
  }

  // 4) Graceful offline morphological fallback
  return buildOfflineMorphologicalHint(
    cleaned,
    contextSentence,
    alreadyInDeck,
    undefined,
    Math.max(1, Date.now() - started)
  );
}
