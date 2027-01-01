import { expect, it } from 'vitest';
import { OPTIONS, RATIOS, DEFAULT_INPUT } from '../../supabase/functions/_shared/prompt-core/index.ts';

it('包含规格中的全部选项与默认值', () => {
  expect(OPTIONS.imageType.map(x => x.id)).toEqual(['marketing_poster','social_cover','product_showcase','editorial_image','concept_illustration','wallpaper_background','avatar_character']);
  expect(OPTIONS.ratio.map(x => x.id)).toEqual(['1:1','4:5','3:4','3:2','16:9','9:16']);
  expect(OPTIONS.style).toHaveLength(8);
  expect(OPTIONS.scene).toHaveLength(7);
  expect(OPTIONS.whitespace).toHaveLength(5);
  expect(DEFAULT_INPUT).toMatchObject({ imageType: 'marketing_poster', ratio: '1:1', style: 'auto', scene: 'auto', whitespace: 'none' });
  expect(RATIOS['9:16']).toEqual({ width: 720, height: 1280 });
});
