// ============================================================================
// 青禾学律 · QingHe StudyOS — Zero-Dependency LAN Phone-Snap Bridge & QR Engine
// ============================================================================
// Orchestrates the ephemeral local-LAN HTTP bridge (0.0.0.0:0) with 24-hex
// crypto token, timingSafeEqual auth, 15-min auto-expiry, strict payload caps,
// magic-byte image validation (JPEG/PNG/WebP), and 4-in-1 mobile companion API.
// Pure QR encoding, security/parsing, payload sanitizers, and mobile HTML live
// in modular zero-cycle sub-modules under `electron/lan/`.
// ============================================================================

import crypto from 'node:crypto';
import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import type {
  LanCompanionSnapshot,
  LanCompanionSyncBatchEvent,
  LanFsrsDueSnapshot,
  LanFsrsReviewedEvent,
  LanSnapPhotoPayload,
  LanSnapSessionInfo,
  LanSnapTargetKind,
} from '../src/types/index';
import {
  LAN_COMPANION_MAX_SYNC_BYTES,
  LAN_FSRS_MAX_SYNC_BYTES,
  LAN_SNAP_DEFAULT_TTL_MS,
  LAN_SNAP_MAX_UPLOAD_BYTES,
  applyCompanionMutationsToSnapshot,
  applyFsrsReviewsToSnapshot,
  createEmptyCompanionSnapshot,
  createEmptyFsrsSnapshot,
  dedupeCompanionMutations,
  dedupeFsrsReviews,
  parseAndValidateCompanionMutations,
  parseAndValidateFsrsSyncReviews,
  sanitizeLanCompanionSnapshot,
  sanitizeLanFsrsSnapshot,
} from './lan/companionPayloads';
import {
  extractRequestToken,
  extractValidatedUploadedImage,
  parseJsonBodyWithAuth,
  pickBestLanIpv4,
  readRequestBodyWithCap,
  tokensMatch,
} from './lan/lanSecurity';
import {
  buildMobileSnapHtml,
  type MobileCompanionTab,
} from './lan/mobileCompanionHtml';
import { generateQrSvg } from './lan/qrEncoder';

export {
  LAN_COMPANION_MAX_AUDIO_ITEMS,
  LAN_COMPANION_MAX_BATCH_MUTATIONS,
  LAN_COMPANION_MAX_MISTAKES,
  LAN_COMPANION_MAX_SYNC_BYTES,
  LAN_COMPANION_MAX_TASKS,
  LAN_FSRS_MAX_BATCH_REVIEWS,
  LAN_FSRS_MAX_DUE_CARDS,
  LAN_FSRS_MAX_SYNC_BYTES,
  LAN_SNAP_DEFAULT_TTL_MS,
  LAN_SNAP_MAX_UPLOAD_BYTES,
} from './lan/companionPayloads';
export {
  detectImageMimeFromMagicBytes,
  pickBestLanIpv4,
  type SupportedLanSnapMime,
} from './lan/lanSecurity';
export {
  encodeQrMatrixM,
  generateQrSvg,
  type QrMatrixResult,
} from './lan/qrEncoder';

export interface LanSnapBridgeManagerOptions {
  onPhotoReceived?: (payload: LanSnapPhotoPayload) => void;
  onFsrsReviewed?: (payload: LanFsrsReviewedEvent) => void;
  onCompanionMutation?: (payload: LanCompanionSyncBatchEvent) => void;
  sessionTtlMs?: number;
  maxUploadBytes?: number;
}

interface ActiveLanSnapRuntime {
  info: LanSnapSessionInfo;
  server: http.Server;
  sockets: Set<Socket>;
  expiryTimer: ReturnType<typeof setTimeout>;
  expiresAtMs: number;
}

