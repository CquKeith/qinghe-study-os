import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import os from 'node:os';

const VIRTUAL_IFACE_RE =
  /^(lo|utun|tun|tap|awdl|llw|anpi|bridge|docker|br-|veth|vmnet|vbox|virbr|tailscale|zt|ham|wsl|vethernet)|virtual|vmware|virtualbox|hyper-v|docker|loopback|tailscale|zerotier/i;
const PREFERRED_IFACE_RE = /^(en0|en1|wlan|wi-fi|wifi|eth0|ethernet)|无线|以太网/i;

function privateIpv4Tier(address: string): number {
  const parts = address.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return 0;
  }
  const [a, b] = parts;
  // Skip loopback (127.0.0.0/8), link-local (169.254.0.0/16), and 0.0.0.0/8
  if (a === 127 || a === 0 || (a === 169 && b === 254)) {
    return 0;
  }
  if (a === 192 && b === 168) return 3;
  if (a === 10) return 2;
  if (a === 172 && b >= 16 && b <= 31) return 1;
  return 0;
}

export function pickBestLanIpv4(): string {
  const interfaces = os.networkInterfaces();
  let bestAddress = '';
  let bestScore = -1;

  for (const [ifaceName, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    const isVirtual = VIRTUAL_IFACE_RE.test(ifaceName);
    const isPreferred = PREFERRED_IFACE_RE.test(ifaceName);

    for (const entry of entries) {
      const family = String(entry.family);
      if (family !== 'IPv4' && family !== '4') continue;
      if (entry.internal) continue;

      const tier = privateIpv4Tier(entry.address);
      if (tier === 0) continue;

      let score = tier * 100;
      if (!isVirtual) score += 50;
      if (isPreferred) score += 20;

      if (score > bestScore) {
        bestScore = score;
        bestAddress = entry.address;
      }
    }
  }

  return bestAddress || '127.0.0.1';
}

export type SupportedLanSnapMime = 'image/jpeg' | 'image/png' | 'image/webp';

export function detectImageMimeFromMagicBytes(
  buf: Buffer
): SupportedLanSnapMime | null {
  if (!Buffer.isBuffer(buf) || buf.length < 12) {
    // Allow tiny valid JPEG/PNG only if header length suffices
    if (
      Buffer.isBuffer(buf) &&
      buf.length >= 3 &&
      buf[0] === 0xff &&
      buf[1] === 0xd8 &&
      buf[2] === 0xff
    ) {
      return 'image/jpeg';
    }
    if (
      Buffer.isBuffer(buf) &&
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      return 'image/png';
    }
    return null;
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF .... WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export function mimeToExt(mime: SupportedLanSnapMime): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

export function sanitizeFileName(raw: string | undefined, mime: SupportedLanSnapMime): string {
  const fallback = `lan-snap-${Date.now()}.${mimeToExt(mime)}`;
  if (!raw) return fallback;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const cleaned = decoded
    .replace(/[\r\n\0\\/:*?"<>|]/g, '_')
    .trim()
    .slice(0, 96);
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return fallback;
  }
  return cleaned;
}

export function tokensMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function extractRequestToken(req: IncomingMessage, parsedUrl: URL): string {
  const fromQuery =
    parsedUrl.searchParams.get('t') || parsedUrl.searchParams.get('token') || '';
  if (fromQuery.trim()) {
    return fromQuery.trim();
  }
  const xLanToken = req.headers['x-lan-token'];
  if (typeof xLanToken === 'string' && xLanToken.trim()) {
    return xLanToken.trim();
  }
  const auth = req.headers.authorization;
  if (typeof auth === 'string') {
    const match = auth.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]?.trim()) {
      return match[1].trim();
    }
  }
  return '';
}

export function extractMultipartFile(
  rawBody: Buffer,
  contentType: string
): { fileBuffer: Buffer; fileName?: string } | null {
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  const boundary = match?.[1] || match?.[2];
  if (!boundary) return null;

  const delim = Buffer.from(`--${boundary}`, 'utf8');
  const headerSep = Buffer.from('\r\n\r\n', 'utf8');
  let pos = rawBody.indexOf(delim);
  if (pos < 0) return null;

  while (pos >= 0) {
    const partStart = pos + delim.length;
    if (
      rawBody[partStart] === 0x2d &&
      rawBody[partStart + 1] === 0x2d
    ) {
      break; // closing boundary --
    }
    const contentStart =
      rawBody[partStart] === 0x0d && rawBody[partStart + 1] === 0x0a
        ? partStart + 2
        : partStart;
    const nextBoundary = rawBody.indexOf(delim, contentStart);
    if (nextBoundary < 0) break;

    const headerEnd = rawBody.indexOf(headerSep, contentStart);
    if (headerEnd >= 0 && headerEnd < nextBoundary) {
      const headersText = rawBody
        .subarray(contentStart, headerEnd)
        .toString('utf8');
      const bodyStart = headerEnd + 4;
      let bodyEnd = nextBoundary;
      if (
        bodyEnd >= bodyStart + 2 &&
        rawBody[bodyEnd - 2] === 0x0d &&
        rawBody[bodyEnd - 1] === 0x0a
      ) {
        bodyEnd -= 2;
      }
      const fileBuffer = rawBody.subarray(bodyStart, bodyEnd);
      const nameMatch = headersText.match(/filename="([^"]+)"/i);
      if (fileBuffer.length > 0 && (nameMatch || /image\//i.test(headersText))) {
        return {
          fileBuffer,
          fileName: nameMatch?.[1],
        };
      }
    }

    pos = nextBoundary;
  }

  return null;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface ReadRequestBodyOptions {
  maxBytes: number;
  oversizeMessage: string;
  streamErrorMessage: string;
}

export type ReadRequestBodyResult =
  | { ok: true; buffer: Buffer }
  | { ok: false; statusCode: 400 | 413; error: string };

export function readRequestBodyWithCap(
  req: IncomingMessage,
  options: ReadRequestBodyOptions
): Promise<ReadRequestBodyResult> {
  return new Promise((resolve) => {
    const contentLengthHeader = req.headers['content-length'];
    if (contentLengthHeader) {
      const declaredLen = Number(contentLengthHeader);
      if (Number.isFinite(declaredLen) && declaredLen > options.maxBytes) {
        req.resume();
        resolve({
          ok: false,
          statusCode: 413,
          error: options.oversizeMessage,
        });
        return;
      }
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk: Buffer | string) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > options.maxBytes) {
        settled = true;
        req.destroy();
        resolve({
          ok: false,
          statusCode: 413,
          error: options.oversizeMessage,
        });
        return;
      }
      chunks.push(buf);
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      resolve({
        ok: false,
        statusCode: 400,
        error: options.streamErrorMessage,
      });
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve({
        ok: true,
        buffer: Buffer.concat(chunks, totalBytes),
      });
    });
  });
}

