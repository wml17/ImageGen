import type { ImageType, Locale, NormalizedGenerationInput, SceneId, StyleId } from './types.ts';

export const PROMPT_VERSION = '2027-01-01.1' as const;

type LocalizedText = { readonly zh: string; readonly en: string };
type ResolvedStyle = Exclude<StyleId, 'auto'>;
type ResolvedScene = Exclude<SceneId, 'auto'>;

export interface BuiltPrompt {
  readonly text: string;
  readonly version: typeof PROMPT_VERSION;
  readonly locale: Locale;
  readonly resolvedStyle: ResolvedStyle;
  readonly resolvedScene: ResolvedScene;
}

const IMAGE_TYPE_TEXT: Readonly<Record<ImageType, LocalizedText>> = {
  marketing_poster: { zh: '营销海报', en: 'Create a marketing poster' },
  social_cover: { zh: '社交媒体封面', en: 'Create a social media cover' },
  product_showcase: { zh: '商品展示图', en: 'Create a product showcase image' },
  editorial_image: { zh: '文章配图', en: 'Create an editorial image' },
  concept_illustration: { zh: '概念插画', en: 'Create a concept illustration' },
  wallpaper_background: { zh: '壁纸与背景', en: 'Create a wallpaper and background image' },
  avatar_character: { zh: '头像与角色形象', en: 'Create an avatar and character image' },
};

export const STYLE_TEXT: Readonly<Record<ResolvedStyle, LocalizedText>> = {
  photorealistic: {
    zh: '写实摄影（自然光影、真实材质、克制调色）',
    en: 'photorealistic photography (natural lighting, authentic materials, restrained color grading)',
  },
  cinematic: {
    zh: '电影感（宽银幕式光影层次、叙事氛围、细腻景深）',
    en: 'cinematic styling (layered widescreen lighting, narrative atmosphere, delicate depth of field)',
  },
  minimal_graphic: {
    zh: '极简平面（大面积纯色、清晰几何秩序、克制装饰）',
    en: 'minimal graphic design (large color fields, clear geometric order, restrained decoration)',
  },
  flat_illustration: {
    zh: '扁平插画（概括造型、明快色块、干净轮廓）',
    en: 'flat illustration (simplified shapes, bright color blocks, clean contours)',
  },
  watercolor: {
    zh: '水彩插画（透明叠色、柔和晕染、留白纸纹）',
    en: 'watercolor illustration (transparent washes, soft bleeding, visible paper grain)',
  },
  render_3d: {
    zh: '3D 渲染（圆润体积、细腻材质、柔和棚光）',
    en: '3D render (rounded volume, refined materials, soft studio lighting)',
  },
  retro_print: {
    zh: '复古印刷（有限套色、纸张颗粒、轻微套印质感）',
    en: 'retro print (limited spot colors, paper grain, subtle misregistration)',
  },
};

export const SCENE_TEXT: Readonly<Record<ResolvedScene, LocalizedText>> = {
  studio_solid: {
    zh: '纯色棚拍场景（背景纯净无杂物，柔和均匀布光）',
    en: 'a solid-color studio setting (clean seamless background, soft even lighting)',
  },
  lifestyle: {
    zh: '生活方式场景（自然日常氛围、真实环境细节、轻松叙事感）',
    en: 'a lifestyle setting (natural everyday atmosphere, authentic environmental detail, relaxed storytelling)',
  },
  outdoors: {
    zh: '自然户外场景（自然光、环境纵深、空气与天气质感）',
    en: 'a natural outdoor setting (natural light, environmental depth, convincing air and weather)',
  },
  urban: {
    zh: '城市环境（建筑与街道层次、都市光线、真实空间感）',
    en: 'an urban environment (layered architecture and streets, city light, believable spatial depth)',
  },
  interior: {
    zh: '室内空间（合理空间透视、自然窗光或暖色照明、材质细节）',
    en: 'an interior space (believable perspective, natural window light or warm illumination, rich material detail)',
  },
  abstract_tech: {
    zh: '抽象科技背景（克制几何结构、流动光效、未来感但不过度炫技）',
    en: 'an abstract technology background (restrained geometry, flowing light effects, futuristic without excess)',
  },
};

