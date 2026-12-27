import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BROWSER_BRIDGE_HOST,
  BROWSER_BRIDGE_MAX_BODY_BYTES,
  BrowserBridgeManager,
  isAllowedExtensionOrigin,
  validateScreenshotDataUrl,
} from '../../electron/browserBridge';
import type { BrowserNoteCapturePayload } from '../types';

// Real 1x1 PNG (magic bytes: 89 50 4E 47 0D 0A 1A 0A)
const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_BASE64}`;

// Real JPEG header magic bytes (FF D8 FF E0 ...)
const VALID_JPEG_BASE64 = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
]).toString('base64');
const VALID_JPEG_DATA_URL = `data:image/jpeg;base64,${VALID_JPEG_BASE64}`;

// Real WebP RIFF....WEBP magic bytes
const VALID_WEBP_BASE64 = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x14, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]).toString('base64');
const VALID_WEBP_DATA_URL = `data:image/webp;base64,${VALID_WEBP_BASE64}`;

const CHROME_EXT_ORIGIN = 'chrome-extension://test-id';
const EDGE_EXT_ORIGIN = 'edge-extension://edge-test-companion-id';
const EVIL_ORIGIN = 'https://evil.example';

const activeManagers: BrowserBridgeManager[] = [];
const tempDirs: string[] = [];
const activeExtraServers: http.Server[] = [];

function createTempTokenPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-bridge-qa-'));
  tempDirs.push(dir);
  return path.join(dir, 'bridge-token.json');
}

function trackManager(manager: BrowserBridgeManager): BrowserBridgeManager {
  activeManagers.push(manager);
  return manager;
}

function sendRawChunkedPost(options: {
  port: number;
  path: string;
  headers: Record<string, string>;
  totalBytes: number;
}): Promise<{ statusCode: number; bodyText: string }> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (res: { statusCode: number; bodyText: string }) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: options.port,
        path: options.path,
        method: 'POST',
        headers: {
          ...options.headers,
          'Transfer-Encoding': 'chunked',
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          finish({
            statusCode: res.statusCode ?? 0,
            bodyText: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );

    req.on('error', (err) => {
      // A socket error without the complete 413 response is a failure.
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    // Stream 512 KB chunks until exceeding totalBytes without setting Content-Length
    const chunkPayload = Buffer.alloc(512 * 1024, 0x61); // 'a'
    let sent = 0;
    const writeNext = () => {
      if (settled || req.destroyed) return;
      if (sent === 0) {
        req.write('{"title":"oversize","noteText":"');
        sent += 32;
      }
      if (sent < options.totalBytes) {
        const ok = req.write(chunkPayload);
        sent += chunkPayload.length;
        if (ok) {
          setImmediate(writeNext);
        } else {
          req.once('drain', writeNext);
        }
      } else {
        req.end('"}');
      }
    };
    writeNext();
  });
}

afterEach(async () => {
  while (activeManagers.length > 0) {
    const manager = activeManagers.pop();
    if (manager) {
      await manager.stop();
    }
  }
  while (activeExtraServers.length > 0) {
    const srv = activeExtraServers.pop();
    if (srv) {
      await new Promise<void>((resolve) => {
        try {
          if (typeof srv.closeAllConnections === 'function') {
            srv.closeAllConnections();
          }
          srv.close(() => resolve());
        } catch {
          resolve();
        }
      });
    }
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Wave 9 (v3.5.0) Real Loopback BrowserBridgeManager Protocol & Security E2E', () => {
  it('binds strictly to 127.0.0.1 only (never 0.0.0.0), falls back on busy port, and persists 32-hex token', async () => {
    expect(BROWSER_BRIDGE_HOST).toBe('127.0.0.1');

    const tokenFilePath = createTempTokenPath();
    const manager = trackManager(
      new BrowserBridgeManager({
        preferredPort: 0,
        tokenFilePath,
        appVersion: '3.5.0',
      })
    );

    const status = await manager.start();
    expect(status.running).toBe(true);
    expect(status.isDesktopLive).toBe(true);
    expect(status.port).toBeGreaterThan(0);
    expect(status.baseUrl).toBe(`http://127.0.0.1:${status.port}`);
    expect(new URL(status.baseUrl).hostname).toBe('127.0.0.1');
    expect(status.baseUrl).not.toContain('0.0.0.0');
    expect(status.token).toMatch(/^[a-f0-9]{32}$/);
    expect(manager.hasTokenFileOnDisk()).toBe(true);

    // Inspect underlying server bound address to verify OS-level 127.0.0.1 binding
    const rawServer = (manager as unknown as { server: http.Server | null }).server;
    expect(rawServer).not.toBeNull();
    const boundAddr = rawServer!.address();
    expect(boundAddr).not.toBeNull();
    expect(typeof boundAddr).toBe('object');
    if (boundAddr && typeof boundAddr === 'object') {
      expect(boundAddr.address).toBe('127.0.0.1');
      expect(boundAddr.address).not.toBe('0.0.0.0');
      expect(boundAddr.address).not.toBe('::');
      expect(boundAddr.port).toBe(status.port);
    }

    // Verify busy preferredPort triggers automatic ephemeral fallback still strictly on 127.0.0.1
    const blocker = http.createServer((_req, res) => {
      res.statusCode = 200;
      res.end('busy');
    });
    activeExtraServers.push(blocker);
    const busyPort = await new Promise<number>((resolve, reject) => {
      blocker.once('error', reject);
      blocker.listen(0, '127.0.0.1', () => {
        const addr = blocker.address();
        if (addr && typeof addr === 'object') resolve(addr.port);
        else reject(new Error('Failed to bind blocker server'));
      });
    });

    // Second manager pointing to the same tokenFilePath reuses persisted token and falls back cleanly
    const fallbackManager = trackManager(
      new BrowserBridgeManager({
        preferredPort: busyPort,
        tokenFilePath,
        appVersion: '3.5.0',
      })
    );
    const fallbackStatus = await fallbackManager.start();
    expect(fallbackStatus.running).toBe(true);
    expect(fallbackStatus.port).toBeGreaterThan(0);
    expect(fallbackStatus.port).not.toBe(busyPort);
    expect(fallbackStatus.baseUrl).toBe(`http://127.0.0.1:${fallbackStatus.port}`);
    expect(fallbackStatus.token).toBe(status.token);
  });

  it('enforces origin allowlist (403), timingSafeEqual token auth (401), and syncs live focus/blacklist/whitelist state (200)', async () => {
    expect(isAllowedExtensionOrigin(CHROME_EXT_ORIGIN)).toBe(true);
    expect(isAllowedExtensionOrigin(EDGE_EXT_ORIGIN)).toBe(true);
    expect(isAllowedExtensionOrigin(EVIL_ORIGIN)).toBe(false);
    expect(isAllowedExtensionOrigin('http://127.0.0.1:5173')).toBe(false);
    expect(isAllowedExtensionOrigin('chrome-extension://bad/path')).toBe(false);

    const tokenFilePath = createTempTokenPath();
    const manager = trackManager(
      new BrowserBridgeManager({
        preferredPort: 0,
        tokenFilePath,
        appVersion: '3.5.0',
      })
    );
    const status = await manager.start();

    // 1. GET /api/health — blocks evil Origin with 403, permits extension Origin with security headers
    const evilHealth = await fetch(`${status.baseUrl}/api/health`, {
      headers: { Origin: EVIL_ORIGIN },
    });
    expect(evilHealth.status).toBe(403);
    expect(evilHealth.headers.get('access-control-allow-origin')).toBeNull();

    const okHealth = await fetch(`${status.baseUrl}/api/health`, {
      headers: { Origin: CHROME_EXT_ORIGIN },
    });
    expect(okHealth.status).toBe(200);
    expect(okHealth.headers.get('access-control-allow-origin')).toBe(CHROME_EXT_ORIGIN);
    expect(okHealth.headers.get('vary')).toBe('Origin');
    expect(okHealth.headers.get('x-content-type-options')).toBe('nosniff');
    expect(okHealth.headers.get('cache-control')).toBe('no-store');
    expect(okHealth.headers.get('referrer-policy')).toBe('no-referrer');
    const healthBody = (await okHealth.json()) as { ok: boolean; app: string; version: string };
    expect(healthBody).toEqual({
      ok: true,
      app: 'QingHe StudyOS',
      version: '3.5.0',
    });

    // 2. OPTIONS preflight: evil Origin -> 403, valid extension Origin -> 204
    const evilPreflight = await fetch(`${status.baseUrl}/api/focus-state`, {
      method: 'OPTIONS',
      headers: { Origin: EVIL_ORIGIN },
    });
    expect(evilPreflight.status).toBe(403);

    const okPreflight = await fetch(`${status.baseUrl}/api/focus-state`, {
      method: 'OPTIONS',
      headers: { Origin: EDGE_EXT_ORIGIN },
    });
    expect(okPreflight.status).toBe(204);
    expect(okPreflight.headers.get('access-control-allow-origin')).toBe(EDGE_EXT_ORIGIN);
    expect(okPreflight.headers.get('access-control-allow-headers')).toContain('X-QingHe-Token');

    // 3. GET /api/focus-state — auth & origin enforcement
    const noTokenRes = await fetch(`${status.baseUrl}/api/focus-state`, {
      headers: { Origin: CHROME_EXT_ORIGIN },
    });
    expect(noTokenRes.status).toBe(401);

    const wrongTokenSameLen = status.token.startsWith('a')
      ? `b${status.token.slice(1)}`
      : `a${status.token.slice(1)}`;
    const wrongTokenRes = await fetch(`${status.baseUrl}/api/focus-state`, {
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'X-QingHe-Token': wrongTokenSameLen,
      },
    });
    expect(wrongTokenRes.status).toBe(401);

    const shortTokenRes = await fetch(`${status.baseUrl}/api/focus-state`, {
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'X-QingHe-Token': 'short-token',
      },
    });
    expect(shortTokenRes.status).toBe(401);

    // Cross-site Origin rejected with 403 EVEN WITH a valid token
    const evilOriginWithValidToken = await fetch(`${status.baseUrl}/api/focus-state`, {
      headers: {
        Origin: EVIL_ORIGIN,
        'X-QingHe-Token': status.token,
      },
    });
    expect(evilOriginWithValidToken.status).toBe(403);
    expect(evilOriginWithValidToken.headers.get('access-control-allow-origin')).toBeNull();

    // Sync rich Kaoyan focus state (including deduplication & trimming verification)
    const syncAck = manager.syncFocusState({
      active: true,
      remainingSeconds: 2685.9,
      taskTitle: '  数学二 · 二重积分极坐标与对称性（node-m2-8）  ',
      blacklistDomains: ['bilibili.com', 'douyin.com', 'bilibili.com', '  weibo.com  ', ''],
      studyTitleWhitelist: ['高数', '武忠祥', '生物化学', '高数'],
    });
    expect(syncAck.ok).toBe(true);

    const validFocusRes = await fetch(`${status.baseUrl}/api/focus-state`, {
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'X-QingHe-Token': status.token,
        'X-QingHe-Client-Id': 'ext-chrome-qa-01',
      },
    });
    expect(validFocusRes.status).toBe(200);
    expect(validFocusRes.headers.get('access-control-allow-origin')).toBe(CHROME_EXT_ORIGIN);

    const focusJson = (await validFocusRes.json()) as {
      ok: boolean;
      active: boolean;
      remainingSeconds: number;
      taskTitle: string;
      blacklistDomains: string[];
      studyTitleWhitelist: string[];
      updatedAt: string;
    };
    expect(focusJson.ok).toBe(true);
    expect(focusJson.active).toBe(true);
    expect(focusJson.remainingSeconds).toBe(2685);
    expect(focusJson.taskTitle).toBe('数学二 · 二重积分极坐标与对称性（node-m2-8）');
    expect(focusJson.blacklistDomains).toEqual(['bilibili.com', 'douyin.com', 'weibo.com']);
    expect(focusJson.studyTitleWhitelist).toEqual(['高数', '武忠祥', '生物化学']);
    expect(Date.parse(focusJson.updatedAt)).not.toBeNaN();

    // Heartbeat tracking records distinct connected extension clients
    expect(manager.getStatus().connectedExtensions).toBe(1);

    // Live update reflects immediately (and negative remainingSeconds clamps safely to 0)
    manager.syncFocusState({
      active: false,
      remainingSeconds: -42,
      taskTitle: '',
      blacklistDomains: ['zhihu.com'],
      studyTitleWhitelist: ['南大生物学'],
    });
    const updatedFocusRes = await fetch(`${status.baseUrl}/api/focus-state`, {
      headers: {
        Origin: EDGE_EXT_ORIGIN,
        'X-QingHe-Token': status.token,
        'X-QingHe-Client-Id': 'ext-edge-qa-02',
      },
    });
    expect(updatedFocusRes.status).toBe(200);
    const updatedJson = (await updatedFocusRes.json()) as {
      active: boolean;
      remainingSeconds: number;
      blacklistDomains: string[];
      studyTitleWhitelist: string[];
    };
    expect(updatedJson.active).toBe(false);
    expect(updatedJson.remainingSeconds).toBe(0);
    expect(updatedJson.blacklistDomains).toEqual(['zhihu.com']);
    expect(updatedJson.studyTitleWhitelist).toEqual(['南大生物学']);
    expect(manager.getStatus().connectedExtensions).toBe(2);

    // Unknown route returns 404 for allowed origin, 403 for evil origin
    const unknownAllowed = await fetch(`${status.baseUrl}/api/status`, {
      headers: { Origin: CHROME_EXT_ORIGIN, 'X-QingHe-Token': status.token },
    });
    expect(unknownAllowed.status).toBe(404);

    const unknownEvil = await fetch(`${status.baseUrl}/api/status`, {
      headers: { Origin: EVIL_ORIGIN, 'X-QingHe-Token': status.token },
    });
    expect(unknownEvil.status).toBe(403);
  });

  it('validates POST /api/capture-note across 403/401/400/413 guards and delivers Bilibili ?t=742 PNG payload to callback (200)', async () => {
    // Pure helper checks for JPEG / PNG / WebP magic bytes
    expect(validateScreenshotDataUrl(VALID_PNG_DATA_URL).ok).toBe(true);
    expect(validateScreenshotDataUrl(VALID_JPEG_DATA_URL).ok).toBe(true);
    expect(validateScreenshotDataUrl(VALID_WEBP_DATA_URL).ok).toBe(true);
    expect(validateScreenshotDataUrl(undefined)).toEqual({ ok: true, value: undefined });
    expect(
      validateScreenshotDataUrl(`data:image/png;base64,${Buffer.from('PLAIN_TEXT').toString('base64')}`).ok
    ).toBe(false);
    expect(validateScreenshotDataUrl(`data:image/png;base64,${VALID_JPEG_BASE64}`).ok).toBe(false);
    expect(
      validateScreenshotDataUrl(`data:image/svg+xml;base64,${Buffer.from('<svg/>').toString('base64')}`).ok
    ).toBe(false);

    const captured: BrowserNoteCapturePayload[] = [];
    const tokenFilePath = createTempTokenPath();
    const manager = trackManager(
      new BrowserBridgeManager({
        preferredPort: 0,
        tokenFilePath,
        appVersion: '3.5.0',
        onNoteCaptured: (payload) => captured.push(payload),
      })
    );
    const status = await manager.start();

    // 1. Non-whitelist Origin -> 403
    const evilPost = await fetch(`${status.baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: EVIL_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': status.token,
      },
      body: JSON.stringify({
        title: 'Blocked cross-origin capture',
        noteText: 'Must not pass',
      }),
    });
    expect(evilPost.status).toBe(403);

    // 2. Missing / wrong token -> 401
    const noTokPost = await fetch(`${status.baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'No token', noteText: 'Reject' }),
    });
    expect(noTokPost.status).toBe(401);

    const badTokPost = await fetch(`${status.baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': 'f'.repeat(32),
      },
      body: JSON.stringify({ title: 'Bad token', noteText: 'Reject' }),
    });
    expect(badTokPost.status).toBe(401);

    // 3. Forged non-image magic bytes, MIME mismatch, invalid JSON, javascript: URL -> 400
    const forgedMagicRes = await fetch(`${status.baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': status.token,
      },
      body: JSON.stringify({
        title: '伪造 PNG 载荷',
        sourceUrl: 'https://www.bilibili.com/video/BV1xx411c7mD?t=742',
        noteText: '非图片魔数测试',
        screenshotDataUrl: `data:image/png;base64,${Buffer.from('NOT_REAL_IMAGE_BYTES').toString('base64')}`,
      }),
    });
    expect(forgedMagicRes.status).toBe(400);

    const mimeSpoofRes = await fetch(`${status.baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': status.token,
      },
      body: JSON.stringify({
        title: 'MIME 伪造测试',
        noteText: '声明 PNG 但写入 JPEG 魔数',
        screenshotDataUrl: `data:image/png;base64,${VALID_JPEG_BASE64}`,
      }),
    });
    expect(mimeSpoofRes.status).toBe(400);

    const badUrlRes = await fetch(`${status.baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': status.token,
      },
      body: JSON.stringify({
        title: 'XSS URL 测试',
        sourceUrl: 'javascript:alert(1)',
        noteText: '非法协议',
      }),
    });
    expect(badUrlRes.status).toBe(400);

    const badJsonRes = await fetch(`${status.baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': status.token,
      },
      body: '{invalid-json',
    });
    expect(badJsonRes.status).toBe(400);

    const emptyFieldsRes = await fetch(`${status.baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': status.token,
      },
      body: JSON.stringify({ title: '   ', noteText: '' }),
    });
    expect(emptyFieldsRes.status).toBe(400);

    // 4. Oversized payload > 8 MB -> 413 (both Content-Length check AND chunked stream check)
    const oversizedBody = JSON.stringify({
      title: '超大载荷测试',
      noteText: 'x'.repeat(BROWSER_BRIDGE_MAX_BODY_BYTES + 64 * 1024),
    });
    expect(Buffer.byteLength(oversizedBody, 'utf8')).toBeGreaterThan(BROWSER_BRIDGE_MAX_BODY_BYTES);

    const oversizeContentLenRes = await fetch(`${status.baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': status.token,
      },
      body: oversizedBody,
    });
    expect(oversizeContentLenRes.status).toBe(413);

    const oversizeChunkedRes = await sendRawChunkedPost({
      port: status.port,
      path: '/api/capture-note',
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': status.token,
      },
      totalBytes: BROWSER_BRIDGE_MAX_BODY_BYTES + 256 * 1024,
    });
    expect(oversizeChunkedRes.statusCode).toBe(413);
    expect(JSON.parse(oversizeChunkedRes.bodyText)).toMatchObject({ ok: false });

    // Zero callbacks fired on all rejected attempts above
    expect(captured).toHaveLength(0);
    expect(manager.getStatus().capturedNotesCount).toBe(0);

    // 5. Valid Bilibili ?t=742 + real PNG magic bytes -> 200 & exact callback delivery
    const biliUrl = 'https://www.bilibili.com/video/BV1xx411c7mD?t=742';
    const okPngRes = await fetch(`${status.baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': status.token,
        'X-QingHe-Client-Id': 'ext-bili-note-1',
      },
      body: JSON.stringify({
        title: '武忠祥高数强化 · 二重积分极坐标换元',
        sourceUrl: biliUrl,
        videoTimestampSec: 742,
        courseId: 'course-math2',
        nodeId: 'node-m2-8',
        noteText: '极坐标面积微元 dσ = r dr dθ，切忌漏乘雅可比因子 r。',
        screenshotDataUrl: VALID_PNG_DATA_URL,
      }),
    });
    expect(okPngRes.status).toBe(200);
    expect(okPngRes.headers.get('access-control-allow-origin')).toBe(CHROME_EXT_ORIGIN);

    const okPngBody = (await okPngRes.json()) as { ok: boolean; id: string; capturedAt: string };
    expect(okPngBody.ok).toBe(true);
    expect(okPngBody.id).toMatch(/^bn-\d+-[a-f0-9]{8}$/);
    expect(Date.parse(okPngBody.capturedAt)).not.toBeNaN();

    expect(captured).toHaveLength(1);
    expect(captured[0]).toMatchObject({
      id: okPngBody.id,
      title: '武忠祥高数强化 · 二重积分极坐标换元',
      sourceUrl: biliUrl,
      videoTimestampSec: 742,
      videoTimestampLabel: '12:22',
      courseId: 'course-math2',
      nodeId: 'node-m2-8',
      noteText: '极坐标面积微元 dσ = r dr dθ，切忌漏乘雅可比因子 r。',
      screenshotDataUrl: VALID_PNG_DATA_URL,
    });
    expect(manager.getStatus().capturedNotesCount).toBe(1);

    // 6. Valid WebP + >1h timestamp formatting (3665s -> 1:01:05)
    const okWebpRes = await fetch(`${status.baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: EDGE_EXT_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': status.token,
      },
      body: JSON.stringify({
        title: '南大王镜岩生化 · 氧化磷酸化',
        sourceUrl: 'https://www.bilibili.com/video/BV1bio123456?t=3665',
        videoTimestampSec: 3665,
        courseId: 'course-nju-bio',
        nodeId: 'node-bio-2',
        noteText: 'F0 质子通道与 F1 催化亚基旋转催化机制。',
        screenshotDataUrl: VALID_WEBP_DATA_URL,
      }),
    });
    expect(okWebpRes.status).toBe(200);
    expect(captured).toHaveLength(2);
    expect(captured[1].videoTimestampSec).toBe(3665);
    expect(captured[1].videoTimestampLabel).toBe('1:01:05');
    expect(captured[1].screenshotDataUrl).toBe(VALID_WEBP_DATA_URL);
    expect(manager.getStatus().capturedNotesCount).toBe(2);
  });

  it('immediately invalidates old token on regenerateToken(), accepts new token, and cleanly closes port on stop()', async () => {
    const captured: BrowserNoteCapturePayload[] = [];
    const tokenFilePath = createTempTokenPath();
    const manager = trackManager(
      new BrowserBridgeManager({
        preferredPort: 0,
        tokenFilePath,
        appVersion: '3.5.0',
        onNoteCaptured: (payload) => captured.push(payload),
      })
    );

    const initial = await manager.start();
    const oldToken = initial.token;
    const boundPort = initial.port;
    const baseUrl = initial.baseUrl;

    // Warm up with an authenticated request
    const beforeRotate = await fetch(`${baseUrl}/api/focus-state`, {
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'X-QingHe-Token': oldToken,
        'X-QingHe-Client-Id': 'ext-rotate-test',
      },
    });
    expect(beforeRotate.status).toBe(200);
    expect(manager.getStatus().connectedExtensions).toBe(1);

    // Rotate token -> old token immediately fails (401), heartbeats cleared, disk file updated
    const rotated = await manager.regenerateToken();
    expect(rotated.running).toBe(true);
    expect(rotated.port).toBe(boundPort);
    expect(rotated.token).toMatch(/^[a-f0-9]{32}$/);
    expect(rotated.token).not.toBe(oldToken);
    expect(rotated.connectedExtensions).toBe(0);

    const persistedRaw = JSON.parse(fs.readFileSync(tokenFilePath, 'utf8')) as { token: string };
    expect(persistedRaw.token).toBe(rotated.token);

    // Old token immediately rejected on both GET /api/focus-state and POST /api/capture-note
    const oldTokenFocus = await fetch(`${baseUrl}/api/focus-state`, {
      headers: { Origin: CHROME_EXT_ORIGIN, 'X-QingHe-Token': oldToken },
    });
    expect(oldTokenFocus.status).toBe(401);

    const oldTokenCapture = await fetch(`${baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': oldToken,
      },
      body: JSON.stringify({ title: 'Stale token', noteText: 'Must reject' }),
    });
    expect(oldTokenCapture.status).toBe(401);
    expect(captured).toHaveLength(0);

    // New token immediately works on both endpoints
    const newTokenFocus = await fetch(`${baseUrl}/api/focus-state`, {
      headers: { Origin: CHROME_EXT_ORIGIN, 'X-QingHe-Token': rotated.token },
    });
    expect(newTokenFocus.status).toBe(200);

    const newTokenCapture = await fetch(`${baseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        Origin: CHROME_EXT_ORIGIN,
        'Content-Type': 'application/json',
        'X-QingHe-Token': rotated.token,
      },
      body: JSON.stringify({
        title: '令牌重置后首条摘录',
        sourceUrl: 'https://www.bilibili.com/video/BV1newtoken?t=742',
        videoTimestampSec: 742,
        nodeId: 'node-m2-1',
        noteText: '新令牌生效验证成功。',
        screenshotDataUrl: VALID_PNG_DATA_URL,
      }),
    });
    expect(newTokenCapture.status).toBe(200);
    expect(captured).toHaveLength(1);
    expect(captured[0].nodeId).toBe('node-m2-1');

    // Clean stop(): closes server & all sockets, releases OS port cleanly without hanging Vitest
    const stopRes = await manager.stop();
    expect(stopRes.ok).toBe(true);
    expect(manager.getStatus().running).toBe(false);
    expect(manager.getStatus().port).toBe(0);
    expect(manager.getStatus().baseUrl).toBe('');

    // Subsequent fetch to closed port must fail immediately
    await expect(fetch(`${baseUrl}/api/health`)).rejects.toThrow();

    // Verify OS completely released the bound port by re-binding a fresh server on 127.0.0.1:boundPort
    const probeServer = http.createServer((_req, res) => res.end('rebound'));
    activeExtraServers.push(probeServer);
    const reboundOk = await new Promise<boolean>((resolve) => {
      probeServer.once('error', () => resolve(false));
      probeServer.listen(boundPort, '127.0.0.1', () => resolve(true));
    });
    expect(reboundOk).toBe(true);

    // Second stop() call is idempotent and safe
    await expect(manager.stop()).resolves.toEqual({ ok: true });
  });
});
