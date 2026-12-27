import { desktopBridge } from '../desktopBridge';
import type {
  AiConfig,
  AiConnectionTestResult,
  AiDiagnosticResult,
  AiProvider,
  AiStreamCallbacks,
} from '../../types';
import {
  AiProviderHttpError,
  fetchWithTimeout,
  formatActionableAiError,
  getConfiguredModelId,
  makeBuiltinAttribution,
  makeExternalAttribution,
  normalizeGeminiBaseUrl,
  parseGeminiHttpError,
  pickGeminiFallbackModel,
} from './geminiModels';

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


export function stripJsonFence(raw: string): string {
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

export function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}


export function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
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

export async function callOpenAiCompatible(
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

export function shouldUseHybridGeminiApiForImage(
  config: AiConfig,
  imageDataUrl?: string
): boolean {
  return Boolean(
    config.provider === 'gemini_cli' &&
      Boolean(imageDataUrl && imageDataUrl.trim()) &&
      config.geminiCliHybridImageViaApi !== false &&
      Boolean(config.geminiApiKey?.trim()) &&
      config.enableMultimodalGrading !== false
  );
}

export async function callGeminiCli(
  config: AiConfig,
  prompt: string,
  imageDataUrl?: string
): Promise<{ text: string; httpStatus?: number; model: string }> {
  const command = config.geminiCliCommand?.trim() || 'gemini';
  const cliModel = config.geminiCliModel?.trim() || undefined;
  const attachImage = Boolean(
    imageDataUrl && imageDataUrl.trim() && config.enableMultimodalGrading !== false
  );
  const result = await desktopBridge.runGeminiCli(prompt, {
    command,
    ...(cliModel ? { model: cliModel } : {}),
    ...(attachImage ? { imageDataUrl } : {}),
  });
  if (!result.ok || !result.output) {
    throw new Error(result.error || 'Gemini CLI 未返回输出');
  }
  const effectiveModel = cliModel || result.modelUsed;
  return {
    text: result.output.trim(),
    model: effectiveModel ? `gemini-cli (${effectiveModel})` : command,
  };
}

export async function invokeConfiguredProvider(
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
    if (shouldUseHybridGeminiApiForImage(config, imageDataUrl)) {
      try {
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
          fallbackNote:
            res.fallbackNote ||
            '混合识图路由：文字走免费 CLI，本次含图请求已优先走已配置的 Gemini API 多模态通道',
        };
      } catch (apiErr) {
        try {
          const cliRes = await callGeminiCli(config, prompt, imageDataUrl);
          return {
            text: cliRes.text,
            provider: 'gemini_cli',
            model: cliRes.model,
            httpStatus: cliRes.httpStatus,
            latencyMs: Date.now() - started,
            fallbackNote:
              '混合识图路由：Gemini API 暂不可用，已自动回退本机 Gemini CLI 临时图附件识图',
          };
        } catch {
          throw apiErr;
        }
      }
    }

    const res = await callGeminiCli(config, prompt, imageDataUrl);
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

export function createAbortError(message = '已停止生成'): Error {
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

export function createLinkedAbortSignal(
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

export function splitIntoStreamingChunks(text: string): string[] {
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

export async function streamTextProgressively(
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

export interface StreamChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ProviderStreamOptions {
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

export async function callOpenAiCompatibleStream(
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

export async function invokeConfiguredProviderStream(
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
    if (shouldUseHybridGeminiApiForImage(config, options?.imageDataUrl)) {
      try {
        const res = await callGeminiApiStream(config, prompt, callbacks, options);
        return {
          text: res.text,
          provider: 'gemini_api',
          model: res.model,
          httpStatus: res.httpStatus,
          latencyMs: Date.now() - started,
          fallbackNote:
            res.fallbackNote ||
            '混合识图路由：文字走免费 CLI，本次含图请求已优先走已配置的 Gemini API 多模态通道',
        };
      } catch (apiErr) {
        if (isAbortError(apiErr) && callbacks?.signal?.aborted) {
          throw apiErr;
        }
        try {
          const cliRes = await callGeminiCli(config, prompt, options?.imageDataUrl);
          if (callbacks?.signal?.aborted) {
            throw createAbortError();
          }
          await streamTextProgressively(cliRes.text, callbacks, 8);
          return {
            text: cliRes.text,
            provider: 'gemini_cli',
            model: cliRes.model,
            httpStatus: cliRes.httpStatus,
            latencyMs: Date.now() - started,
            fallbackNote:
              '混合识图路由：Gemini API 暂不可用，已自动回退本机 Gemini CLI 临时图附件识图',
          };
        } catch {
          throw apiErr;
        }
      }
    }

    const res = await callGeminiCli(config, prompt, options?.imageDataUrl);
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


export const runAiDiagnosticChat = runLiveAiDiagnostic;
