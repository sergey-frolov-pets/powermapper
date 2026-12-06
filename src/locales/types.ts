/** Упрощённый контракт i18n для панели презентации (копия из code2graph). */
export type LocaleKey = string;

export type TranslateFn = (
  key: LocaleKey,
  params?: Record<string, string | number>,
) => string;
