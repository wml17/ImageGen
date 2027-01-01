import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n/I18nProvider';
import { HomePage } from './HomePage';

function renderHome() {
  return render(
    <I18nProvider>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe('HomePage', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = '';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('展示唯一主标题、免费创作入口与明示的演示素材', () => {
    renderHome();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: '想象，值得更好的画面。' })).toBeInTheDocument();

    const studioLinks = screen.getAllByRole('link', { name: '免费开始创作' });
    expect(studioLinks.length).toBeGreaterThanOrEqual(1);
    expect(studioLinks[0]).toHaveAttribute('href', '/studio');
    expect(screen.getAllByText(/新用户送 5 积分/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/演示素材/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('演示模式').length).toBeGreaterThanOrEqual(1);

    const heroImage = screen.getByRole('img', { name: '暮色中被暖光照亮的山峦与湖泊' });
    expect(heroImage.getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
  });

  it('按顺序展示三个创作步骤', () => {
    renderHome();
    const steps = within(screen.getByRole('region', { name: '三步，把脑海里的画面说出来' }));
    const items = steps.getAllByRole('listitem');

    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('勾选要求');
    expect(items[0]).toHaveTextContent('01');
    expect(items[1]).toHaveTextContent('生成专业提示词');
    expect(items[1]).toHaveTextContent('02');
    expect(items[2]).toHaveTextContent('得到画面');
    expect(items[2]).toHaveTextContent('03');
  });

  it('点击“看看如何生成”滚动到步骤区且不占用路由哈希', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }));
    renderHome();

    const hashBefore = window.location.hash;
    fireEvent.click(screen.getByRole('button', { name: '看看如何生成' }));

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(scrollIntoView.mock.contexts[0]).toBe(document.getElementById('how-it-works'));
    expect(window.location.hash).toBe(hashBefore);
  });

  it('减少动态效果时立即滚动到步骤区', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
    renderHome();

    fireEvent.click(screen.getByRole('button', { name: '看看如何生成' }));

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
  });

  it('切换英文后更新标题、按钮、步骤与文档语言', () => {
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: /切换到 English/ }));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your imagination deserves a better image.');
    expect(screen.getAllByRole('link', { name: 'Start creating for free' }).length).toBeGreaterThanOrEqual(1);
    const steps = within(screen.getByRole('region', { name: 'Three steps from thought to picture' }));
    expect(steps.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('Choose your requirements'),
      expect.stringContaining('Build a professional prompt'),
      expect.stringContaining('Get the image'),
    ]);
    expect(document.documentElement.lang).toBe('en');
  });

  it('只使用原生链接和按钮作为交互元素，并隐藏装饰图形', () => {
    const { container } = renderHome();

    expect(container.querySelectorAll('a, button').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('[role="button"]:not(button)')).toHaveLength(0);
    expect(container.querySelectorAll('[onclick]')).toHaveLength(0);
    for (const svg of container.querySelectorAll('svg')) {
      expect(svg).toHaveAttribute('aria-hidden', 'true');
    }
  });
});
