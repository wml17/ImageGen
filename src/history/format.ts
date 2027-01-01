import type { Locale } from '../../supabase/functions/_shared/prompt-core/index.ts';

export function formatHistoryDate(value: string, locale: Locale): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function optionLabel(
  items: readonly { readonly id: string; readonly zh: string; readonly en: string }[],
  id: string,
  locale: Locale,
): string {
  return items.find((item) => item.id === id)?.[locale] ?? id;
}