export class LanSnapBridgeManager {
  private readonly onPhotoReceived?: (payload: LanSnapPhotoPayload) => void;
  private readonly onFsrsReviewed?: (payload: LanFsrsReviewedEvent) => void;
  private readonly onCompanionMutation?: (
    payload: LanCompanionSyncBatchEvent
  ) => void;
  private readonly sessionTtlMs: number;
  private readonly maxUploadBytes: number;
  private active: ActiveLanSnapRuntime | null = null;
  private fsrsSnapshot: LanFsrsDueSnapshot = createEmptyFsrsSnapshot();
  private readonly processedReviewIds = new Set<string>();
  private companionSnapshot: LanCompanionSnapshot = createEmptyCompanionSnapshot();
  private readonly processedCompanionMutationIds = new Set<string>();

  constructor(
    optionsOrCallback?:
      | LanSnapBridgeManagerOptions
      | ((payload: LanSnapPhotoPayload) => void)
  ) {
    if (typeof optionsOrCallback === 'function') {
      this.onPhotoReceived = optionsOrCallback;
      this.sessionTtlMs = LAN_SNAP_DEFAULT_TTL_MS;
      this.maxUploadBytes = LAN_SNAP_MAX_UPLOAD_BYTES;
    } else {
      this.onPhotoReceived = optionsOrCallback?.onPhotoReceived;
      this.onFsrsReviewed = optionsOrCallback?.onFsrsReviewed;
      this.onCompanionMutation = optionsOrCallback?.onCompanionMutation;
      this.sessionTtlMs = Math.max(
        10_000,
        optionsOrCallback?.sessionTtlMs ?? LAN_SNAP_DEFAULT_TTL_MS
      );
      this.maxUploadBytes = Math.max(
        64 * 1024,
        optionsOrCallback?.maxUploadBytes ?? LAN_SNAP_MAX_UPLOAD_BYTES
      );
    }
  }

  public getActiveSession(): LanSnapSessionInfo | null {
    return this.active ? { ...this.active.info } : null;
  }

  public syncDueCards(
    snapshot: Partial<LanFsrsDueSnapshot> | null | undefined
  ): { ok: boolean; dueCount: number } {
    this.fsrsSnapshot = sanitizeLanFsrsSnapshot(snapshot);
    return { ok: true, dueCount: this.fsrsSnapshot.totalDue };
  }

  public getDueSnapshot(): LanFsrsDueSnapshot {
    return {
      ...this.fsrsSnapshot,
      cards: this.fsrsSnapshot.cards.map((c) => ({ ...c, tags: [...c.tags] })),
    };
  }

  public syncCompanionSnapshot(
    snapshot: Partial<LanCompanionSnapshot> | null | undefined
  ): { ok: boolean; dueMistakes: number; taskCount: number } {
    this.companionSnapshot = sanitizeLanCompanionSnapshot(snapshot);
    return {
      ok: true,
      dueMistakes: this.companionSnapshot.stats.dueMistakes,
      taskCount: this.companionSnapshot.tasks.length,
    };
  }

  public getCompanionSnapshot(): LanCompanionSnapshot {
    return {
      mistakes: this.companionSnapshot.mistakes.map((m) => ({ ...m })),
      tasks: this.companionSnapshot.tasks.map((t) => ({ ...t })),
      audioItems: this.companionSnapshot.audioItems.map((a) => ({
        ...a,
        tags: [...a.tags],
      })),
      stats: { ...this.companionSnapshot.stats },
      updatedAt: this.companionSnapshot.updatedAt,
    };
  }

  public async start(
    targetKind: LanSnapTargetKind
  ): Promise<{ ok: boolean; session?: LanSnapSessionInfo; error?: string }> {
    return this.startSession(targetKind);
  }

