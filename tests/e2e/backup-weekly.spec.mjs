// npm run build:web && node tests/e2e/backup-weekly.spec.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const executablePath = [
  process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].find((path) => path && existsSync(path));
const server = await preview({
  configFile: false,
  build: { outDir: process.argv[2] || 'dist-web' },
  preview: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  browser = await chromium.launch({ executablePath });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(6000);
  const url = server.resolvedUrls.local[0];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.copies = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => window.copies.push(t) } });
  });
  const filename = 'qinghe-study-os-backup.json';
  const id = 'bfc01234';
  const calls = [];
  let uploaded, imported;
  await page.route('**/*', async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (u.origin === new URL(url).origin) return route.continue();
    if (u.href === 'https://api.github.com/gists/' + id) {
      calls.push(req.method());
      if (req.method() === 'PATCH') uploaded = req.postDataJSON().files[filename].content;
      return route.fulfill({ json: { id, files: { [filename]: { content: imported } } } });
    }
    if (!u.pathname.endsWith('/releases/latest')) errors.push(u.hostname);
    return route.abort();
  });
  const nav = (name) => page.locator('aside nav').getByText(name).click();
  const tab = (name) => page.locator('[data-settings-tab="' + name + '"]').click();
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click();
  const provider = (name) => page.locator('[aria-label="跨设备云同步方式选择"] button', { hasText: name }).first().click();
  await page.goto(url);
  await click('跳过首次配置向导');
  await nav('督学与设置');
  await tab('ai');
  await page.locator('[aria-label="AI 引擎提供方"] button', { hasText: 'Gemini API' }).first().click();
  await page.locator('#gemini-api-key').fill('device-only-key');
  await tab('supervision');
  await page.locator('#guardian-webhook-url').fill('https://device-only.invalid/hook');
  await tab('vault_sync');
  await provider('WebDAV');
  await page.locator('#cloud-webdav-password').fill('device-only-password');
  await provider('GitHub');
  await page.locator('#cloud-github-token').fill('device-only-token');
  await page.locator('#cloud-github-gist-id').fill(id);
  await click('上传到云端快照');
  await page.locator('#cloud-sync-settings').getByText('云端快照上传：').waitFor();
  assert.doesNotMatch(uploaded, /device-only|aiConfig|cloudSyncConfig|webhookConfig/);
  await tab('profile_version');
  const [download] = await Promise.all([page.waitForEvent('download'), click('导出 JSON 备份')]);
  const exported = await readFile(await download.path(), 'utf8');
  assert.doesNotMatch(exported, /device-only|aiConfig|cloudSyncConfig|webhookConfig/);
  const old = JSON.parse(exported);
  old.studentProfile.name = '测试同学';
  imported = JSON.stringify({
    ...old, version: 3,
    aiConfig: { geminiApiKey: 'old-key', geminiBaseUrl: 'https://foreign.invalid' },
    webhookConfig: { enabled: true, webhookUrl: 'https://foreign.invalid' },
    cloudSyncConfig: { provider: 'webdav', webdavUrl: 'https://foreign.invalid' },
  });
  await page.locator('#profile-backup-settings input[type=file]').setInputFiles({
    name: 'legacy.json', mimeType: 'application/json', buffer: Buffer.from(imported),
  });
  await click('确认导入');
  await page.getByText('学习档案已成功导入').first().waitFor();
  await tab('vault_sync');
  assert.equal(await page.locator('#cloud-github-token').inputValue(), 'device-only-token');
  await click('从云端拉取恢复');
  await click('确认拉取恢复');
  await page.getByText('已从云端恢复学习档案').first().waitFor();
  await provider('WebDAV');
  assert.equal(await page.locator('#cloud-webdav-password').inputValue(), 'device-only-password');
  await tab('supervision');
  assert.equal(await page.locator('#guardian-webhook-url').inputValue(), 'https://device-only.invalid/hook');
  await tab('ai');
  assert.equal(await page.locator('#gemini-api-key').inputValue(), 'device-only-key');

  await nav('学情档案');
  await click('给哥哥的周报');
  const dialog = page.getByRole('dialog', { name: '给哥哥的周报' });
  const consent = dialog.getByRole('checkbox');
  const copy = dialog.getByRole('button', { name: '复制本次周报' });
  assert(await copy.isDisabled());
  await consent.check();
  assert(await copy.isEnabled());
  await consent.uncheck();
  assert(await copy.isDisabled());
  await consent.check();
  await dialog.locator('textarea').fill('积分题可以一起看吗？');
  assert(await copy.isDisabled());
  const text = await dialog.getByTestId('brother-report-preview').textContent();
  assert.match(text, /积分题可以一起看吗/);
  assert.doesNotMatch(text, /测试同学|device-only|foreign/);
  await consent.check();
  await copy.click();
  assert(await copy.isDisabled());
  assert.deepEqual(await page.evaluate(() => window.copies), [text]);
  await consent.check();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await click('给哥哥的周报');
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await copy.isDisabled());
  assert.equal(await dialog.locator('textarea').inputValue(), '');
  assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await consent.check();
  await dialog.locator('textarea').fill('测试');
  await dialog.locator('textarea').fill('');
  assert(await copy.isDisabled());
  await click('暂不分享');
  assert.deepEqual(calls, ['PATCH', 'GET']);
  assert.deepEqual(errors, []);
  console.log('PASS: portable JSON, simulated Gist, local credentials, single-use weekly consent');
} finally {
  await browser?.close();
  await server.close();
}
