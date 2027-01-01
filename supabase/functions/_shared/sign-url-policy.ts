export interface SignedUrlGeneration {
  userId: string;
  status: string;
  resultPath: string | null;
}

export type SignedUrlDecision =
  | { allowed: true }
  | { allowed: false; reason: 'NOT_FOUND' | 'UNAUTHORIZED' };

export function canSignGenerationUrl(
  generation: SignedUrlGeneration,
  requesterId: string,
): SignedUrlDecision {
  if (generation.userId !== requesterId) {
    return { allowed: false, reason: 'UNAUTHORIZED' };
  }
  if (generation.status !== 'succeeded' || !generation.resultPath) {
    return { allowed: false, reason: 'NOT_FOUND' };
  }
  return { allowed: true };
}
