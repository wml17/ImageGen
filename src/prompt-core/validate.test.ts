import { describe, expect, it } from 'vitest';
import { DEFAULT_INPUT, validateGenerationInput } from '../../supabase/functions/_shared/prompt-core/index.ts';

describe('validateGenerationInput', () => {
  it('默认值有效且去除主体首尾空白', () => {
    const result = validateGenerationInput({ ...DEFAULT_INPUT, subject: '  暮色中的山脉  ' });
    expect(result).toEqual({ ok: true, value: expect.objectContaining({ subject: '暮色中的山脉', ratio: '1:1' }) });
  });

  it.each([
    [{ ...DEFAULT_INPUT, subject: '   ' }, 'subject', 'SUBJECT_REQUIRED'],
    [{ ...DEFAULT_INPUT, subject: '画'.repeat(301) }, 'subject', 'SUBJECT_TOO_LONG'],
    [{ ...DEFAULT_INPUT, subject: '猫', supplement: '光'.repeat(501) }, 'supplement', 'SUPPLEMENT_TOO_LONG'],
    [{ ...DEFAULT_INPUT, subject: '猫', style: 'oil-paint' }, 'style', 'INVALID_OPTION'],
    [{ ...DEFAULT_INPUT, subject: '猫', ratio: '21:9' }, 'ratio', 'INVALID_OPTION'],
  ])('拒绝非法输入 %#', (raw, field, code) => {
    expect(validateGenerationInput(raw)).toEqual({ ok: false, errors: expect.objectContaining({ [field]: code }) });
  });

  it('300 个主体字符和 500 个补充字符可接受', () => {
    expect(validateGenerationInput({ ...DEFAULT_INPUT, subject: '画'.repeat(300), supplement: '光'.repeat(500) }).ok).toBe(true);
  });

  it('非普通对象返回 INVALID_TYPE', () => {
    for (const raw of [null, undefined, '猫', [], new Date()]) {
      expect(validateGenerationInput(raw)).toEqual({ ok: false, errors: { imageType: 'INVALID_TYPE' } });
    }
  });

  it('缺失的补充要求规范化为空字符串', () => {
    const withoutSupplement: Record<string, unknown> = { ...DEFAULT_INPUT };
    delete withoutSupplement.supplement;
    expect(validateGenerationInput({ ...withoutSupplement, subject: '猫' })).toEqual({
      ok: true,
      value: expect.objectContaining({ supplement: '' }),
    });
  });

  it('文本先做 NFC 规范化，再按 Unicode 码点计数', () => {
    expect(validateGenerationInput({ ...DEFAULT_INPUT, subject: '  Cafe\u0301  ', supplement: '😀'.repeat(500) })).toEqual({
      ok: true,
      value: expect.objectContaining({ subject: 'Café', supplement: '😀'.repeat(500) }),
    });
  });
});
