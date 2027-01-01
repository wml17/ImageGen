import { expect, type Locator, type Page } from '@playwright/test';

export const TEST_PASSWORD = 'Test-pass-2027';

let sequence = 0;

export function uniqueEmail(prefix: string): string {
  sequence += 1;
  return `e2e-${prefix}-${Date.now()}-${sequence}-${Math.random().toString(36).slice(2, 8)}@example.invalid`;
}

export function visibleButton(page: Page, name: string | RegExp): Locator {
  return page.getByRole('button', { name }).filter({ visible: true });
}

export async function openHeaderLink(
  page: Page,
  linkName: string,
  menuName = '打开导航菜单',
): Promise<void> {
  const menu = page.getByRole('button', { name: menuName, exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('link', { name: linkName, exact: true }).click();
}

export async function signUpOnLoginPage(
  page: Page,
  email: string,
  options: { english?: boolean } = {},
): Promise<void> {
  const english = options.english === true;
  await page
    .getByRole('button', {
      name: english ? 'New here? Create an account' : '还没有账号？去注册',
      exact: true,
    })
    .click();
  await page.getByLabel(english ? 'Email' : '邮箱', { exact: true }).fill(email);
  await page.getByLabel(english ? 'Password' : '密码', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: english ? 'Sign up' : '注册', exact: true }).click();
  await expect(page).toHaveURL(/#\/(?:studio|history)$/);
}

export async function waitForBalance(
  page: Page,
  count: number,
  english = false,
): Promise<void> {
  const name = english
    ? new RegExp(`Current balance: ${count} credits`)
    : new RegExp(`当前余额 ${count} 积分`);
  const badge = page.getByRole('button', { name });
  const mobileBalance = page.locator('.studio-mobile-balance');
  await expect.poll(async () => (await badge.isVisible()) || (await mobileBalance.isVisible())).toBe(true);
  if (await badge.isVisible()) {
    await expect(badge).toBeVisible();
  } else {
    await expect(mobileBalance).toContainText(english ? `${count} credits` : `${count} 积分`);
  }
}

export async function waitForGeneratedImage(
  page: Page,
  subject: string,
  english = false,
): Promise<void> {
  const name = english ? `Generated result for ${subject}` : `${subject}的生成结果`;
  await expect(page.getByRole('img', { name, exact: true })).toBeVisible({ timeout: 15_000 });
}
