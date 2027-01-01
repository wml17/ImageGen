import { describe, expect, it } from 'vitest';
import { canSignGenerationUrl } from '../../supabase/functions/_shared/sign-url-policy.ts';

describe('canSignGenerationUrl', () => {
  it('允许本人已成功且有结果路径的记录', () => {
    expect(
      canSignGenerationUrl(
        { userId: 'u1', status: 'succeeded', resultPath: 'u1/g1.svg' },
        'u1',
      ),
    ).toEqual({ allowed: true });
  });

  it('拒绝非本人记录', () => {
    expect(
      canSignGenerationUrl(
        { userId: 'u1', status: 'succeeded', resultPath: 'u1/g1.svg' },
        'u2',
      ),
    ).toEqual({ allowed: false, reason: 'UNAUTHORIZED' });
  });

  it('拒绝未成功记录', () => {
    expect(
      canSignGenerationUrl(
        { userId: 'u1', status: 'processing', resultPath: null },
        'u1',
      ),
    ).toEqual({ allowed: false, reason: 'NOT_FOUND' });
  });

  it('拒绝缺少结果路径的记录', () => {
    expect(
      canSignGenerationUrl(
        { userId: 'u1', status: 'succeeded', resultPath: null },
        'u1',
      ),
    ).toEqual({ allowed: false, reason: 'NOT_FOUND' });
  });
});
