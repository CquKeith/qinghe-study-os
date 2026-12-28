// ============================================================================
// CORS-Free Node Webhook Delivery, Native Desktop Notifications & Cloud Sync Proxy
// ============================================================================

import { Notification } from 'electron';
import type {
  CloudSyncHttpRequest,
  CloudSyncHttpResponse,
  DesktopNotificationPayload,
} from '../../src/types/index';

const WEBHOOK_TIMEOUT_MS = 10_000;
const CLOUD_SYNC_TIMEOUT_MS = 20_000;
const CLOUD_SYNC_MAX_RESPONSE_BYTES = 15 * 1024 * 1024;
const CLOUD_SYNC_ALLOWED_METHODS = new Set<CloudSyncHttpRequest['method']>([
  'GET',
  'PUT',
  'POST',
  'PATCH',
  'MKCOL',
]);

const activeNotifications = new Set<Notification>();
const activeTaggedNotifications = new Map<string, Notification>();

function parseJsonObjectSafe(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function getNonZeroNumericCode(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value !== 0) {
    return value;
  }
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
    const num = Number(value.trim());
    if (Number.isFinite(num) && num !== 0) {
      return num;
    }
  }
  return null;
}

function extractWebhookErrorDetail(
  parsed: Record<string, unknown> | null,
  rawText: string
): string {
  if (parsed) {
    const candidates = [
      parsed.msg,
      parsed.errmsg,
      parsed.StatusMessage,
      parsed.message,
      parsed.error,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
  }
  const snippet = rawText.trim().replace(/\s+/g, ' ').slice(0, 180);
  return snippet || '未知响应错误';
}

function sanitizeWebhookHeaders(
  headers?: Record<string, string>
): Record<string, string> {
  const result: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'User-Agent': 'QingHe-StudyOS/2.3.0',
  };
  if (!headers || typeof headers !== 'object') {
    return result;
  }
  for (const [rawKey, rawVal] of Object.entries(headers)) {
    const key = String(rawKey ?? '').trim();
    if (!key || /[\r\n\0]/.test(key) || typeof rawVal !== 'string') {
      continue;
    }
    const val = rawVal.replace(/[\r\n\0]/g, '').trim();
    if (key.toLowerCase() === 'content-type') {
      delete result['Content-Type'];
    }
    result[key] = val;
  }
  return result;
}

export async function handleSendWebhookRequest(
  url: string,
  body: unknown,
  headers?: Record<string, string>
): Promise<{ ok: boolean; status?: number; message: string }> {
  const cleanUrl = String(url ?? '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    return {
      ok: false,
      message: 'Webhook URL 必须以 https:// 或 http:// 开头。',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(cleanUrl);
    if (
      (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') ||
      !parsedUrl.hostname
    ) {
      return {
        ok: false,
        message: 'Webhook URL 格式不合法，请检查完整地址。',
      };
    }
  } catch {
    return {
      ok: false,
      message: 'Webhook URL 格式不合法，请检查完整地址。',
    };
  }

  let serializedBody: string;
  try {
    serializedBody =
      typeof body === 'string' ? body : JSON.stringify(body ?? {});
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      message: `Webhook 请求体序列化失败：${detail}`,
    };
  }

  const controller = new AbortController();
  const timeoutTimer = setTimeout(() => {
    controller.abort();
  }, WEBHOOK_TIMEOUT_MS);

  try {
    const response = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: sanitizeWebhookHeaders(headers),
      body: serializedBody,
      signal: controller.signal,
    });

    const rawText = await response.text().catch(() => '');
    const parsed = parseJsonObjectSafe(rawText);

    if (!response.ok) {
      const detail = extractWebhookErrorDetail(parsed, rawText);
      return {
        ok: false,
        status: response.status,
        message: `HTTP ${response.status} ${response.statusText || ''}：${detail}`.trim(),
      };
    }

    if (parsed) {
      // Feishu v2 (`code !== 0`), Feishu legacy (`StatusCode !== 0`), WeCom/DingTalk (`errcode !== 0`)
      const feishuCode = getNonZeroNumericCode(parsed.code);
      if (feishuCode !== null) {
        const detail = extractWebhookErrorDetail(parsed, rawText);
        return {
          ok: false,
          status: response.status,
          message: `飞书/Webhook 返回错误（code=${feishuCode}）：${detail}`,
        };
      }

      const feishuLegacyCode = getNonZeroNumericCode(parsed.StatusCode);
      if (feishuLegacyCode !== null) {
        const detail = extractWebhookErrorDetail(parsed, rawText);
        return {
          ok: false,
          status: response.status,
          message: `飞书 Webhook 返回错误（StatusCode=${feishuLegacyCode}）：${detail}`,
        };
      }

      const botErrCode = getNonZeroNumericCode(parsed.errcode);
      if (botErrCode !== null) {
        const detail = extractWebhookErrorDetail(parsed, rawText);
        return {
          ok: false,
          status: response.status,
          message: `企业微信/钉钉 Webhook 返回错误（errcode=${botErrCode}）：${detail}`,
        };
      }

      if (parsed.ok === false) {
        const detail = extractWebhookErrorDetail(parsed, rawText);
        return {
          ok: false,
          status: response.status,
          message: `Webhook 接收端拒绝请求：${detail}`,
        };
      }
    }

    return {
      ok: true,
      status: response.status,
      message: `推送成功（HTTP ${response.status}）`,
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        ok: false,
        message: 'Webhook 请求超时（超过 10 秒），请检查网络连接或 Webhook 地址。',
      };
    }
    const baseMessage = error instanceof Error ? error.message : String(error);
    const causeObj =
      error instanceof Error && 'cause' in error
        ? (error as Error & { cause?: unknown }).cause
        : undefined;
    const causeMessage =
      causeObj instanceof Error
        ? causeObj.message
        : typeof causeObj === 'string'
          ? causeObj
          : '';
    const detail =
      causeMessage && !baseMessage.includes(causeMessage)
        ? `${baseMessage} (${causeMessage})`
        : baseMessage;
    return {
      ok: false,
      message: `Webhook 发送失败：${detail}`,
    };
  } finally {
    clearTimeout(timeoutTimer);
  }
}

