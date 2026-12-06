export const SUPPORTED_LOCALES = [
  "en",
  "ru",
  "es",
  "zh",
  "ja",
  "hi",
  "pt",
  "de",
  "ar",
] as const;

export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export const STORAGE_KEY_LOCALE = "powermapper.locale";
/** Старый ключ code2graph — читаем один раз при миграции. */
const LEGACY_STORAGE_KEY_LOCALE = "code2graph-locale";

export const DEFAULT_LOCALE: AppLocale = "en";

const RTL_LOCALES = ["ar"] as const satisfies readonly AppLocale[];

export function isAppLocale(value: string): value is AppLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/** Читает locale: новый ключ, иначе legacy; при находке legacy — переносит. */
export function readStoredLocale(): AppLocale | null {
  if (typeof localStorage === "undefined") return null;
  const fresh = localStorage.getItem(STORAGE_KEY_LOCALE);
  if (fresh && isAppLocale(fresh)) return fresh;
  const legacy = localStorage.getItem(LEGACY_STORAGE_KEY_LOCALE);
  if (legacy && isAppLocale(legacy)) {
    localStorage.setItem(STORAGE_KEY_LOCALE, legacy);
    localStorage.removeItem(LEGACY_STORAGE_KEY_LOCALE);
    return legacy;
  }
  return null;
}

export function writeStoredLocale(locale: AppLocale): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(STORAGE_KEY_LOCALE, locale);
  localStorage.removeItem(LEGACY_STORAGE_KEY_LOCALE);
}

export function localeDirection(locale: AppLocale): "ltr" | "rtl" {
  return (RTL_LOCALES as readonly string[]).includes(locale) ? "rtl" : "ltr";
}

export const LOCALE_LABELS: Record<AppLocale, string> = {
  en: "English",
  ru: "Русский",
  es: "Español",
  zh: "中文",
  ja: "日本語",
  hi: "हिन्दी",
  pt: "Português",
  de: "Deutsch",
  ar: "العربية",
};
