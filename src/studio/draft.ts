import {
  DEFAULT_INPUT,
  type GenerationInput,
  validateGenerationInput,
} from '../../supabase/functions/_shared/prompt-core/index.ts';

const GUEST_KEY = 'inkglow:draft:guest';

function userKey(userId: string): string {
  return `inkglow:draft:user:${userId}`;
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function pickInput(input: GenerationInput): GenerationInput {
  return {
    imageType: input.imageType,
    ratio: input.ratio,
    style: input.style,
    scene: input.scene,
    whitespace: input.whitespace,
    subject: input.subject,
    supplement: input.supplement,
  };
}

export function saveDraft(input: GenerationInput, userId?: string): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(userId ? userKey(userId) : GUEST_KEY, JSON.stringify(pickInput(input)));
  } catch {
    // Quota or privacy errors must not break the generation flow.
  }
}

export function loadDraft(userId?: string): GenerationInput | null {
  const store = storage();
  if (!store) return null;

  try {
    const raw = store.getItem(userId ? userKey(userId) : GUEST_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const result = validateGenerationInput(parsed);
    return result.ok ? result.value : null;
  } catch {
    return null;
  }
}

export function clearDraft(userId?: string): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(userId ? userKey(userId) : GUEST_KEY);
  } catch {
    // Ignore storage failures while clearing.
  }
}

export function claimGuestDraft(userId: string): GenerationInput | null {
  const existingUserDraft = loadDraft(userId);
  const guestDraft = loadDraft();
  clearDraft();

  if (existingUserDraft) return existingUserDraft;

  if (!guestDraft) return null;

  saveDraft(guestDraft, userId);
  return guestDraft;
}

export const DEFAULT_DRAFT: GenerationInput = DEFAULT_INPUT;
