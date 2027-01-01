import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  openHeaderLink,
  signUpOnLoginPage,
  uniqueEmail,
  visibleButton,
  waitForBalance,
  waitForGeneratedImage,
} from './helpers';

interface ActiveInfo {
  tag: string;
  name: string;
  ariaLabel: string;
  id: string;
  outlineStyle: string;
  chipOutlineStyle: string;
}

async function activeInfo(page: Page): Promise<ActiveInfo> {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!(element instanceof HTMLElement)) {
      return { tag: '', name: '', ariaLabel: '', id: '', outlineStyle: '', chipOutlineStyle: '' };
    }
    const sibling = element instanceof HTMLInputElement && element.type === 'radio'
      ? element.nextElementSibling
      : null;
    return {
      tag: element.tagName,
      name: element.getAttribute('name') ?? '',
      ariaLabel: element.getAttribute('aria-label') ?? '',
      id: element.id,
      outlineStyle: getComputedStyle(element).outlineStyle,
      chipOutlineStyle: sibling ? getComputedStyle(sibling).outlineStyle : '',
    };
  });
}

async function expectNoSeriousViolations(page: Page, surface: string): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations.filter(
    (violation) => violation.impact === 'critical' || violation.impact === 'serious',
  );
  const details = blocking.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target),
  }));
  expect(details, `${surface} has critical/serious axe violations`).toEqual([]);
}

test('首页和登录页没有严重可访问性违规', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expectNoSeriousViolations(page, 'home');

  await page.goto('/#/login');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expectNoSeriousViolations(page, 'login');
});

test('生图页、升级面板和历史详情没有严重可访问性违规', async ({ page }) => {
  const email = uniqueEmail('axe');
  const subject = '无障碍扫描中的暖光山谷';

  await page.goto('/#/login');
  await signUpOnLoginPage(page, email);
  await page.getByLabel('画面主体', { exact: true }).fill(subject);
  await expect(page.getByTestId('prompt-preview')).toContainText(subject);
  await expectNoSeriousViolations(page, 'studio configured');

  await visibleButton(page, /生成画面/).click();
  await waitForGeneratedImage(page, subject);
  await waitForBalance(page, 4);

  const balanceButton = page.getByRole('button', { name: /当前余额 4 积分/ });
  if (!(await balanceButton.isVisible())) {
    await page.getByRole('button', { name: '打开导航菜单', exact: true }).click();
  }
  await balanceButton.click();
  const upgrade = page.getByRole('dialog');
  await expect(upgrade).toBeVisible();
  await expectNoSeriousViolations(page, 'upgrade dialog');
  await page.keyboard.press('Escape');
  await expect(upgrade).toHaveCount(0);

  await openHeaderLink(page, '我的作品');
  const card = page.getByRole('button', { name: new RegExp(`^查看 ${subject} 的详情`) });
  await expect(card).toBeVisible();
  await card.click();
  const detail = page.getByRole('dialog');
  await expect(detail).toBeVisible();
  await expect(detail.getByRole('img', { name: `${subject}的生成结果`, exact: true })).toBeVisible();
  await expectNoSeriousViolations(page, 'history detail');
});

test('只用键盘可选择风格、打开并关闭升级面板且焦点可见并归还', async ({ page }) => {
  const email = uniqueEmail('keyboard');
  await page.goto('/#/login');
  await signUpOnLoginPage(page, email);
  await expect(page.getByLabel('画面主体', { exact: true })).toBeVisible();

  let info = await activeInfo(page);
  for (let step = 0; step < 160 && info.name !== 'style'; step += 1) {
    await page.keyboard.press('Tab');
    info = await activeInfo(page);
  }
  expect(info.name, 'Tab should reach the style radio group').toBe('style');
  expect(info.chipOutlineStyle).not.toBe('none');

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: '写实摄影', exact: true })).toBeChecked();

  let reachedBalance = false;
  for (let step = 0; step < 220; step += 1) {
    info = await activeInfo(page);
    if (info.ariaLabel.startsWith('当前余额 5 积分')) {
      reachedBalance = true;
      break;
    }
    if (info.ariaLabel === '打开导航菜单') {
      await page.keyboard.press('Enter');
      await expect(page.getByRole('button', { name: '关闭导航菜单', exact: true })).toBeVisible();
      continue;
    }
    await page.keyboard.press('Tab');
  }
  expect(reachedBalance, 'Tab should reach the credit badge').toBe(true);
  expect(info.outlineStyle).not.toBe('none');

  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(page.locator('#upgrade-dialog-title')).toBeFocused();
  const titleOutline = await page.locator('#upgrade-dialog-title').evaluate(
    (element) => getComputedStyle(element).outlineStyle,
  );
  expect(titleOutline).not.toBe('none');

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  info = await activeInfo(page);
  expect(info.ariaLabel).toMatch(/^当前余额 5 积分/);
  expect(info.outlineStyle).not.toBe('none');
});
