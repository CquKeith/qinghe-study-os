// npm run build:web && node tests/e2e/quiz-journey.spec.mjs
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
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    serviceWorkers: 'block',
  });
  page.setDefaultTimeout(6000);
  const outside = [];
  await page.route(/^https:/, (route) => {
    outside.push(new URL(route.request().url()).hostname);
    return route.abort();
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const main = page.locator('main');
  const action = (name) => main.getByRole('button', { name }).first();
  const choose = async (letter) => action(new RegExp('^' + letter + '\\s')).click();
  const openExam = () => page.locator('aside nav').getByText('测评与错题').click();
  const openWords = async () => {
    await main.getByPlaceholder(/快速检索节点/).fill('核心高频词群');
    await action('开始随堂练习').click();
    await action(/提交交卷/).waitFor();
  };
  const report = main.locator('[data-ai-attribution-banner="builtin"]');
  await page.goto(server.resolvedUrls.local[0]);
  await page.getByRole('button', { name: '开始新手引导' }).click();
  await action('找到闪卡').click();
  await action(/翻面查看解析/).click();
  await action(/记得良好/).click();
  await action('做英语随堂题').click();
  await main.locator('[data-quiz-question-id="q-e1-25"]').waitFor();
  assert.equal(await main.evaluate((el) => el.scrollTop), 0);
  await choose('A');
  page.once('dialog', (dialog) => dialog.dismiss());
  await action('返回测评中心').click();
  assert.match(await main.innerText(), /已答 1 \/ 3/, 'cancel exit must keep answers');
  assert.equal(await action(/^A\s/).getAttribute('aria-pressed'), 'true');
  await action('下一题').click();
  await choose('C');
  await action('下一题').click();
  await choose('B');
  await action(/提交交卷/).click();
  await report.waitFor();
  const firstScore = await main.innerText();
  assert.match(firstScore, /67分\s+答对 2\/3 题/);
  assert.doesNotMatch(firstScore, /配置真实 Gemini 阅卷/);
  const clock = firstScore.match(/\d+:\d\d/g);
  assert.equal(clock[0], clock[1], 'runner and report must agree about elapsed time');
  assert.ok(firstScore.includes('harbor'));
  await action('一键刷错题').click();
  await action(/提交交卷/).waitFor();
  assert.equal(await action('查看学习记录').count(), 0);
  assert.match(await main.innerText(), /第 1 \/ 1 题[\s\S]*harbor/);
  await choose('B');
  await action(/提交交卷/).click();
  await report.waitFor();
  assert.match(await main.innerText(), /100分\s+答对 1\/1 题/);
  await action('查看学习记录').click();
  await action('查看今日任务').click();
  await main.locator('#today-study-tasks').waitFor();
  await openExam();
  await action('返回测评中心').click();
  await action(/错题本 & 历史成绩/).click();
  assert.match(await main.innerText(), /待攻克错题\s+0[\s\S]*已攻克归档\s+1[\s\S]*累计 2 份成绩单/);
  const drills = main.getByRole('button', { name: /一键刷错题|暂无待练错题/ });
  assert.equal(await drills.count(), 2);
  for (const button of await drills.all()) assert.ok(await button.isDisabled(), 'must not invent mistakes');
  await page.reload();
  await openExam();
  await action(/错题本 & 历史成绩/).click();
  await main.getByText('累计 2 份成绩单').waitFor();
  await action(/^随堂练习$/).click();
  await openWords();
  await choose('B');
  page.once('dialog', (dialog) => dialog.accept());
  await action('返回测评中心').click();
  await action(/错题本 & 历史成绩/).click();
  await main.getByText('累计 2 份成绩单').waitFor();
  assert.deepEqual(outside.filter((host) => host !== 'api.github.com'), []);
  assert.deepEqual(errors, []);
  console.log('PASS: local quiz 67, retry 100, no invented mistakes, both reports persisted and exit safe');
} finally {
  await browser?.close();
  await server.close();
}
