// Run against a built web edition. All materials and records are synthetic.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const executablePath = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium'].find(file => file && existsSync(file));
const server = await preview({ configFile: false, base: '/qinghe-study-os/',
  build: { outDir: process.argv[2] || 'dist-web' }, preview: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  browser = await chromium.launch({ executablePath });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.route(/^https:/, route => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(9000);
  const click = name => page.getByRole('button', { name, exact: true }).first().click();
  const guide = page.getByRole('region', { name: '第一周引导' });
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  await click('开始新手引导');
  await click('找到闪卡');
  await page.getByRole('button', {name:/翻面查看解析/}).first().click();
  await page.getByRole('button', {name:/记得良好/}).first().click();
  await click('做英语随堂题');
  for (const letter of ['A', 'C', 'B']) {
    await page.getByRole('button', {name:new RegExp('^' + letter + '\\s')}).first().click();
    if (letter !== 'B') await click('下一题');
  }
  await page.getByRole('button', {name:/提交交卷/}).first().click();
  await click('查看学习记录');
  await click('导入资料，安排第一周');
  await click('跳过导入，使用现有课程');
  assert.equal(await guide.locator('summary').count(), 7);
  await guide.getByRole('combobox').selectOption('90');
  await click('稍后继续');
  assert.equal(await guide.count(), 0);
  await page.waitForTimeout(1200);
  await context.setOffline(true);
  await page.reload();
  await page.locator('aside').getByText('新手引导', {exact:true}).click();
  await click('继续第一周引导');
  await guide.waitFor();
  assert.equal(await guide.getByRole('combobox').inputValue(), '90');
  await click('返回导入资料');
  await click('导入我的资料');
  const form = page.locator('#custom-course-form');
  await form.locator('input[type=file]').setInputFiles({
    name: '考研复习笔记.txt', mimeType:'text/plain',
    buffer: Buffer.from('第一章 极限与连续性\n数列极限的定义、左右极限和函数连续性的判断。\n第二章 导数与积分\n复习常见函数的基本求导方法与定积分的几何意义。')
  });
  await page.waitForFunction(() => document.querySelector('#custom-course-syllabus')?.value.includes('数列极限'));
  await page.locator('#custom-course-name').fill('我的微积分讲义');
  await page.getByRole('button', { name: /拆解.*并排期/ }).last().click();
  await guide.getByRole('combobox').waitFor();
  assert.equal(await guide.locator('summary').count(), 7);
  await guide.locator('summary').first().click();
  assert((await guide.locator('li').count()) > 0);
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await guide.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await click('确认第一周计划');
  await page.waitForTimeout(1200);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.reload();
  await page.locator('aside').getByText('新手引导', {exact:true}).waitFor();
  assert.equal(await guide.count(), 0);
  await page.locator('aside nav').getByText(/课程/).first().click();
  await page.getByText(/我的微积分讲义/).first().waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS: first lesson -> skip -> pause -> offline reload -> resume -> import TXT -> 7-day plan -> mobile confirm -> course persists');
} finally {
  await browser?.close();
  await server.close();
}
