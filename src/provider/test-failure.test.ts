import { describe, expect, it } from 'vitest';
import { shouldInjectTestFailure } from '../../supabase/functions/_shared/test-failure.ts';

describe('shouldInjectTestFailure', () => {
  it('only enables the guarded failure when both server flag and header are exactly 1', () => {
    expect(shouldInjectTestFailure('1', '1')).toBe(true);
  });

  it.each([
    [undefined, '1'],
    ['', '1'],
    ['0', '1'],
    ['true', '1'],
    ['1', null],
    ['1', '0'],
    ['1', 'true'],
  ] as const)('never injects for flag=%j header=%j', (flag, header) => {
    expect(shouldInjectTestFailure(flag, header)).toBe(false);
  });
});
