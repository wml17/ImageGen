import { RATIOS } from './prompt-core/index.ts';
import type { ImageType, RatioId } from './prompt-core/index.ts';

export interface GenerateImageInput {
  generationId: string;
  ratio: RatioId;
  imageType: ImageType;
  prompt: string;
  idempotencyKey: string;
}

export interface GeneratedImage {
  bytes: Uint8Array;
  mimeType: 'image/svg+xml';
  width: number;
  height: number;
  providerJobId: string;
}

export interface ImageProvider {
  readonly mode: 'mock' | 'live';
  generate(input: GenerateImageInput): Promise<GeneratedImage>;
}

export class ProviderError extends Error {
  constructor(
    public readonly code: string,
    public readonly retryable: boolean,
  ) {
    super(code);
    this.name = 'ProviderError';
  }
}

interface DemoPalette {
  readonly top: string;
  readonly bottom: string;
  readonly glow: string;
  readonly far: string;
  readonly middle: string;
  readonly near: string;
  readonly line: string;
  readonly accent: string;
  readonly ink: string;
}

const PALETTES: Readonly<Record<ImageType, DemoPalette>> = {
  marketing_poster: {
    top: '#2b1610', bottom: '#8e3926', glow: '#ffd17a', far: '#8e4938', middle: '#4a2530', near: '#17141b', line: '#ffd9a0', accent: '#ff7847', ink: '#fff2d7',
  },
  social_cover: {
    top: '#101a30', bottom: '#28535c', glow: '#ffcb73', far: '#385b74', middle: '#1b3b51', near: '#0c1d2b', line: '#bde3dc', accent: '#ff8a5c', ink: '#fff2d2',
  },
  product_showcase: {
    top: '#18302e', bottom: '#3f7068', glow: '#f4dba9', far: '#6c9b8d', middle: '#315f59', near: '#102724', line: '#d8eee2', accent: '#ffbf69', ink: '#fff7e5',
  },
  editorial_image: {
    top: '#172556', bottom: '#3156d9', glow: '#ffd14f', far: '#4969dc', middle: '#263f9d', near: '#111d4a', line: '#dbe3ff', accent: '#ff6f59', ink: '#fffbe8',
  },
  concept_illustration: {
    top: '#10130e', bottom: '#2a3524', glow: '#d1ff57', far: '#536846', middle: '#293822', near: '#11170f', line: '#dfffa5', accent: '#ff8f66', ink: '#f4ffd8',
  },
  wallpaper_background: {
    top: '#0d1a20', bottom: '#244d58', glow: '#ffbe66', far: '#426f77', middle: '#1d414b', near: '#0a171c', line: '#c8e9e3', accent: '#ff7847', ink: '#fff5df',
  },
  avatar_character: {
    top: '#15182b', bottom: '#293860', glow: '#62d7ff', far: '#476da8', middle: '#2b437d', near: '#12162e', line: '#d9edff', accent: '#ff6b57', ink: '#fff2ed',
  },
};

const round = (value: number): number => Math.round(value * 100) / 100;

/**
 * Render deterministic, project-owned demo artwork. The function accepts no
 * user text, so the generated SVG cannot contain prompt markup or scripts.
 */
export function renderDemoSvg(input: { imageType: ImageType; ratio: RatioId }): string {
  const { width, height } = RATIOS[input.ratio];
  const palette = PALETTES[input.imageType];
  const w = width;
  const h = height;
  const shortSide = Math.min(w, h);
  const glowX = round(w * 0.72);
  const glowY = round(h * 0.27);
  const glowRadius = round(shortSide * 0.25);
  const far = `M0 ${round(h * 0.58)} L${round(w * 0.18)} ${round(h * 0.4)} L${round(w * 0.36)} ${round(h * 0.55)} L${round(w * 0.58)} ${round(h * 0.32)} L${round(w * 0.82)} ${round(h * 0.52)} L${w} ${round(h * 0.42)} L${w} ${h} L0 ${h} Z`;
  const middle = `M0 ${round(h * 0.69)} L${round(w * 0.15)} ${round(h * 0.57)} L${round(w * 0.3)} ${round(h * 0.66)} L${round(w * 0.48)} ${round(h * 0.48)} L${round(w * 0.68)} ${round(h * 0.67)} L${round(w * 0.86)} ${round(h * 0.54)} L${w} ${round(h * 0.63)} L${w} ${h} L0 ${h} Z`;
  const near = `M0 ${round(h * 0.82)} C${round(w * 0.18)} ${round(h * 0.72)} ${round(w * 0.28)} ${round(h * 0.84)} ${round(w * 0.48)} ${round(h * 0.76)} C${round(w * 0.68)} ${round(h * 0.68)} ${round(w * 0.82)} ${round(h * 0.8)} ${w} ${round(h * 0.72)} L${w} ${h} L0 ${h} Z`;
  const mark = round(shortSide * 0.034);
  const markX = round(w - shortSide * 0.12);
  const markY = round(shortSide * 0.12);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">`
    + `<title>INKGLOW demo artwork</title>`
    + `<defs>`
    + `<linearGradient id="inkglow-sky" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="${palette.top}"/><stop offset="1" stop-color="${palette.bottom}"/></linearGradient>`
    + `<radialGradient id="inkglow-glow"><stop offset="0" stop-color="${palette.glow}" stop-opacity="0.96"/><stop offset="0.46" stop-color="${palette.glow}" stop-opacity="0.42"/><stop offset="1" stop-color="${palette.glow}" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="inkglow-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${palette.ink}" stop-opacity="0"/><stop offset="1" stop-color="${palette.ink}" stop-opacity="0.78"/></linearGradient>`
    + `<pattern id="inkglow-grid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="${palette.line}" stroke-opacity="0.09" stroke-width="1"/></pattern>`
    + `</defs>`
    + `<rect width="${w}" height="${h}" fill="url(#inkglow-sky)"/>`
    + `<rect width="${w}" height="${h}" fill="url(#inkglow-grid)"/>`
    + `<circle cx="${glowX}" cy="${glowY}" r="${glowRadius}" fill="url(#inkglow-glow)"/>`
    + `<circle cx="${glowX}" cy="${glowY}" r="${round(glowRadius * 0.29)}" fill="${palette.glow}" fill-opacity="0.84"/>`
    + `<path d="${far}" fill="${palette.far}" fill-opacity="0.78"/>`
    + `<path d="${middle}" fill="${palette.middle}" fill-opacity="0.94"/>`
    + `<path d="${near}" fill="${palette.near}"/>`
    + `<path d="${near}" fill="url(#inkglow-shade)" fill-opacity="0.5"/>`
    + `<g transform="translate(${markX} ${markY}) rotate(45)" fill="none" stroke="${palette.ink}" stroke-width="${round(mark * 0.18)}" stroke-opacity="0.72"><rect x="${-mark}" y="${-mark}" width="${mark * 2}" height="${mark * 2}" rx="${round(mark * 0.18)}"/><circle r="${round(mark * 0.32)}" fill="${palette.accent}" stroke="none"/></g>`
    + `</svg>`;
}

const encoder = new TextEncoder();

export const mockProvider: ImageProvider = {
  mode: 'mock',
  async generate(input: GenerateImageInput): Promise<GeneratedImage> {
    const { width, height } = RATIOS[input.ratio];
    const svg = renderDemoSvg({ imageType: input.imageType, ratio: input.ratio });
    return {
      bytes: encoder.encode(svg),
      mimeType: 'image/svg+xml',
      width,
      height,
      providerJobId: `mock:${input.generationId}`,
    };
  },
};
