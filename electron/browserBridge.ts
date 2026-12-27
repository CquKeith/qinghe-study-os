// ============================================================================
// 青禾学律 · QingHe StudyOS — Strict 127.0.0.1 Loopback Browser Companion Bridge
// ============================================================================
// Security invariants:
// 1. Strictly binds to 127.0.0.1 ONLY (default port 47821, ephemeral fallback 0
//    if busy) — NEVER 0.0.0.0 or any LAN interface.
// 2. Persistent & regenerable 32-hex crypto token verified exclusively via
//    crypto.timingSafeEqual on X-QingHe-Token header (401 on missing/mismatch).
// 3. Strict CORS allowing ONLY chrome-extension:// and edge-extension:// origins;
//    explicit non-extension Origin headers are rejected with 403.
// 4. POST /api/capture-note enforces an 8 MB body ceiling (413) and validates
//    optional screenshot dataUrls against JPEG/PNG/WebP magic bytes (400).
// ============================================================================

import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import path from 'node:path';
import type {
  BrowserBridgeFocusState,
  BrowserBridgeStatus,
  BrowserNoteCapturePayload,
} from '../src/types/index';

export const BROWSER_BRIDGE_HOST = '127.0.0.1';
export const BROWSER_BRIDGE_DEFAULT_PORT = 47821;
export const BROWSER_BRIDGE_MAX_BODY_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_SCREENSHOT_BINARY_BYTES = 6 * 1024 * 1024; // 6 MB decoded binary ceiling
const EXTENSION_HEARTBEAT_TTL_MS = 90 * 1000; // 90 seconds active extension window
const TOKEN_HEX_RE = /^[a-f0-9]{32}$/i;
const ALLOWED_EXTENSION_ORIGIN_RE = /^(?:chrome-extension|edge-extension):\/\/[a-z0-9_-]+$/i;
const SCREENSHOT_DATA_URL_RE = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i;

export interface BrowserBridgeManagerOptions {
  preferredPort?: number;
  tokenFilePath?: string;
  appVersion?: string;
  onNoteCaptured?: (payload: BrowserNoteCapturePayload) => void;
}

export interface BrowserBridgeStartOptions {
  preferredPort?: number;
  tokenFilePath?: string;
  appVersion?: string;
}

function generateBridgeToken(): string {
  return crypto.randomBytes(16).toString('hex'); // 32 lowercase hex characters
}

function tokensMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isAllowedExtensionOrigin(origin: string): boolean {
  return ALLOWED_EXTENSION_ORIGIN_RE.test(origin.trim());
}

type SupportedScreenshotMime = 'image/jpeg' | 'image/png' | 'image/webp';

function detectScreenshotMagicMime(buf: Buffer): SupportedScreenshotMime | null {
  if (!Buffer.isBuffer(buf) || buf.length < 3) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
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
  // WebP: RIFF .... WEBP
  if (
    buf.length >= 12 &&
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

export function validateScreenshotDataUrl(
  raw: unknown
): { ok: true; value?: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: undefined };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: '截图字段格式无效，必须为 Data URL 字符串。' };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: undefined };
  }

  const match = trimmed.match(SCREENSHOT_DATA_URL_RE);
  if (!match) {
    return {
      ok: false,
      error: '仅支持 JPEG / PNG / WebP 格式的 Base64 截图 Data URL。',
    };
  }

  const declaredMime = match[1].toLowerCase() as SupportedScreenshotMime;
  const base64Body = match[2].replace(/\s+/g, '');
  if (!base64Body) {
    return { ok: false, error: '截图内容为空。' };
  }

  const decoded = Buffer.from(base64Body, 'base64');
  if (decoded.length === 0) {
    return { ok: false, error: '截图 Base64 解码结果为空。' };
  }
  if (decoded.length > MAX_SCREENSHOT_BINARY_BYTES) {
    return { ok: false, error: '截图体积超过 6 MB 安全上限。' };
  }

  const magicMime = detectScreenshotMagicMime(decoded);
  if (!magicMime || magicMime !== declaredMime) {
    return {
      ok: false,
      error: '截图魔数校验未通过，仅允许合法的 JPEG / PNG / WebP 图像。',
    };
  }

  return { ok: true, value: `data:${magicMime};base64,${base64Body}` };
}

function formatVideoTimestampLabel(seconds: number): string {
  const safeSec = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function sanitizeSourceUrl(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: '来源链接格式无效。' };
  }
  const trimmed = raw.trim().slice(0, 2048);
  if (!trimmed) {
    return { ok: true, value: '' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: '来源链接仅支持 http:// 或 https:// 协议。' };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: '来源链接 URL 解析失败。' };
  }
}

