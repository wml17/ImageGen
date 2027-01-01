import { describe, expect, it } from 'vitest';
import { toPublicSignedUrl } from '../../supabase/functions/_shared/public-url.ts';

describe('toPublicSignedUrl', () => {
  it('rewrites an internal Docker origin while preserving the signed path and token', () => {
    const signed = 'http://kong:8000/storage/v1/object/sign/generations/u/g.svg?token=abc.def.ghi&download=1';
    expect(toPublicSignedUrl(signed, 'http://127.0.0.1:54321')).toBe(
      'http://127.0.0.1:54321/storage/v1/object/sign/generations/u/g.svg?token=abc.def.ghi&download=1',
    );
  });

  it('uses the configured project origin for relative or already-public URLs', () => {
    expect(toPublicSignedUrl('/storage/v1/object/sign/g.svg?token=abc', 'https://demo.supabase.co/')).toBe(
      'https://demo.supabase.co/storage/v1/object/sign/g.svg?token=abc',
    );
    expect(toPublicSignedUrl('https://demo.supabase.co/storage/v1/object/sign/g.svg?token=abc', 'https://demo.supabase.co')).toBe(
      'https://demo.supabase.co/storage/v1/object/sign/g.svg?token=abc',
    );
  });
});
