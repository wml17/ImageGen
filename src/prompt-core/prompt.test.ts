import { describe, expect, it } from 'vitest';
import { AUTO_MAP, buildPrompt, validateGenerationInput, DEFAULT_INPUT, PROMPT_VERSION } from '../../supabase/functions/_shared/prompt-core/index.ts';

function built(overrides: Record<string, unknown> = {}, locale: 'zh' | 'en' = 'zh') {
  const subject = locale === 'en' ? 'a red umbrella under neon lights on a rainy night' : '雨夜霓虹下的红色雨伞';
  const parsed = validateGenerationInput({ ...DEFAULT_INPUT, subject, ...overrides });
  if (!parsed.ok) throw new Error('fixture invalid');
  return buildPrompt(parsed.value, locale);
}

describe('buildPrompt', () => {
  it('中文按用途到画幅的顺序包含主体并固定版本', () => {
    const p = built({ style: 'cinematic', scene: 'outdoors', whitespace: 'top_title', supplement: '不要人物' });
    expect(p.version).toBe(PROMPT_VERSION);
    expect(p.text).toContain('营销海报');
    expect(p.text).toContain('「雨夜霓虹下的红色雨伞」');
    expect(p.text).toContain('顶部标题留白');
    expect(p.text).toContain('不要人物');
    expect(p.text.indexOf('营销海报')).toBeLessThan(p.text.indexOf('雨夜霓虹下的红色雨伞'));
    expect(p.text.indexOf('雨夜霓虹下的红色雨伞')).toBeLessThan(p.text.indexOf('不要人物'));
  });
  it('自动选项解析为具体值', () => {
    expect(built()).toMatchObject({ resolvedStyle: 'minimal_graphic', resolvedScene: 'studio_solid' });
    expect(built({ imageType: 'concept_illustration' })).toMatchObject({ resolvedStyle: 'render_3d', resolvedScene: 'abstract_tech' });
  });
  it.each(Object.entries(AUTO_MAP))('自动匹配映射固定：%s', (imageType, expected) => {
    expect(built({ imageType })).toMatchObject({ resolvedStyle: expected.style, resolvedScene: expected.scene });
  });
  it('英文模板不混入中文并含禁止文字条款', () => {
    const p = built({ imageType: 'avatar_character', whitespace: 'frame_all' }, 'en');
    expect(p.text).toMatch(/^Create an avatar/);
    expect(p.text).toContain('no words, letters, numbers, logos, signatures or watermarks');
    expect(p.text).not.toMatch(/[\u4e00-\u9fff]/);
  });
  it('相同输入得到完全相同的文本', () => expect(built()).toEqual(built()));
  it('英文模板保留用户的中文主体原文', () => {
    const p = built({ subject: '雨夜霓虹下的红色雨伞' }, 'en');
    expect(p.text).toContain('The main subject is "雨夜霓虹下的红色雨伞"');
  });
});
