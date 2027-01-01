import type { GenerationInput, ImageType, RatioId, SceneId, StyleId, WhitespaceId } from './types.ts';

export interface OptionItem<T extends string> {
  readonly id: T;
  readonly zh: string;
  readonly en: string;
}

const option = <T extends string>(id: T, zh: string, en: string): OptionItem<T> => ({ id, zh, en });

const imageType: readonly OptionItem<ImageType>[] = [
  option('marketing_poster', '营销海报', 'Marketing poster'),
  option('social_cover', '社交媒体封面', 'Social media cover'),
  option('product_showcase', '商品展示图', 'Product showcase'),
  option('editorial_image', '文章配图', 'Editorial image'),
  option('concept_illustration', '概念插画', 'Concept illustration'),
  option('wallpaper_background', '壁纸与背景', 'Wallpaper and background'),
  option('avatar_character', '头像与角色形象', 'Avatar and character'),
];

const ratio: readonly OptionItem<RatioId>[] = [
  option('1:1', '1:1', '1:1'),
  option('4:5', '4:5', '4:5'),
  option('3:4', '3:4', '3:4'),
  option('3:2', '3:2', '3:2'),
  option('16:9', '16:9', '16:9'),
  option('9:16', '9:16', '9:16'),
];

const style: readonly OptionItem<StyleId>[] = [
  option('auto', '自动匹配', 'Auto match'),
  option('photorealistic', '写实摄影', 'Photorealistic'),
  option('cinematic', '电影感', 'Cinematic'),
  option('minimal_graphic', '极简平面', 'Minimal graphic'),
  option('flat_illustration', '扁平插画', 'Flat illustration'),
  option('watercolor', '水彩插画', 'Watercolor illustration'),
  option('render_3d', '3D 渲染', '3D render'),
  option('retro_print', '复古印刷', 'Retro print'),
];

const scene: readonly OptionItem<SceneId>[] = [
  option('auto', '自动匹配', 'Auto match'),
  option('studio_solid', '纯色棚拍', 'Solid studio backdrop'),
  option('lifestyle', '生活方式场景', 'Lifestyle scene'),
  option('outdoors', '自然户外', 'Natural outdoors'),
  option('urban', '城市环境', 'Urban environment'),
  option('interior', '室内空间', 'Interior space'),
  option('abstract_tech', '抽象科技背景', 'Abstract technology background'),
];

const whitespace: readonly OptionItem<WhitespaceId>[] = [
  option('none', '不留白', 'No reserved whitespace'),
  option('top_title', '顶部标题留白', 'Top title space'),
  option('bottom_body', '底部文案留白', 'Bottom copy space'),
  option('split_sides', '左右分栏留白', 'Left/right split space'),
  option('frame_all', '四周留白', 'Whitespace on all sides'),
];

export const OPTIONS = { imageType, ratio, style, scene, whitespace } as const;

export const RATIOS: Readonly<Record<RatioId, { readonly width: number; readonly height: number }>> = {
  '1:1': { width: 1024, height: 1024 },
  '4:5': { width: 1024, height: 1280 },
  '3:4': { width: 960, height: 1280 },
  '3:2': { width: 1200, height: 800 },
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
};

export const DEFAULT_INPUT: Readonly<GenerationInput> = {
  imageType: 'marketing_poster',
  ratio: '1:1',
  style: 'auto',
  scene: 'auto',
  whitespace: 'none',
  subject: '',
  supplement: '',
};

export function isOneOf<T extends string>(items: readonly OptionItem<T>[], value: unknown): value is T {
  return typeof value === 'string' && items.some((item) => item.id === value);
}