function sanitizeStringArray(input: unknown, maxItems = 128, maxLen = 120): string[] {
  if (!Array.isArray(input)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of input) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim().slice(0, maxLen);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
    if (result.length >= maxItems) break;
  }
  return result;
}

export class BrowserBridgeManager {
  private server: http.Server | null = null;
  private sockets = new Set<Socket>();
  private running = false;
  private port = 0;
  private preferredPort: number;
  private tokenFilePath: string | null;
  private appVersion: string;
  private token: string;
  private tokenLoadedFromDisk = false;
  private capturedNotesCount = 0;
  private extensionHeartbeats = new Map<string, number>();
  private onNoteCaptured?: (payload: BrowserNoteCapturePayload) => void;

  private focusState: BrowserBridgeFocusState & { updatedAt: string } = {
    active: false,
    remainingSeconds: 0,
    taskTitle: '',
    blacklistDomains: [],
    studyTitleWhitelist: [],
    updatedAt: new Date().toISOString(),
  };

  constructor(options?: BrowserBridgeManagerOptions) {
    this.preferredPort =
      typeof options?.preferredPort === 'number' && options.preferredPort >= 0
        ? Math.floor(options.preferredPort)
        : BROWSER_BRIDGE_DEFAULT_PORT;
    this.tokenFilePath = options?.tokenFilePath?.trim() || null;
    this.appVersion = options?.appVersion?.trim() || '3.1.0';
    this.onNoteCaptured = options?.onNoteCaptured;
    this.token = generateBridgeToken();
  }

  private async ensurePersistentToken(): Promise<void> {
    if (!this.tokenFilePath || this.tokenLoadedFromDisk) return;
    this.tokenLoadedFromDisk = true;

    try {
      const raw = await fs.readFile(this.tokenFilePath, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed === 'object' &&
        typeof (parsed as { token?: unknown }).token === 'string' &&
        TOKEN_HEX_RE.test((parsed as { token: string }).token)
      ) {
        this.token = (parsed as { token: string }).token.toLowerCase();
        return;
      }
    } catch {
      // Missing or malformed token file -> persist freshly generated token
    }

    await this.persistTokenToDisk();
  }

