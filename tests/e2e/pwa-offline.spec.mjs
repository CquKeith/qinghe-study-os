// npm run build:web && node tests/e2e/pwa-offline.spec.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const executablePath = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((candidate) => candidate && existsSync(candidate));
const server = await preview({
  configFile: false,
  base: '/qinghe-study-os/',
  build: { outDir: process.argv[2] || 'dist-web' },
  preview: { host: '127.0.0.1', port: 0, headers: { 'Cache-Control': 'no-store' } },
});
let browser;
try {
  browser = await chromium.launch({ executablePath });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route(/^https:/, (route) => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.setDefaultTimeout(10000);
  const skip = page.getByRole('button', { name: '跳过首次配置向导' });
  await page.goto(server.resolvedUrls.local[0]);
  await skip.waitFor();
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  const loaded = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
  assert.ok(!loaded.some((url) => /\/(FlashcardView|ExamCenterView|vendor-three|arsenal)-/.test(url)));

  // No second online navigation or HTTP cache to hide missing first-install assets.
  await server.close();
  await context.setOffline(true);
  const document = await page.reload({ waitUntil: 'load' });
  assert.ok(document.fromServiceWorker());
  assert.deepEqual(errors, []);
  await skip.click();
  const nav = page.locator('aside nav[aria-label="主导航"]');
  await nav.getByText('闪卡背词').click();
  await page.locator('[aria-label="闪卡卡组切换"]').waitFor();
  await nav.getByText('测评与错题').click();
  await page.getByRole('button', { name: '开始随堂练习' }).first().waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS: offline reload after one visit, then first use of flashcards and quizzes');
} finally {
  await browser?.close();
  if (server.httpServer.listening) await server.close();
}