const WHITESPACE_TEXT: Readonly<Record<NormalizedGenerationInput['whitespace'], LocalizedText>> = {
  none: {
    zh: '不留白，构图完整紧凑，同时保留必要的呼吸空间',
    en: 'no reserved whitespace; keep the composition complete and compact while preserving necessary breathing room around the subject',
  },
  top_title: {
    zh: '顶部标题留白：画面上方保留连续、干净且不过度装饰的标题留白区，不在此区域放置主体或文字',
    en: 'top title whitespace: keep a continuous, clean, uncluttered area across the top for a title, with no subject or lettering placed there',
  },
  bottom_body: {
    zh: '底部文案留白：画面底部保留连续、干净且不过度装饰的文案留白区，不在此区域放置主体或文字',
    en: 'bottom copy whitespace: keep a continuous, clean, uncluttered area across the bottom for later copy, with no subject or lettering placed there',
  },
  split_sides: {
    zh: '左右分栏留白：主体集中在画面一侧，另一侧保留连续、干净的纵向文案留白区，不在此区域放置主体或文字',
    en: 'left/right split whitespace: group the subject on one side and keep a continuous, clean vertical area on the other side for later copy, with no subject or lettering placed there',
  },
  frame_all: {
    zh: '四周留白：主体居中，四周保留均匀、连续、干净的留白边框，不放置主体或文字',
    en: 'whitespace on all sides: center the subject and keep an even, continuous, clean border of open space around it, with no subject or lettering placed there',
  },
};

export const AUTO_MAP: Readonly<Record<ImageType, { readonly style: ResolvedStyle; readonly scene: ResolvedScene }>> = {
  marketing_poster: { style: 'minimal_graphic', scene: 'studio_solid' },
  social_cover: { style: 'cinematic', scene: 'lifestyle' },
  product_showcase: { style: 'photorealistic', scene: 'studio_solid' },
  editorial_image: { style: 'photorealistic', scene: 'lifestyle' },
  concept_illustration: { style: 'render_3d', scene: 'abstract_tech' },
  wallpaper_background: { style: 'cinematic', scene: 'outdoors' },
  avatar_character: { style: 'render_3d', scene: 'studio_solid' },
};

export function buildPrompt(input: NormalizedGenerationInput, locale: Locale): BuiltPrompt {
  const automatic = AUTO_MAP[input.imageType];
  const resolvedStyle = input.style === 'auto' ? automatic.style : input.style;
  const resolvedScene = input.scene === 'auto' ? automatic.scene : input.scene;
  const style = STYLE_TEXT[resolvedStyle];
  const scene = SCENE_TEXT[resolvedScene];
  const whitespace = WHITESPACE_TEXT[input.whitespace];
  const imageType = IMAGE_TYPE_TEXT[input.imageType];

  const text = locale === 'zh'
    ? `请创作一张用于「${imageType.zh}」的图片。画面主体是「${input.subject}」，必须准确保留主体及其关键特征。采用${style.zh}风格，${scene.zh}，注意主体受光、层次与清晰度。构图要求：${whitespace.zh}。除非额外要求明确指定，否则画面中不得出现任何文字、字母、数字、标识、签名或水印。画面比例为 ${input.ratio}。额外要求：${input.supplement || '无'}。`
    : `${imageType.en}. The main subject is "${input.subject}", and its key features must be preserved accurately. Use ${style.en} style, set in ${scene.en}, with careful subject lighting, depth, and clarity. Composition: ${whitespace.en}. Unless the additional requirements explicitly request visible text, the image must contain no words, letters, numbers, logos, signatures or watermarks. Aspect ratio: ${input.ratio}. Additional requirements: ${input.supplement || 'None'}.`;

  return {
    text,
    version: PROMPT_VERSION,
    locale,
    resolvedStyle,
    resolvedScene,
  };
}