  private async persistTokenToDisk(): Promise<void> {
    if (!this.tokenFilePath) return;
    try {
      const dir = path.dirname(this.tokenFilePath);
      await fs.mkdir(dir, { recursive: true });
      const tmpPath = `${this.tokenFilePath}.tmp`;
      const content = JSON.stringify(
        {
          token: this.token,
          updatedAt: new Date().toISOString(),
        },
        null,
        2
      );
      await fs.writeFile(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
      await fs.rename(tmpPath, this.tokenFilePath);
    } catch {
      // Non-fatal: keep operating with in-memory token if disk write fails
    }
  }

  private pruneAndCountActiveExtensions(): number {
    const now = Date.now();
    for (const [clientKey, lastSeen] of this.extensionHeartbeats.entries()) {
      if (now - lastSeen > EXTENSION_HEARTBEAT_TTL_MS) {
        this.extensionHeartbeats.delete(clientKey);
      }
    }
    return this.extensionHeartbeats.size;
  }

  private recordExtensionActivity(req: IncomingMessage): void {
    const clientHeader =
      typeof req.headers['x-qinghe-client-id'] === 'string'
        ? req.headers['x-qinghe-client-id'].trim().slice(0, 64)
        : '';
    const originHeader =
      typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const key = clientHeader || originHeader || 'loopback-client';
    this.extensionHeartbeats.set(key, Date.now());
  }

  public getStatus(): BrowserBridgeStatus {
    return {
      running: this.running,
      port: this.running ? this.port : 0,
      baseUrl: this.running && this.port > 0 ? `http://${BROWSER_BRIDGE_HOST}:${this.port}` : '',
      token: this.token,
      connectedExtensions: this.pruneAndCountActiveExtensions(),
      capturedNotesCount: this.capturedNotesCount,
      isDesktopLive: true,
    };
  }

  public async start(options?: BrowserBridgeStartOptions): Promise<BrowserBridgeStatus> {
    if (options?.tokenFilePath && options.tokenFilePath !== this.tokenFilePath) {
      this.tokenFilePath = options.tokenFilePath.trim();
      this.tokenLoadedFromDisk = false;
    }
    if (options?.appVersion?.trim()) {
      this.appVersion = options.appVersion.trim();
    }
    if (typeof options?.preferredPort === 'number' && options.preferredPort >= 0) {
      this.preferredPort = Math.floor(options.preferredPort);
    }

    await this.ensurePersistentToken();

    if (this.running && this.server && this.port > 0) {
      return this.getStatus();
    }

    await this.stop();

    const listenOnLoopback = async (targetPort: number): Promise<number> => {
      const server = http.createServer((req, res) => {
        this.handleHttpRequest(req, res);
      });
      const sockets = new Set<Socket>();
      server.on('connection', (socket: Socket) => {
        sockets.add(socket);
        socket.on('close', () => {
          sockets.delete(socket);
        });
      });

      try {
        const boundPort = await new Promise<number>((resolve, reject) => {
          const onError = (err: Error) => {
            server.removeListener('listening', onListening);
            reject(err);
          };
          const onListening = () => {
            server.removeListener('error', onError);
            const addr = server.address() as AddressInfo | null;
            if (
              !addr ||
              typeof addr.port !== 'number' ||
              addr.port <= 0 ||
              addr.address !== BROWSER_BRIDGE_HOST
            ) {
              reject(new Error('无法在 127.0.0.1 绑定回环监听端口。'));
              return;
            }
            resolve(addr.port);
          };

          server.once('error', onError);
          server.once('listening', onListening);
          // STRICTLY 127.0.0.1 ONLY — NEVER 0.0.0.0
          server.listen(targetPort, BROWSER_BRIDGE_HOST);
        });

        this.server = server;
        this.sockets = sockets;
        this.port = boundPort;
        this.running = true;
        return boundPort;
      } catch (err) {
        try {
          server.close();
        } catch {
          // Ignore close error on failed bind
        }
        for (const s of sockets) {
          try {
            s.destroy();
          } catch {
            // Ignore destroy error
          }
        }
        sockets.clear();
        throw err;
      }
    };

    try {
      await listenOnLoopback(this.preferredPort);
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (this.preferredPort !== 0 && (code === 'EADDRINUSE' || code === 'EACCES')) {
        // Fallback to ephemeral loopback port 0 on 127.0.0.1
        await listenOnLoopback(0);
      } else {
        this.running = false;
        this.port = 0;
      }
    }

    return this.getStatus();
  }

  public async regenerateToken(): Promise<BrowserBridgeStatus> {
    this.token = generateBridgeToken();
    this.extensionHeartbeats.clear();
    await this.persistTokenToDisk();
    if (!this.running) {
      return this.start();
    }
    return this.getStatus();
  }

  public syncFocusState(payload: BrowserBridgeFocusState): { ok: boolean } {
    const active = Boolean(payload?.active);
    const remainingSeconds =
      typeof payload?.remainingSeconds === 'number' &&
      Number.isFinite(payload.remainingSeconds)
        ? Math.max(0, Math.floor(payload.remainingSeconds))
        : 0;
    const taskTitle =
      typeof payload?.taskTitle === 'string'
        ? payload.taskTitle.trim().slice(0, 160)
        : '';
    const blacklistDomains = sanitizeStringArray(payload?.blacklistDomains, 128, 120);
    const studyTitleWhitelist = sanitizeStringArray(payload?.studyTitleWhitelist, 128, 80);

    this.focusState = {
      active,
      remainingSeconds,
      taskTitle,
      blacklistDomains,
      studyTitleWhitelist,
      updatedAt: new Date().toISOString(),
    };

    return { ok: true };
  }

  public async stop(): Promise<{ ok: boolean }> {
    const server = this.server;
    this.server = null;
    this.running = false;
    this.port = 0;

    for (const socket of this.sockets) {
      try {
        socket.destroy();
      } catch {
        // Ignore socket destroy error
      }
    }
    this.sockets.clear();

    if (!server) {
      return { ok: true };
    }

    await new Promise<void>((resolve) => {
      try {
        if (typeof server.closeAllConnections === 'function') {
          server.closeAllConnections();
        }
        server.close(() => resolve());
      } catch {
        resolve();
      }
    });

    return { ok: true };
  }

  public stopSync(): void {
    const server = this.server;
    this.server = null;
    this.running = false;
    this.port = 0;

    for (const socket of this.sockets) {
      try {
        socket.destroy();
      } catch {
        // Ignore socket destroy error
      }
    }
    this.sockets.clear();

    if (server) {
      try {
        if (typeof server.closeAllConnections === 'function') {
          server.closeAllConnections();
        }
        server.close();
      } catch {
        // Ignore sync close error
      }
    }
  }

  // Also clean up token file reference if needed (not deleting persisted token on normal quit)
  public hasTokenFileOnDisk(): boolean {
    return Boolean(this.tokenFilePath && fsSync.existsSync(this.tokenFilePath));
  }

  private setSecurityHeaders(res: ServerResponse, allowedOrigin: string | null): void {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, X-QingHe-Token, X-QingHe-Client-Id'
      );
      res.setHeader('Access-Control-Max-Age', '600');
    }
  }

  private sendJson(
    res: ServerResponse,
    statusCode: number,
    payload: Record<string, unknown>,
    allowedOrigin: string | null
  ): void {
    if (res.writableEnded || res.destroyed) return;
    this.setSecurityHeaders(res, allowedOrigin);
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(payload));
  }

  private verifyRequestToken(req: IncomingMessage): boolean {
    const headerVal = req.headers['x-qinghe-token'];
    const provided =
      typeof headerVal === 'string'
        ? headerVal.trim()
        : Array.isArray(headerVal)
          ? String(headerVal[0] ?? '').trim()
          : '';
    return tokensMatch(provided, this.token);
  }

  private handleHttpRequest(req: IncomingMessage, res: ServerResponse): void {
    // Reject any non-loopback remote address as defense-in-depth
    const remoteAddress = req.socket?.remoteAddress || '';
    if (
      remoteAddress &&
      remoteAddress !== '127.0.0.1' &&
      remoteAddress !== '::1' &&
      remoteAddress !== '::ffff:127.0.0.1'
    ) {
      this.sendJson(res, 403, { ok: false, error: '仅允许本机回环访问。' }, null);
      return;
    }

    const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    let allowedOrigin: string | null = null;
    if (rawOrigin) {
      if (!isAllowedExtensionOrigin(rawOrigin)) {
        this.sendJson(
          res,
          403,
          {
            ok: false,
            error: '跨域来源被拒绝：仅允许 chrome-extension:// 与 edge-extension:// 伴侣扩展访问。',
          },
          null
        );
        return;
      }
      allowedOrigin = rawOrigin;
    }

    const method = (req.method || 'GET').toUpperCase();

    if (method === 'OPTIONS') {
      this.setSecurityHeaders(res, allowedOrigin);
      res.statusCode = 204;
      res.end();
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(req.url || '/', `http://${BROWSER_BRIDGE_HOST}`);
    } catch {
      this.sendJson(res, 400, { ok: false, error: '无效请求地址。' }, allowedOrigin);
      return;
    }

    const pathname = parsedUrl.pathname;

    if (method === 'GET' && pathname === '/api/health') {
      this.sendJson(
        res,
        200,
        {
          ok: true,
          app: 'QingHe StudyOS',
          version: this.appVersion,
        },
        allowedOrigin
      );
      return;
    }

    if (method === 'GET' && pathname === '/api/focus-state') {
      if (!this.verifyRequestToken(req)) {
        this.sendJson(
          res,
          401,
          { ok: false, error: '访问令牌无效或缺失（X-QingHe-Token）。' },
          allowedOrigin
        );
        return;
      }
      this.recordExtensionActivity(req);
      this.sendJson(
        res,
        200,
        {
          ok: true,
          active: this.focusState.active,
          remainingSeconds: this.focusState.remainingSeconds,
          taskTitle: this.focusState.taskTitle,
          blacklistDomains: this.focusState.blacklistDomains,
          studyTitleWhitelist: this.focusState.studyTitleWhitelist,
          updatedAt: this.focusState.updatedAt,
        },
        allowedOrigin
      );
      return;
    }

    if (method === 'POST' && pathname === '/api/capture-note') {
      if (!this.verifyRequestToken(req)) {
        this.sendJson(
          res,
          401,
          { ok: false, error: '访问令牌无效或缺失（X-QingHe-Token）。' },
          allowedOrigin
        );
        return;
      }
      this.recordExtensionActivity(req);
      this.handleCaptureNote(req, res, allowedOrigin);
      return;
    }

    this.sendJson(res, 404, { ok: false, error: '未找到对应桥接接口。' }, allowedOrigin);
  }

  private handleCaptureNote(
    req: IncomingMessage,
    res: ServerResponse,
    allowedOrigin: string | null
  ): void {
    const contentLengthHeader = req.headers['content-length'];
    if (contentLengthHeader) {
      const declaredLen = Number(contentLengthHeader);
      if (Number.isFinite(declaredLen) && declaredLen > BROWSER_BRIDGE_MAX_BODY_BYTES) {
        this.sendJson(
          res,
          413,
          { ok: false, error: '请求体超过 8 MB 安全上限，已拒绝接收。' },
          allowedOrigin
        );
        req.resume();
        return;
      }
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk: Buffer | string) => {
      if (aborted) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > BROWSER_BRIDGE_MAX_BODY_BYTES) {
        aborted = true;
        chunks.length = 0;
        this.sendJson(
          res,
          413,
          { ok: false, error: '请求体超过 8 MB 安全上限，已拒绝接收。' },
          allowedOrigin
        );
        // Discard in-flight chunks so the client can receive the 413 before the socket closes.
        // Bound the drain even if the sender never ends its stream.
        const deadline = setTimeout(() => req.destroy(), 1000);
        req.once('close', () => clearTimeout(deadline));
        return;
      }
      chunks.push(buf);
    });

    req.on('error', () => {
      if (aborted) return;
      aborted = true;
      this.sendJson(res, 400, { ok: false, error: '读取请求体失败。' }, allowedOrigin);
    });

    req.on('end', () => {
      if (aborted) return;

      const rawText = Buffer.concat(chunks, totalBytes).toString('utf8').trim();
      if (!rawText) {
        this.sendJson(res, 400, { ok: false, error: '请求体不能为空。' }, allowedOrigin);
        return;
      }

      let body: Record<string, unknown>;
      try {
        const parsed: unknown = JSON.parse(rawText);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          this.sendJson(res, 400, { ok: false, error: '请求体必须为 JSON 对象。' }, allowedOrigin);
          return;
        }
        body = parsed as Record<string, unknown>;
      } catch {
        this.sendJson(res, 400, { ok: false, error: 'JSON 解析失败。' }, allowedOrigin);
        return;
      }

      const title =
        typeof body.title === 'string' ? body.title.trim().slice(0, 240) : '';
      const noteText =
        typeof body.noteText === 'string' ? body.noteText.trim().slice(0, 20_000) : '';

      const urlCheck = sanitizeSourceUrl(body.sourceUrl);
      if (!urlCheck.ok) {
        this.sendJson(res, 400, { ok: false, error: urlCheck.error }, allowedOrigin);
        return;
      }

      const screenshotCheck = validateScreenshotDataUrl(body.screenshotDataUrl);
      if (!screenshotCheck.ok) {
        this.sendJson(res, 400, { ok: false, error: screenshotCheck.error }, allowedOrigin);
        return;
      }

      if (!title && !noteText && !screenshotCheck.value) {
        this.sendJson(
          res,
          400,
          { ok: false, error: '标题、笔记正文或截图至少需提供一项。' },
          allowedOrigin
        );
        return;
      }

      let videoTimestampSec: number | undefined;
      if (
        typeof body.videoTimestampSec === 'number' &&
        Number.isFinite(body.videoTimestampSec) &&
        body.videoTimestampSec >= 0
      ) {
        videoTimestampSec = Math.floor(body.videoTimestampSec);
      }

      let videoTimestampLabel: string | undefined;
      if (typeof body.videoTimestampLabel === 'string' && body.videoTimestampLabel.trim()) {
        videoTimestampLabel = body.videoTimestampLabel.trim().slice(0, 32);
      } else if (videoTimestampSec !== undefined) {
        videoTimestampLabel = formatVideoTimestampLabel(videoTimestampSec);
      }

      const courseId =
        typeof body.courseId === 'string' && body.courseId.trim()
          ? body.courseId.trim().slice(0, 80)
          : undefined;
      const nodeId =
        typeof body.nodeId === 'string' && body.nodeId.trim()
          ? body.nodeId.trim().slice(0, 80)
          : undefined;

      const capturedAt = new Date().toISOString();
      const id = `bn-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

      const payload: BrowserNoteCapturePayload = {
        id,
        title: title || '网页学习摘录',
        sourceUrl: urlCheck.value,
        ...(videoTimestampSec !== undefined ? { videoTimestampSec } : {}),
        ...(videoTimestampLabel ? { videoTimestampLabel } : {}),
        ...(courseId ? { courseId } : {}),
        ...(nodeId ? { nodeId } : {}),
        noteText,
        ...(screenshotCheck.value ? { screenshotDataUrl: screenshotCheck.value } : {}),
        capturedAt,
      };

      this.capturedNotesCount += 1;

      try {
        this.onNoteCaptured?.(payload);
      } catch {
        // Keep bridge resilient even if renderer listener throws
      }

      this.sendJson(
        res,
        200,
        {
          ok: true,
          id: payload.id,
          capturedAt: payload.capturedAt,
        },
        allowedOrigin
      );
    });
  }
}
