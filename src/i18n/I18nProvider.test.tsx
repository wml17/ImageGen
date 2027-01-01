import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { I18nProvider, useI18n } from './I18nProvider';

function Probe() {
  const { t, setLocale } = useI18n();
  return (
    <>
      <p>{t('nav.studio')}</p>
      <p>{t('common.credits', { count: 4 })}</p>
      <button onClick={() => setLocale('en')}>EN</button>
    </>
  );
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.lang = 'zh-CN';
});

it('默认中文，可切换英文并保存偏好', () => {
  const { unmount } = render(
    <I18nProvider>
      <Probe />
    </I18nProvider>,
  );

  expect(screen.getByText('开始创作')).toBeInTheDocument();
  expect(screen.getByText('4 积分')).toBeInTheDocument();
  expect(document.documentElement.lang).toBe('zh-CN');

  fireEvent.click(screen.getByText('EN'));

  expect(screen.getByText('Create')).toBeInTheDocument();
  expect(screen.getByText('4 credits')).toBeInTheDocument();
  expect(localStorage.getItem('inkglow:locale')).toBe('en');
  expect(document.documentElement.lang).toBe('en');

  unmount();
  render(
    <I18nProvider>
      <Probe />
    </I18nProvider>,
  );
  expect(screen.getByText('Create')).toBeInTheDocument();
});

it('忽略非法存储值并回退中文', () => {
  localStorage.setItem('inkglow:locale', 'fr');
  render(
    <I18nProvider>
      <Probe />
    </I18nProvider>,
  );
  expect(screen.getByText('开始创作')).toBeInTheDocument();
});
