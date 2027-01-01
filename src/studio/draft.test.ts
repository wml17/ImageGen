import { beforeEach, expect, it } from 'vitest';
import { DEFAULT_INPUT } from '../../supabase/functions/_shared/prompt-core/index.ts';
import { claimGuestDraft, clearDraft, loadDraft, saveDraft } from './draft';

beforeEach(() => localStorage.clear());

it('访客草稿登录后只迁移一次并清除公共副本', () => {
  localStorage.setItem('inkglow:locale', 'en');
  saveDraft({ ...DEFAULT_INPUT, subject: '雨中的橘猫', style: 'cinematic' });
  expect(loadDraft()).toMatchObject({ subject: '雨中的橘猫', style: 'cinematic' });
  expect(claimGuestDraft('user-1')).toMatchObject({ subject: '雨中的橘猫' });
  expect(localStorage.getItem('inkglow:draft:guest')).toBeNull();
  expect(loadDraft('user-1')).toMatchObject({ subject: '雨中的橘猫' });
  clearDraft('user-1');
});

it('损坏的本地 JSON 被忽略而不是使页面崩溃', () => {
  localStorage.setItem('inkglow:draft:guest', '{bad');
  expect(loadDraft()).toBeNull();
});

it('claimGuestDraft 保留已有用户草稿并清理访客副本', () => {
  saveDraft({ ...DEFAULT_INPUT, subject: '访客内容' });
  saveDraft({ ...DEFAULT_INPUT, subject: '用户已有内容' }, 'user-2');
  expect(claimGuestDraft('user-2')).toMatchObject({ subject: '用户已有内容' });
  expect(loadDraft('user-2')).toMatchObject({ subject: '用户已有内容' });
  expect(localStorage.getItem('inkglow:draft:guest')).toBeNull();
});
