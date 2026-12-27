import type {
  AiConfig,
  AiProvider,
  AiRuntimeAttribution,
  DiscoveredModelOption,
  GeminiAutoProbeResult,
  GeminiErrorCategory,
  GeminiProbeStepResult,
} from '../../types';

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

export const DEFAULT_GEMINI_CLI_MODEL_OPTIONS: Array<{
  id: string;
  label: string;
  hint: string;
}> = [
  {
    id: '',
    label: '自动默认（由 Gemini CLI 智能选择）',
    hint: '不附带 -m 参数，复用本机 CLI 默认模型',
  },
  {
    id: 'gemini-flash-latest',
    label: 'gemini-flash-latest',
    hint: '最新代高速模型 · 日常答疑与费曼追问',
  },
  {
    id: 'gemini-pro-latest',
    label: 'gemini-pro-latest',
    hint: '最新代旗舰模型 · 数二步骤推导与压轴实验设计',
  },
  {
    id: 'gemini-flash-lite-latest',
    label: 'gemini-flash-lite-latest',
    hint: '最新代轻量高配额 · 词汇与快速刷题',
  },
];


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
    const cliModel = config.geminiCliModel?.trim();
    if (cliModel) {
      return `gemini-cli (${cliModel})`;
    }
    return config.geminiCliCommand?.trim() || 'gemini';
  }
  return BUILTIN_MODEL_ID;
}


export class AiProviderHttpError extends Error {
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

export function makeBuiltinAttribution(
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

export function makeExternalAttribution(res: {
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


export function sanitizeRawErrorSnippet(raw: string, fallbackLabel = ''): string {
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

export function formatActionableAiError(err: unknown, config: AiConfig): {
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

  if (config.provider === 'gemini_cli') {
    const rawSnippet = sanitizeRawErrorSnippet(rawMessage);
    if (
      /not logged in|oauth|unauthenticated|credentials|login|GEMINI_API_KEY/i.test(
        rawMessage
      )
    ) {
      return {
        httpStatus,
        category: 'auth_error',
        rawSnippet,
        message:
          '本机 Gemini CLI 尚未完成 Google 账号授权登录。请点击设置页「一键打开终端完成 Google 登录」，完成后点击「已完成登录，重新检测」。',
      };
    }
    if (/超时|timeout|ETIMEDOUT/i.test(rawMessage)) {
      return {
        httpStatus,
        category: 'network_error',
        rawSnippet,
        message: rawMessage,
      };
    }
    return {
      httpStatus,
      category: 'unknown',
      rawSnippet,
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


export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}


export async function fetchWithTimeout(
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

