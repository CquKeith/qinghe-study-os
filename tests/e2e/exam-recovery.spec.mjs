// npm run build:web && node tests/e2e/exam-recovery.spec.mjs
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
  build: { outDir: process.argv[2] || 'dist-web' },
  preview: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  browser = await chromium.launch({ executablePath });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.setDefaultTimeout(6000);
  const url = server.resolvedUrls.local[0];
  await page.route('**/*', (route) => route.request().url().startsWith(url) ? route.continue() : route.abort());
  const nav = (name) => page.locator('aside nav').getByText(name).click();
  const button = (name) => page.getByRole('button', { name }).first();
  const click = (name) => button(name).click();
  const confirm = async (name, accept, message) => {
    let prompt;
    page.once('dialog', (dialog) => {
      prompt = dialog.message();
      return accept ? dialog.accept() : dialog.dismiss();
    });
    await click(name);
    assert.match(prompt, message);
  };
  const course = async (name) => {
    await nav('课程与资料库');
    await page.locator('main [role="button"]', { hasText: name }).first().click();
  };
  const reloadExam = async () => {
    await page.reload();
    await nav('测评与错题');
  };
  await page.goto(url);
  await page.locator('[aria-label="跳过首次配置向导"]').click();
  await course('英语一');
  await click('去随堂练习');
  await click(/^A\s/);
  await course('数学二');
  await confirm('去随堂练习', false, /取消可继续原卷/);
  await page.locator('[data-quiz-question-id="q-e1-25"]').waitFor();
  assert.equal(await button(/^A\s/).getAttribute('aria-pressed'), 'true');
  await nav('今日督学');
  await page.locator('main button', { hasText: '沉浸自习室' }).first().click();
  await confirm('完成专注 · 进入随堂考', false, /取消可继续原卷/);
  await page.locator('[data-quiz-question-id="q-e1-25"]').waitFor();
  assert.equal(await button(/^A\s/).getAttribute('aria-pressed'), 'true');
  await course('数学二');
  await confirm('去随堂练习', true, /放弃原卷/);
  await page.getByText(/随堂验真 · 函数极限与连续/).first().waitFor();
  await click(/提交交卷/);
  await page.locator('[data-ai-attribution-banner="builtin"]').first().waitFor();
  await course('英语一');
  await click('去随堂练习');
  await page.locator('[data-quiz-question-id="q-e1-25"]').waitFor();
  await click('返回测评中心');
  console.log('PASS: switching course, leaving focus, and starting after a completed paper');

  const start = Date.now();
  const time = (minutes) => page.clock.setFixedTime(new Date(start + minutes * 60_000));
  await time(0);
  await click('全真模拟考场（3h）');
  await click('立即开考 (180m)');
  await click(/^A\s/);
  await click(/第三部分 · 材料分析题/);
  await click('标记存疑');
  const answer = page.locator('textarea[id^="fullmock-ans-"]');
  await answer.fill('只用于测试的正式档答案');
  const photo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR90AAAAASUVORK5CYII=', 'base64');
  await page.locator('[role="dialog"] input[type="file"]').setInputFiles({
    name: 'steps.png', mimeType: 'image/png', buffer: photo,
  });
  await page.getByText('steps.png').waitFor();
  await time(4);
  await reloadExam();
  await click('继续模考');
  await page.getByText('176:00', { exact: true }).waitFor();
  await page.getByText('第 13 / 15 题', { exact: true }).waitFor();
  assert.equal(await answer.inputValue(), '只用于测试的正式档答案');
  await button('已标记存疑').waitFor();
  await page.getByText('steps.png').waitFor();
  await click('暂停计时');
  await time(9);
  await reloadExam();
  await click('继续模考');
  await page.getByText('176:00', { exact: true }).waitFor();
  await click('继续计时');
  await click(/第一部分 · 单项选择题/);
  assert.equal(await button(/^A\s/).getAttribute('aria-pressed'), 'true');
  await click('退出考场');
  await click('保存并确认退出考场');
  await button('继续模考').waitFor();
  await confirm('放弃本卷', false, /不计成绩/);
  await confirm('立即开考 (180m)', false, /取消可保留原卷/);
  console.log('PASS: timer, question, photo, mark, answer, and non-destructive exit');

  await nav('督学与设置');
  await page.locator('[data-settings-tab="profile_version"]').click();
  await click('载入演示体验档案（含模拟数据）');
  const demo = page.locator('[data-testid="demo-profile-banner"]');
  await demo.waitFor();
  await nav('测评与错题');
  await click('全真模拟考场（3h）');
  assert.equal(await button('继续模考').count(), 0);
  await click('立即开考 (180m)');
  await click('退出考场');
  await confirm('放弃本卷', true, /不计成绩/);
  await demo.locator('button', { hasText: '恢复' }).click();
  await demo.waitFor({ state: 'hidden' });
  await nav('测评与错题');
  await click('继续模考');
  await click('继续计时');
  await click(/第三部分 · 材料分析题/);
  assert.equal(await answer.inputValue(), '只用于测试的正式档答案');
  await click('交卷并对照南大线');
  await click('确认交卷评阅');
  await click('返回测评中心');
  await reloadExam();
  await click('全真模拟考场（3h）');
  await page.getByText(/近期 3 小时全真模拟档案.*共 1 场/).waitFor();
  assert.equal(await button('继续模考').count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await click('立即开考 (180m)');
  await click(/^A\s/);
  await time(190);
  await page.reload();
  await page.locator('[data-testid="mobile-bottom-nav"] button').nth(3).click();
  await click('继续模考');
  await page.getByText('00:00', { exact: true }).waitFor();
  await page.getByText('时间到，答案已锁定，请交卷。').waitFor();
  assert.ok(await button('暂停计时').isDisabled());
  assert.ok(await page.locator('[role="dialog"] main').evaluate((el) => el.inert));
  await click('退出考场');
  assert.ok(await page.locator('[role="dialog"]').evaluate((el) => el.scrollWidth <= el.clientWidth));
  await confirm('放弃本卷', true, /不计成绩/);
  await page.setViewportSize({ width: 1280, height: 720 });
  await reloadExam();
  await click('全真模拟考场（3h）');
  await page.getByText(/近期 3 小时全真模拟档案.*共 1 场/).waitFor();
  assert.equal(await button('继续模考').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS: isolated demo, one report, expired mobile exam locked, no draft after submission/abandonment');
} finally {
  await browser?.close();
  await server.close();
}
