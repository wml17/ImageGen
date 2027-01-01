import { expect, test } from '@playwright/test';
import { TEST_FAILURE_HEADER } from '../../supabase/functions/_shared/test-failure.ts';
import {
  openHeaderLink,
  signUpOnLoginPage,
  uniqueEmail,
  visibleButton,
  waitForBalance,
  waitForGeneratedImage,
} from './helpers';

test('访客配置到登录生成、历史与详情下载', async ({ page }) => {
  const email = uniqueEmail('journey');
  const subject = '雨夜霓虹下的一把红色雨伞';

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('想象');
  await expect(page.getByText('演示模式').first()).toBeVisible();
  await page.getByRole('link', { name: /免费开始创作/ }).first().click();
  await expect(page).toHaveURL(/#\/studio$/);

  await page.getByLabel('画面主体', { exact: true }).fill(subject);
  await page.getByRole('radio', { name: '电影感', exact: true }).check();
  await page.getByRole('radio', { name: '16:9', exact: true }).check();
  await expect(page.getByTestId('prompt-preview')).toContainText(subject);

  await visibleButton(page, /生成画面/).click();
  await expect(page).toHaveURL(/#\/login$/);
  await signUpOnLoginPage(page, email);
  await expect(page).toHaveURL(/#\/studio$/);
  await expect(page.getByLabel('画面主体', { exact: true })).toHaveValue(subject);
  await expect(page.getByRole('radio', { name: '电影感', exact: true })).toBeChecked();
  await expect(page.getByRole('radio', { name: '16:9', exact: true })).toBeChecked();

  await visibleButton(page, /生成画面/).click();
  await waitForGeneratedImage(page, subject);
  await waitForBalance(page, 4);

  await openHeaderLink(page, '我的作品');
  await expect(page).toHaveURL(/#\/history$/);
  const card = page.getByRole('button', { name: new RegExp(`^查看 ${subject} 的详情`) });
  await expect(card).toBeVisible();
  await card.click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('画面主体');
  await expect(dialog).toContainText(subject);
  await expect(page.getByRole('button', { name: '下载原图', exact: true })).toBeEnabled();
});

test('五次成功后余额为零，第六次只打开升级提示', async ({ page }) => {
  const email = uniqueEmail('credits');
  await page.goto('/#/login');
  await signUpOnLoginPage(page, email);
  await expect(page).toHaveURL(/#\/studio$/);

  let generateRequests = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/functions/v1/generate-image')) {
      generateRequests += 1;
    }
  });

  for (let index = 1; index <= 5; index += 1) {
    const subject = `额度测试作品 ${index}`;
    await page.getByLabel('画面主体', { exact: true }).fill(subject);
    await visibleButton(page, /生成画面/).click();
    await waitForGeneratedImage(page, subject);
    await waitForBalance(page, 5 - index);
    expect(generateRequests).toBe(index);
  }

  const sixthSubject = '不应该发出的第六张作品';
  await page.getByLabel('画面主体', { exact: true }).fill(sixthSubject);
  await visibleButton(page, /生成画面/).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('你的积分已经用完');
  await expect(dialog).toContainText('当前余额：0 积分');
  await waitForBalance(page, 0);
  await expect(page.getByRole('img', { name: `${sixthSubject}的生成结果`, exact: true })).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(generateRequests).toBe(5);

  const comingSoon = dialog.getByRole('button', { name: '即将开放', exact: true });
  await expect(comingSoon).toHaveCount(3);
  for (const button of await comingSoon.all()) await expect(button).toBeDisabled();
  await expect(dialog).not.toContainText(/[$¥￥€£]\s*\d/);
});

test.describe('受保护的测试生图失败', () => {
  test.use({ extraHTTPHeaders: { [TEST_FAILURE_HEADER]: '1' } });

  test('失败后仍为五分并进入历史显示已退回', async ({ page }) => {
    const email = uniqueEmail('refund');
    const subject = '一次受控失败的画面';
    await page.goto('/#/login');
    await signUpOnLoginPage(page, email);
    await expect(page).toHaveURL(/#\/studio$/);

    await page.getByLabel('画面主体', { exact: true }).fill(subject);
    await visibleButton(page, /生成画面/).click();
    await expect(page.getByText('生成失败，1 积分已退回。', { exact: true }).first()).toBeVisible();
    await waitForBalance(page, 5);

    await openHeaderLink(page, '我的作品');
    const card = page.getByRole('button', { name: new RegExp(`^查看 ${subject} 的详情`) });
    await expect(card).toBeVisible();
    await expect(card).toContainText('积分已退回');
  });
});

test('英文界面、草稿刷新和生成提示词保持同一种语言', async ({ page }) => {
  const email = uniqueEmail('english');
  const subject = 'A red umbrella beneath neon rain at night';

  await page.goto('/');
  await page.getByRole('button', { name: /EN · 切换到 English/ }).first().click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('imagination');
  await page.getByRole('link', { name: 'Start creating for free', exact: true }).first().click();
  await expect(page.getByLabel('Main subject', { exact: true })).toBeVisible();

  await page.getByLabel('Main subject', { exact: true }).fill(subject);
  await expect(page.getByTestId('prompt-preview')).toContainText('Create a marketing poster');
  await expect(page.getByTestId('prompt-preview')).toContainText(subject);
  await page.waitForTimeout(350);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByLabel('Main subject', { exact: true })).toHaveValue(subject);
  await expect(page.getByTestId('prompt-preview')).toContainText('Create a marketing poster');

  await visibleButton(page, /Generate image/).click();
  await expect(page).toHaveURL(/#\/login$/);
  await signUpOnLoginPage(page, email, { english: true });
  await expect(page).toHaveURL(/#\/studio$/);
  await expect(page.getByLabel('Main subject', { exact: true })).toHaveValue(subject);
  await expect(page.getByTestId('prompt-preview')).toContainText('Create a marketing poster');

  await visibleButton(page, /Generate image/).click();
  await waitForGeneratedImage(page, subject, true);
  await waitForBalance(page, 4, true);
  await expect(page.getByTestId('prompt-preview')).toContainText('Create a marketing poster');
  await expect(page.getByTestId('prompt-preview')).toContainText(subject);
});

test('匿名访问历史跳到登录，注册后回到历史', async ({ page }) => {
  const email = uniqueEmail('protected');
  await page.goto('/#/history');
  await expect(page).toHaveURL(/#\/login$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('我的作品', { exact: true })).toHaveCount(0);

  await signUpOnLoginPage(page, email);
  await expect(page).toHaveURL(/#\/history$/);
  await expect(page.getByRole('heading', { level: 1, name: '我的作品' })).toBeVisible();
  await expect(page.getByText('这里还没有画面')).toBeVisible();
});