export type ParseJsonAuthResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; statusCode: 400 | 401 | 403; error: string };

export function parseJsonBodyWithAuth(
  buffer: Buffer,
  options: {
    tokenAlreadyVerified: boolean;
    expectedToken: string;
    invalidTokenStatus: 401 | 403;
    invalidTokenError: string;
  }
): ParseJsonAuthResult {
  const rawText = buffer.toString('utf8').trim();
  let parsed: unknown;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    if (!options.tokenAlreadyVerified) {
      return { ok: false, statusCode: 401, error: '缺少访问令牌。' };
    }
    return { ok: false, statusCode: 400, error: '请求体必须为合法 JSON 对象。' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    if (!options.tokenAlreadyVerified) {
      return { ok: false, statusCode: 401, error: '缺少访问令牌。' };
    }
    return { ok: false, statusCode: 400, error: '请求体必须为 JSON 对象。' };
  }

  const bodyObj = parsed as Record<string, unknown>;
  if (!options.tokenAlreadyVerified) {
    const bodyToken = typeof bodyObj.token === 'string' ? bodyObj.token.trim() : '';
    if (!bodyToken) {
      return { ok: false, statusCode: 401, error: options.invalidTokenStatus === 401 ? options.invalidTokenError : '缺少访问令牌。' };
    }
    if (!tokensMatch(bodyToken, options.expectedToken)) {
      return {
        ok: false,
        statusCode: options.invalidTokenStatus,
        error: options.invalidTokenError,
      };
    }
  }

  return { ok: true, body: bodyObj };
}

export type ValidatedUploadedImageResult =
  | {
      ok: true;
      fileName: string;
      mimeType: SupportedLanSnapMime;
      sizeBytes: number;
      imageDataUrl: string;
    }
  | { ok: false; error: string };

export function extractValidatedUploadedImage(
  rawBuffer: Buffer,
  contentType: string,
  headerFileName: string | undefined
): ValidatedUploadedImageResult {
  if (rawBuffer.length === 0) {
    return { ok: false, error: '上传内容为空，请选择有效图片。' };
  }

  let imageBuffer: Buffer = rawBuffer;
  let resolvedFileName = headerFileName;

  if (/^multipart\/form-data\b/i.test(contentType)) {
    const extracted = extractMultipartFile(rawBuffer, contentType);
    if (!extracted) {
      return { ok: false, error: '无法解析表单中的图片文件，请重试。' };
    }
    imageBuffer = extracted.fileBuffer;
    if (!resolvedFileName && extracted.fileName) {
      resolvedFileName = extracted.fileName;
    }
  }

  const detectedMime = detectImageMimeFromMagicBytes(imageBuffer);
  if (!detectedMime) {
    return {
      ok: false,
      error: '仅支持 JPEG / PNG / WebP 格式图片（魔数校验未通过）。',
    };
  }

  return {
    ok: true,
    fileName: sanitizeFileName(resolvedFileName, detectedMime),
    mimeType: detectedMime,
    sizeBytes: imageBuffer.length,
    imageDataUrl: `data:${detectedMime};base64,${imageBuffer.toString('base64')}`,
  };
}