export function handleShowDesktopNotification(
  payload: DesktopNotificationPayload,
  onNotificationClick?: () => void
): { ok: boolean } {
  if (!Notification.isSupported()) {
    return { ok: false };
  }

  try {
    const title = String(payload?.title ?? '').trim() || '青禾学律 · 督学提醒';
    const body = String(payload?.body ?? '').trim();
    const tag =
      typeof payload?.tag === 'string' && payload.tag.trim()
        ? payload.tag.trim()
        : undefined;

    if (tag) {
      const existing = activeTaggedNotifications.get(tag);
      if (existing) {
        try {
          existing.close();
        } catch {
          // Ignore close error on already dismissed notification
        }
        activeNotifications.delete(existing);
        activeTaggedNotifications.delete(tag);
      }
    }

    const notification = new Notification({
      title,
      body,
      silent: false,
    });

    const cleanup = (): void => {
      activeNotifications.delete(notification);
      if (tag && activeTaggedNotifications.get(tag) === notification) {
        activeTaggedNotifications.delete(tag);
      }
    };

    const cleanupTimer = setTimeout(cleanup, 5 * 60 * 1000);
    cleanupTimer.unref();

    activeNotifications.add(notification);
    if (tag) {
      activeTaggedNotifications.set(tag, notification);
    }

    notification.on('click', () => {
      onNotificationClick?.();
      clearTimeout(cleanupTimer);
      cleanup();
    });
    notification.on('close', () => {
      clearTimeout(cleanupTimer);
      cleanup();
    });
    notification.on('failed', () => {
      clearTimeout(cleanupTimer);
      cleanup();
    });

    notification.show();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

function sanitizeCloudSyncHeaders(
  headers?: Record<string, string>
): Record<string, string> {
  const result: Record<string, string> = {};
  let hasUserAgent = false;

  if (headers && typeof headers === 'object') {
    for (const [rawKey, rawVal] of Object.entries(headers)) {
      const key = String(rawKey ?? '').trim();
      if (!key || /[\r\n\0]/.test(key) || typeof rawVal !== 'string') {
        continue;
      }
      const val = rawVal.replace(/[\r\n\0]/g, '').trim();
      if (key.toLowerCase() === 'user-agent') {
        hasUserAgent = true;
      }
      result[key] = val;
    }
  }

  if (!hasUserAgent) {
    result['User-Agent'] = 'QingHe-StudyOS/2.4.0';
  }
  return result;
}

function extractCloudSyncErrorDetail(rawText: string): string {
  const parsed = parseJsonObjectSafe(rawText);
  if (parsed) {
    const candidates = [
      parsed.message,
      parsed.error_description,
      parsed.error,
      parsed.msg,
      parsed.errmsg,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
  }
  return rawText
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

function isAbortLikeError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

async function readResponseTextWithCap(
  response: Awaited<ReturnType<typeof fetch>>,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false; message: string }> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      try {
        await response.body?.cancel();
      } catch {
        // Ignore stream cancel errors
      }
      return {
        ok: false,
        message: '云端响应体积超过 15 MB 安全上限，已中止读取。',
      };
    }
  }

  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => undefined);
          return {
            ok: false,
            message: '云端响应体积超过 15 MB 安全上限，已中止读取。',
          };
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    if (chunks.length === 0) {
      return { ok: true, text: '' };
    }
    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return {
      ok: true,
      text: new TextDecoder('utf-8').decode(merged),
    };
  }

  const rawText = await response.text().catch(() => '');
  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    return {
      ok: false,
      message: '云端响应体积超过 15 MB 安全上限，已中止读取。',
    };
  }
  return { ok: true, text: rawText };
}

