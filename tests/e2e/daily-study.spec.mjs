// npm run build:web && node tests/e2e/daily-study.spec.mjs [web output directory]
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const executablePath = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(candidate => candidate && existsSync(candidate));
const server = await preview({
  configFile: false,
  build: { outDir: process.argv[2] || 'dist-web' },
  preview: { host: '127.0.0.1', port: 0 },
});
const base = server.resolvedUrls.local[0];
const key = 'qinghe_study_os_state_v4_kaoyan28';
const today = new Date(2026, 11, 30, 8, 20);
const errors = [];
let browser;

async function freshPage(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: 'block' });
  await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(8000);
  await page.clock.setFixedTime(today);
  return page;
}

async function archiveFixture() {
  const page = await freshPage(1280, 720);
  await page.goto(base);
  await page.getByRole('button', { name: '开始新手引导', exact: true }).first().click();
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k))?.onboardingCompleted, key);
  const archive = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  await page.close();
  archive.firstLessonStartedAt = null;
  delete archive.firstWeekGuide;
  const first = archive.tasks.find(task => task.date === '2026-12-30');
  assert.ok(first);
  const missed = { ...first, plannedMinutes: 25, date: '2026-12-25' };
  archive.tasks = [
    first,
    ...Array.from({ length: 4 }, (_, i) => ({ ...missed, title: '补学示例 ' + i, id: 'recover-' + i })),
    { ...missed, id: 'past', status: 'completed', actualMinutes: 25, quizScore: 99 },
  ];
  const q = archive.questions.find(item => item.id === 'q-e1-25');
  archive.mistakes = [{
    id: 'last', nodeId: q.nodeId, courseId: q.courseId, questionId: q.id, wrongAnswer: 'A',
    wrongCount: 1, errorTag: '词汇辨析', aiDiagnosis: '', resolved: false,
    lastWrongAt: today.toISOString(), nextReviewAt: new Date(2026, 11, 31, 8, 20).toISOString(),
  }];
  return archive;
}

async function verifyDay(archive, width, height) {
  const page = await freshPage(width, height);
  // Only seed an empty, disposable browser context. The next day must load what the app saved.
  await page.addInitScript(({ key, archive }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(archive));
  }, { key, archive });
  const main = page.locator('main');
  const daily = main.getByRole('region', { name: '每日学习' });
  const button = (name, scope = daily) => scope.getByRole('button', { name, exact: true });
  const stored = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const question = main.locator('[data-quiz-question-id="q-e1-25"]');
  const choose = main.getByRole('button', { name: /^B\s/ }).first();
  const checkLayout = async () => {
    assert.ok(await page.evaluate(() => [document.body, document.documentElement, document.querySelector('main')]
      .every(el => el.scrollWidth <= el.clientWidth + 1)));
  };
  await page.goto(base);
  await daily.waitFor();
  const minutes = archive.tasks[0].plannedMinutes;
  assert.ok((await daily.innerText()).includes(`共 ${minutes} 分钟 · 还需 ${minutes} 分钟`));
  const start = await button('开始学习').boundingBox();
  assert.ok(start && start.y + start.height <= height, 'First activity must be above the fold');
  await checkLayout();

  await button('现在练习').click();
  await question.waitFor();
  await choose.click();
  const home = page.locator('nav').getByText(width < 768 ? /^督学$/ : /^今日督学$/).first();
  await home.click();
  await button('回到答卷').click();
  await question.waitFor();
  // The question renders before the runner restores the draft into its answer controls.
  await main.getByRole('button', { name: /^B\s/, pressed: true }).waitFor();
  await page.waitForFunction(k =>
    JSON.parse(localStorage.getItem(k))?.activeQuiz?.answers?.['q-e1-25']?.userAnswer === 'B', key);
  page.once('dialog', d => d.accept());
  await button('返回测评中心', main).click();
  await home.click();

  const dialog = page.getByRole('dialog', { name: '分几天补上落下的课' });
  const previewRecovery = async () => {
    await button('补学预览 · 4 项').click();
    await dialog.getByRole('spinbutton').fill('30');
    await dialog.getByText('4 项补学，分 4 天完成').waitFor();
  };
  await previewRecovery();
  await checkLayout();
  await button('取消', dialog).click();
  assert.equal((await stored()).tasks.filter(t => t.rolledOverFrom).length, 0);
  await previewRecovery();
  await button('确认补学安排', dialog).click();
  await page.waitForFunction(k =>
    JSON.parse(localStorage.getItem(k)).tasks.filter(t => t.rolledOverFrom).length === 4, key);
  const moved = (await stored()).tasks;
  assert.equal(new Set(moved.filter(t => t.rolledOverFrom).map(t => t.date)).size, 4);
  assert.deepEqual(moved.find(t => t.id === 'past'), archive.tasks.find(t => t.id === 'past'));

  await button('开始学习').click();
  const studio = page.locator('[aria-label="青禾沉浸自习室"]');
  await button('暂停专注', studio).click();
  await page.keyboard.press('Escape');
  await button('继续专注').click();
  await button('暂停专注', studio).waitFor();
  await page.keyboard.press('Escape');
  await button('结束专注', main).first().click();
  await button('安排明日复习').click();
  await page.waitForFunction(k =>
    JSON.parse(localStorage.getItem(k)).tasks.some(t => t.reviewQuestionIds?.length), key);
  const review = (await stored()).tasks.find(t => t.reviewQuestionIds);
  assert.deepEqual(review.reviewQuestionIds, ['q-e1-25']);
  assert.equal(review.date, '2026-12-31');
  await page.clock.setFixedTime(new Date(2026, 11, 31, 8, 20));
  await page.reload();
  await button('开始定向复习').waitFor();
  assert.equal(await button('安排明日复习').count(), 0);
  await checkLayout();
  await button('开始定向复习').click();
  await question.waitFor();
  await page.waitForFunction(k => !!JSON.parse(localStorage.getItem(k)).activeQuiz, key);
  assert.equal((await stored()).activeQuiz.taskId, review.id);
  await choose.click();
  await main.getByRole('button', { name: /提交交卷/ }).first().click();
  await page.waitForFunction(k =>
    JSON.parse(localStorage.getItem(k)).tasks.find(t => t.reviewQuestionIds)?.status === 'completed', key);
  await page.close();
  console.log(`PASS ${width}×${height}: daily study, saved answers, recovery and next-day review`);
}

try {
  browser = await chromium.launch({ executablePath });
  const archive = await archiveFixture();
  await verifyDay(archive, 1280, 720);
  await verifyDay(archive, 390, 844);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