  public async startSession(
    targetKind: LanSnapTargetKind
  ): Promise<{ ok: boolean; session?: LanSnapSessionInfo; error?: string }> {
    // Always tear down any existing ephemeral bridge before opening a fresh one
    await this.stopSession();

    const safeTargetKind: LanSnapTargetKind =
      targetKind === 'scratchpad_grade' ||
      targetKind === 'fsrs_flashcards' ||
      targetKind === 'companion_hub'
        ? targetKind
        : 'paper_mistake';
    const sessionId = `lan-${crypto.randomBytes(6).toString('hex')}`;
    const token = crypto.randomBytes(12).toString('hex'); // 24-hex crypto random token
    const lanIp = pickBestLanIpv4();
    const nowMs = Date.now();
    const expiresAtMs = nowMs + this.sessionTtlMs;
    const startedAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(expiresAtMs).toISOString();

    const sockets = new Set<Socket>();
    const server = http.createServer((req, res) => {
      this.handleHttpRequest(req, res, sessionId);
    });
    server.on('connection', (socket: Socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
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
          if (!addr || typeof addr.port !== 'number' || addr.port <= 0) {
            reject(new Error('无法获取临时局域网监听端口。'));
            return;
          }
          resolve(addr.port);
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(0, '0.0.0.0');
      });

      const url = `http://${lanIp}:${boundPort}/snap?t=${token}`;
      const info: LanSnapSessionInfo = {
        sessionId,
        url,
        lanIp,
        port: boundPort,
        token,
        targetKind: safeTargetKind,
        startedAt,
        expiresAt,
        qrSvg: generateQrSvg(url),
        isDesktopLive: true,
      };

      const expiryTimer = setTimeout(() => {
        void this.stopSession(sessionId);
      }, this.sessionTtlMs);
      expiryTimer.unref();

      this.active = { info, server, sockets, expiryTimer, expiresAtMs };
      return { ok: true, session: { ...info } };
    } catch (error) {
      try {
        server.close();
      } catch {
        // Ignore close error on failed bind
      }
      for (const socket of sockets) {
        try {
          socket.destroy();
        } catch {
          // Ignore destroy error
        }
      }
      sockets.clear();
      const detail = error instanceof Error ? error.message : String(error);
      return { ok: false, error: `局域网扫码传图服务启动失败：${detail}` };
    }
  }

  public async stop(sessionId?: string): Promise<{ ok: boolean }> {
    return this.stopSession(sessionId);
  }

  public async stopSession(sessionId?: string): Promise<{ ok: boolean }> {
    const current = this.active;
    if (!current || (sessionId && current.info.sessionId !== sessionId)) {
      return { ok: true };
    }
    this.active = null;
    clearTimeout(current.expiryTimer);
    for (const socket of current.sockets) {
      try {
        socket.destroy();
      } catch {
        // Ignore socket destroy error
      }
    }
    current.sockets.clear();

    await new Promise<void>((resolve) => {
      try {
        if (typeof current.server.closeAllConnections === 'function') {
          current.server.closeAllConnections();
        }
        current.server.close(() => resolve());
      } catch {
        resolve();
      }
    });
    return { ok: true };
  }

  public stopSync(): void {
    const current = this.active;
    if (!current) return;
    this.active = null;
    clearTimeout(current.expiryTimer);
    for (const socket of current.sockets) {
      try {
        socket.destroy();
      } catch {
        // Ignore socket destroy error
      }
    }
    current.sockets.clear();
    try {
      if (typeof current.server.closeAllConnections === 'function') {
        current.server.closeAllConnections();
      }
      current.server.close();
    } catch {
      // Ignore sync close error
    }
  }

  private setSecurityHeaders(res: ServerResponse): void {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
  }

  private sendJson(
    res: ServerResponse,
    statusCode: number,
    payload: Record<string, unknown>
  ): void {
    if (res.writableEnded || res.destroyed) return;
    this.setSecurityHeaders(res);
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(payload));
  }

  private handleHttpRequest(
    req: IncomingMessage,
    res: ServerResponse,
    boundSessionId: string
  ): void {
    const current = this.active;
    if (!current || current.info.sessionId !== boundSessionId) {
      this.sendJson(res, 403, { ok: false, error: '传图会话已关闭。' });
      return;
    }

    if (Date.now() > current.expiresAtMs) {
      void this.stopSession(boundSessionId);
      this.sendJson(res, 403, {
        ok: false,
        error: '传图会话已过期，请在电脑端重新生成二维码。',
      });
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      this.sendJson(res, 400, { ok: false, error: '无效请求地址。' });
      return;
    }

    const method = (req.method || 'GET').toUpperCase();
    const pathname = parsedUrl.pathname;
    const providedToken = extractRequestToken(req, parsedUrl);

    if (pathname === '/api/fsrs/due') {
      if (!providedToken) {
        this.sendJson(res, 401, { ok: false, error: '缺少访问令牌。' });
        return;
      }
      if (!tokensMatch(providedToken, current.info.token)) {
        this.sendJson(res, 403, { ok: false, error: '访问令牌无效。' });
        return;
      }
      if (method !== 'GET') {
        this.sendJson(res, 405, { ok: false, error: '仅支持 GET 请求。' });
        return;
      }
      this.sendJson(res, 200, {
        ok: true,
        sessionId: current.info.sessionId,
        cards: this.fsrsSnapshot.cards,
        totalDue: this.fsrsSnapshot.totalDue,
        remainingDue: this.fsrsSnapshot.totalDue,
        reviewedToday: this.fsrsSnapshot.reviewedToday,
        dailyGoal: this.fsrsSnapshot.dailyGoal,
        streakDays: this.fsrsSnapshot.streakDays,
        updatedAt: this.fsrsSnapshot.updatedAt,
      });
      return;
    }

    if (pathname === '/api/fsrs/sync') {
      if (providedToken && !tokensMatch(providedToken, current.info.token)) {
        this.sendJson(res, 403, { ok: false, error: '访问令牌无效。' });
        return;
      }
      if (method !== 'POST') {
        this.sendJson(res, 405, { ok: false, error: '仅支持 POST 请求。' });
        return;
      }
      void this.handleFsrsSync(req, res, current, Boolean(providedToken));
      return;
    }

    if (pathname === '/api/companion/snapshot') {
      if (!providedToken || !tokensMatch(providedToken, current.info.token)) {
        this.sendJson(res, 401, { ok: false, error: '访问令牌无效或缺失。' });
        return;
      }
      if (method !== 'GET') {
        this.sendJson(res, 405, { ok: false, error: '仅支持 GET 请求。' });
        return;
      }
      const snap = this.getCompanionSnapshot();
      this.sendJson(res, 200, {
        ok: true,
        sessionId: current.info.sessionId,
        mistakes: snap.mistakes,
        tasks: snap.tasks,
        audioItems: snap.audioItems,
        stats: snap.stats,
        updatedAt: snap.updatedAt,
      });
      return;
    }

    if (pathname === '/api/companion/sync') {
      if (providedToken && !tokensMatch(providedToken, current.info.token)) {
        this.sendJson(res, 401, { ok: false, error: '访问令牌无效。' });
        return;
      }
      if (method !== 'POST') {
        this.sendJson(res, 405, { ok: false, error: '仅支持 POST 请求。' });
        return;
      }
      void this.handleCompanionSync(req, res, current, Boolean(providedToken));
      return;
    }

    if (!tokensMatch(providedToken, current.info.token)) {
      this.sendJson(res, 403, { ok: false, error: '访问令牌无效或缺失。' });
      return;
    }

    if (method === 'GET' && (pathname === '/snap' || pathname === '/')) {
      const requestedTab = parsedUrl.searchParams.get('tab');
      const initialTabOverride: MobileCompanionTab | undefined =
        requestedTab === 'fsrs' ||
        requestedTab === 'snap' ||
        requestedTab === 'mistakes' ||
        requestedTab === 'audio'
          ? requestedTab
          : undefined;
      this.setSecurityHeaders(res);
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src blob: data:; connect-src 'self';"
      );
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(
        buildMobileSnapHtml(
          current.info.token,
          current.info.targetKind,
          current.info.expiresAt,
          initialTabOverride
        )
      );
      return;
    }

    if (method === 'GET' && pathname === '/health') {
      this.sendJson(res, 200, {
        ok: true,
        sessionId: current.info.sessionId,
        targetKind: current.info.targetKind,
        expiresAt: current.info.expiresAt,
        dueFlashcards: this.fsrsSnapshot.cards.length,
        dueMistakes: this.companionSnapshot.stats.dueMistakes,
        todayTasks: this.companionSnapshot.tasks.length,
        audioItems: this.companionSnapshot.audioItems.length,
      });
      return;
    }

    if (method === 'POST' && pathname === '/upload') {
      void this.handleUpload(req, res, current);
      return;
    }

    this.sendJson(res, 404, { ok: false, error: '未找到对应接口。' });
  }

  private async handleFsrsSync(
    req: IncomingMessage,
    res: ServerResponse,
    runtime: ActiveLanSnapRuntime,
    tokenAlreadyVerified: boolean
  ): Promise<void> {
    const bodyResult = await readRequestBodyWithCap(req, {
      maxBytes: LAN_FSRS_MAX_SYNC_BYTES,
      oversizeMessage: '同步请求体超过 256 KB 安全上限，已拒绝接收。',
      streamErrorMessage: '接收 FSRS 同步请求体失败。',
    });
    if (!bodyResult.ok) {
      this.sendJson(res, bodyResult.statusCode, { ok: false, error: bodyResult.error });
      return;
    }
    if (!this.active || this.active.info.sessionId !== runtime.info.sessionId) {
      this.sendJson(res, 403, { ok: false, error: '同步会话已关闭。' });
      return;
    }

    const parsedAuth = parseJsonBodyWithAuth(bodyResult.buffer, {
      tokenAlreadyVerified,
      expectedToken: runtime.info.token,
      invalidTokenStatus: 403,
      invalidTokenError: '访问令牌无效。',
    });
    if (!parsedAuth.ok) {
      this.sendJson(res, parsedAuth.statusCode, { ok: false, error: parsedAuth.error });
      return;
    }

    const validation = parseAndValidateFsrsSyncReviews(parsedAuth.body.reviews);
    if (!validation.ok) {
      this.sendJson(res, 400, { ok: false, error: validation.error });
      return;
    }

    const { freshReviews, duplicate } = dedupeFsrsReviews(
      validation.reviews,
      this.processedReviewIds
    );
    const accepted = freshReviews.length;
    const receivedAt = new Date().toISOString();

    if (accepted > 0) {
      this.fsrsSnapshot = applyFsrsReviewsToSnapshot(
        this.fsrsSnapshot,
        freshReviews,
        receivedAt
      );
      try {
        this.onFsrsReviewed?.({
          sessionId: runtime.info.sessionId,
          reviews: freshReviews,
          receivedAt,
        });
      } catch {
        // Never crash LAN bridge if renderer callback throws
      }
    }

    this.sendJson(res, 200, {
      ok: true,
      sessionId: runtime.info.sessionId,
      accepted,
      duplicate,
      remainingDue: this.fsrsSnapshot.totalDue,
      totalDue: this.fsrsSnapshot.totalDue,
      reviewedToday: this.fsrsSnapshot.reviewedToday,
      syncedAt: receivedAt,
    });
  }

  private async handleCompanionSync(
    req: IncomingMessage,
    res: ServerResponse,
    runtime: ActiveLanSnapRuntime,
    tokenAlreadyVerified: boolean
  ): Promise<void> {
    const bodyResult = await readRequestBodyWithCap(req, {
      maxBytes: LAN_COMPANION_MAX_SYNC_BYTES,
      oversizeMessage: '伴侣同步请求体超过 256 KB 安全上限，已拒绝接收。',
      streamErrorMessage: '接收伴侣同步请求体失败。',
    });
    if (!bodyResult.ok) {
      this.sendJson(res, bodyResult.statusCode, { ok: false, error: bodyResult.error });
      return;
    }
    if (!this.active || this.active.info.sessionId !== runtime.info.sessionId) {
      this.sendJson(res, 403, { ok: false, error: '同步会话已关闭。' });
      return;
    }

    const parsedAuth = parseJsonBodyWithAuth(bodyResult.buffer, {
      tokenAlreadyVerified,
      expectedToken: runtime.info.token,
      invalidTokenStatus: 401,
      invalidTokenError: '访问令牌无效或缺失。',
    });
    if (!parsedAuth.ok) {
      this.sendJson(res, parsedAuth.statusCode, { ok: false, error: parsedAuth.error });
      return;
    }

    const validation = parseAndValidateCompanionMutations(
      parsedAuth.body.mistakeReviews,
      parsedAuth.body.taskUpdates
    );
    if (!validation.ok) {
      this.sendJson(res, 400, { ok: false, error: validation.error });
      return;
    }

    const { freshMistakes, duplicateMistakes, freshTasks, duplicateTasks } =
      dedupeCompanionMutations(
        validation.mistakeReviews,
        validation.taskUpdates,
        this.processedCompanionMutationIds
      );
    const acceptedMistakes = freshMistakes.length;
    const acceptedTasks = freshTasks.length;
    const receivedAt = new Date().toISOString();

    if (acceptedMistakes > 0 || acceptedTasks > 0) {
      this.companionSnapshot = applyCompanionMutationsToSnapshot(
        this.companionSnapshot,
        freshMistakes,
        freshTasks,
        receivedAt
      );
      try {
        this.onCompanionMutation?.({
          sessionId: runtime.info.sessionId,
          mistakeReviews: freshMistakes,
          taskUpdates: freshTasks,
          receivedAt,
        });
      } catch {
        // Never crash LAN bridge if renderer callback throws
      }
    }

    this.sendJson(res, 200, {
      ok: true,
      sessionId: runtime.info.sessionId,
      acceptedMistakes,
      duplicateMistakes,
      acceptedTasks,
      duplicateTasks,
      stats: this.companionSnapshot.stats,
      syncedAt: receivedAt,
    });
  }

  private async handleUpload(
    req: IncomingMessage,
    res: ServerResponse,
    runtime: ActiveLanSnapRuntime
  ): Promise<void> {
    const bodyResult = await readRequestBodyWithCap(req, {
      maxBytes: this.maxUploadBytes,
      oversizeMessage: '图片体积超过 10 MB 安全上限，已拒绝接收。',
      streamErrorMessage: '接收图片数据流失败。',
    });
    if (!bodyResult.ok) {
      this.sendJson(res, bodyResult.statusCode, { ok: false, error: bodyResult.error });
      return;
    }
    if (!this.active || this.active.info.sessionId !== runtime.info.sessionId) {
      this.sendJson(res, 403, { ok: false, error: '传图会话已关闭。' });
      return;
    }

    const imageResult = extractValidatedUploadedImage(
      bodyResult.buffer,
      String(req.headers['content-type'] || ''),
      typeof req.headers['x-file-name'] === 'string'
        ? req.headers['x-file-name']
        : undefined
    );
    if (!imageResult.ok) {
      this.sendJson(res, 400, { ok: false, error: imageResult.error });
      return;
    }

    const payload: LanSnapPhotoPayload = {
      sessionId: runtime.info.sessionId,
      targetKind: runtime.info.targetKind,
      imageDataUrl: imageResult.imageDataUrl,
      fileName: imageResult.fileName,
      mimeType: imageResult.mimeType,
      sizeBytes: imageResult.sizeBytes,
      receivedAt: new Date().toISOString(),
    };

    try {
      this.onPhotoReceived?.(payload);
    } catch {
      // Never crash the LAN bridge if renderer callback throws
    }

    this.sendJson(res, 200, {
      ok: true,
      sessionId: payload.sessionId,
      fileName: payload.fileName,
      mimeType: payload.mimeType,
      sizeBytes: payload.sizeBytes,
      receivedAt: payload.receivedAt,
    });
  }
}
