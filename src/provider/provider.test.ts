import { describe, expect, it } from 'vitest';
import { mockProvider, ProviderError, renderDemoSvg } from '../../supabase/functions/_shared/provider.ts';

describe('mockProvider', () => {
  it('按目标比例返回自包含 SVG 且尺寸一致', async () => {
    const image = await mockProvider.generate({
      generationId: 'g-1',
      ratio: '16:9',
      imageType: 'wallpaper_background',
      prompt: '<script>alert(1)</script>',
      idempotencyKey: 'g-1',
    });

    expect(image).toMatchObject({
      mimeType: 'image/svg+xml',
      width: 1280,
      height: 720,
      providerJobId: 'mock:g-1',
    });

    const svg = new TextDecoder().decode(image.bytes);
    expect(svg).toContain('viewBox="0 0 1280 720"');
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('alert');
  });

  it('同一类型和比例总是返回相同字节', () => {
    expect(renderDemoSvg({ imageType: 'avatar_character', ratio: '3:4' })).toBe(
      renderDemoSvg({ imageType: 'avatar_character', ratio: '3:4' }),
    );
  });

  it('ProviderError 保留是否可重试', () => {
    expect(new ProviderError('TIMEOUT', true).retryable).toBe(true);
    expect(new ProviderError('REJECTED', false).retryable).toBe(false);
  });
});

describe('renderDemoSvg', () => {
  it('输出可访问的原创 SVG 标题并支持所有图片类型和比例', () => {
    const pairs = [
      ['marketing_poster', '1:1', 1024, 1024],
      ['social_cover', '4:5', 1024, 1280],
      ['product_showcase', '3:4', 960, 1280],
      ['editorial_image', '3:2', 1200, 800],
      ['concept_illustration', '16:9', 1280, 720],
      ['wallpaper_background', '9:16', 720, 1280],
      ['avatar_character', '1:1', 1024, 1024],
    ] as const;

    for (const [imageType, ratio, width, height] of pairs) {
      const svg = renderDemoSvg({ imageType, ratio });
      expect(svg).toContain('<title>INKGLOW demo artwork</title>');
      expect(svg).toContain('role="img"');
      expect(svg).toContain(`width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"`);
      expect(svg).not.toMatch(/<script|onload=|onerror=/i);
    }
  });
});
