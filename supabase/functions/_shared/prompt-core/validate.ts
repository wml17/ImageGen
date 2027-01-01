import { OPTIONS, isOneOf } from './options.ts';
import type {
  FieldName,
  GenerationInput,
  ImageType,
  RatioId,
  SceneId,
  StyleId,
  ValidationErrorCode,
  ValidationResult,
  WhitespaceId,
} from './types.ts';

type PlainRecord = Record<string, unknown>;

function isPlainRecord(value: unknown): value is PlainRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function textLength(value: string): number {
  return [...value].length;
}

export function validateGenerationInput(raw: unknown): ValidationResult {
  if (!isPlainRecord(raw)) {
    return { ok: false, errors: { imageType: 'INVALID_TYPE' } };
  }

  const errors: Partial<Record<FieldName, ValidationErrorCode>> = {};

  if (!isOneOf(OPTIONS.imageType, raw.imageType)) errors.imageType = 'INVALID_OPTION';
  if (!isOneOf(OPTIONS.ratio, raw.ratio)) errors.ratio = 'INVALID_OPTION';
  if (!isOneOf(OPTIONS.style, raw.style)) errors.style = 'INVALID_OPTION';
  if (!isOneOf(OPTIONS.scene, raw.scene)) errors.scene = 'INVALID_OPTION';
  if (!isOneOf(OPTIONS.whitespace, raw.whitespace)) errors.whitespace = 'INVALID_OPTION';

  let subject = '';
  if (raw.subject === undefined || raw.subject === null) {
    errors.subject = raw.subject === undefined ? 'SUBJECT_REQUIRED' : 'INVALID_TYPE';
  } else if (typeof raw.subject !== 'string') {
    errors.subject = 'INVALID_TYPE';
  } else {
    subject = raw.subject.normalize('NFC').trim();
    const length = textLength(subject);
    if (length === 0) errors.subject = 'SUBJECT_REQUIRED';
    else if (length > 300) errors.subject = 'SUBJECT_TOO_LONG';
  }

  let supplement = '';
  if (raw.supplement !== undefined && raw.supplement !== null) {
    if (typeof raw.supplement !== 'string') {
      errors.supplement = 'INVALID_TYPE';
    } else {
      supplement = raw.supplement.normalize('NFC').trim();
      if (textLength(supplement) > 500) errors.supplement = 'SUPPLEMENT_TOO_LONG';
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const value: GenerationInput = {
    imageType: raw.imageType as ImageType,
    ratio: raw.ratio as RatioId,
    style: raw.style as StyleId,
    scene: raw.scene as SceneId,
    whitespace: raw.whitespace as WhitespaceId,
    subject,
    supplement,
  };
  return { ok: true, value };
}

