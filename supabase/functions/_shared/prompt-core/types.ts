export type Locale = 'zh' | 'en';

export type ImageType =
  | 'marketing_poster'
  | 'social_cover'
  | 'product_showcase'
  | 'editorial_image'
  | 'concept_illustration'
  | 'wallpaper_background'
  | 'avatar_character';

export type RatioId = '1:1' | '4:5' | '3:4' | '3:2' | '16:9' | '9:16';

export type StyleId =
  | 'auto'
  | 'photorealistic'
  | 'cinematic'
  | 'minimal_graphic'
  | 'flat_illustration'
  | 'watercolor'
  | 'render_3d'
  | 'retro_print';

export type SceneId =
  | 'auto'
  | 'studio_solid'
  | 'lifestyle'
  | 'outdoors'
  | 'urban'
  | 'interior'
  | 'abstract_tech';

export type WhitespaceId = 'none' | 'top_title' | 'bottom_body' | 'split_sides' | 'frame_all';

export interface GenerationInput {
  imageType: ImageType;
  ratio: RatioId;
  style: StyleId;
  scene: SceneId;
  whitespace: WhitespaceId;
  subject: string;
  supplement: string;
}

export type NormalizedGenerationInput = GenerationInput;

export type FieldName = keyof GenerationInput;

export type ValidationErrorCode =
  | 'SUBJECT_REQUIRED'
  | 'SUBJECT_TOO_LONG'
  | 'SUPPLEMENT_TOO_LONG'
  | 'INVALID_OPTION'
  | 'INVALID_TYPE';

export type ValidationResult =
  | { ok: true; value: NormalizedGenerationInput }
  | { ok: false; errors: Partial<Record<FieldName, ValidationErrorCode>> };
