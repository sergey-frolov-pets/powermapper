/**
 * Реактивная локаль приложения: один ref на всю вкладку.
 * Все t() поверх неё реактивны: смена локали обновляет тултипы и подписи.
 */
import { computed, ref } from "vue";
import {
  localeDirection,
  readStoredLocale,
  writeStoredLocale,
  type AppLocale,
} from "@/constants/i18n";

/**
 * Пока пользователь не выбрал язык, оболочка на русском.
 * Иначе каталог тултипов падает в en и в русском UI всплывают английские подписи.
 */
const SHELL_LOCALE: AppLocale = "ru";

const locale = ref<AppLocale>(readStoredLocale() ?? SHELL_LOCALE);

function applyDocumentLocale(next: AppLocale): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = next;
  document.documentElement.dir = localeDirection(next);
}

applyDocumentLocale(locale.value);

export function useAppLocale() {
  const current = computed(() => locale.value);

  function set(next: AppLocale): void {
    locale.value = next;
    writeStoredLocale(next);
    applyDocumentLocale(next);
  }

  return { locale: current, setLocale: set };
}

/** Прямой доступ к текущей локали вне компонентов (composables, core). */
export function getAppLocale(): AppLocale {
  return locale.value;
}