export async function handleCloudSyncRequest(
  req: CloudSyncHttpRequest
): Promise<CloudSyncHttpResponse> {
  if (!req || typeof req !== 'object') {
    return {
      ok: false,
      status: 0,
      bodyText: '',
      message: '云同步请求参数不合法。',
    };
  }

  const cleanUrl = String(req.url ?? '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    return {
      ok: false,
      status: 0,
      bodyText: '',
      message: '云同步请求地址必须以 https:// 或 http:// 开头。',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(cleanUrl);
    if (
      (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') ||
      !parsedUrl.hostname
    ) {
      return {
        ok: false,
        status: 0,
        bodyText: '',
        message: '云同步请求地址格式不合法，请检查完整 URL。',
      };
    }
  } catch {
    return {
      ok: false,
      status: 0,
      bodyText: '',
      message: '云同步请求地址格式不合法，请检查完整 URL。',
    };
  }

  const normalizedMethod = String(req.method ?? '')
    .trim()
    .toUpperCase() as CloudSyncHttpRequest['method'];
  if (!CLOUD_SYNC_ALLOWED_METHODS.has(normalizedMethod)) {
    return {
      ok: false,
      status: 0,
      bodyText: '',
      message: `不支持的云同步 HTTP 方法（${String(req.method ?? '')}），仅允许 GET / PUT / POST / PATCH / MKCOL。`,
    };
  }

  const canAttachBody =
    (normalizedMethod === 'PUT' ||
      normalizedMethod === 'POST' ||
      normalizedMethod === 'PATCH') &&
    typeof req.body === 'string';

  const controller = new AbortController();
  const timeoutTimer = setTimeout(() => {
    controller.abort();
  }, CLOUD_SYNC_TIMEOUT_MS);

  try {
    const response = await fetch(parsedUrl.toString(), {
      method: normalizedMethod,
      headers: sanitizeCloudSyncHeaders(req.headers),
      ...(canAttachBody ? { body: req.body } : {}),
      signal: controller.signal,
    });

    const capped = await readResponseTextWithCap(
      response,
      CLOUD_SYNC_MAX_RESPONSE_BYTES
    );
    if (!capped.ok) {
      return {
        ok: false,
        status: response.status,
        bodyText: '',
        message: capped.message,
      };
    }

    if (!response.ok) {
      const detail = extractCloudSyncErrorDetail(capped.text);
      const statusPart = `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`;
      return {
        ok: false,
        status: response.status,
        bodyText: capped.text,
        message: detail ? `${statusPart}：${detail}` : statusPart,
      };
    }

    return {
      ok: true,
      status: response.status,
      bodyText: capped.text,
      message: `请求成功（HTTP ${response.status}）`,
    };
  } catch (error) {
    if (isAbortLikeError(error)) {
      return {
        ok: false,
        status: 0,
        bodyText: '',
        message: '云同步请求超时（超过 20 秒），请检查网络连接或服务端地址。',
      };
    }
    const baseMessage = error instanceof Error ? error.message : String(error);
    const causeObj =
      error instanceof Error && 'cause' in error
        ? (error as Error & { cause?: unknown }).cause
        : undefined;
    const causeMessage =
      causeObj instanceof Error
        ? causeObj.message
        : typeof causeObj === 'string'
          ? causeObj
          : '';
    const detail =
      causeMessage && !baseMessage.includes(causeMessage)
        ? `${baseMessage} (${causeMessage})`
        : baseMessage;
    return {
      ok: false,
      status: 0,
      bodyText: '',
      message: `云同步网络请求失败：${detail}`,
    };
  } finally {
    clearTimeout(timeoutTimer);
  }
}
