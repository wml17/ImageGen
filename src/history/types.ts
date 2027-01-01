import type { GenerationRow, GenerationStatus } from '../lib/types';

/** Narrow view model for history UI; database-only metadata never crosses this boundary. */
export interface HistoryItem {
  id: string;
  status: GenerationStatus;
  subject: string;
  supplement: string;
  imageType: GenerationRow['image_type'];
  ratio: GenerationRow['ratio'];
  style: GenerationRow['style'];
  scene: GenerationRow['scene'];
  whitespace: GenerationRow['whitespace'];
  prompt: string;
  promptVersion: string;
  hasResult: boolean;
  resultMime: string | null;
  resultWidth: number | null;
  resultHeight: number | null;
  errorCode: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export function toHistoryItem(row: GenerationRow): HistoryItem {
  return {
    id: row.id,
    status: row.status,
    subject: row.subject,
    supplement: row.supplement,
    imageType: row.image_type,
    ratio: row.ratio,
    style: row.style,
    scene: row.scene,
    whitespace: row.whitespace,
    prompt: row.prompt,
    promptVersion: row.prompt_version,
    hasResult: Boolean(row.result_path),
    resultMime: row.result_mime,
    resultWidth: row.result_width,
    resultHeight: row.result_height,
    errorCode: row.error_code,
    createdAt: row.created_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  };
}
