/**
 * Реактивная локаль приложения: один ref на всю вкладку.
 * Все t() поверх неё реактивны: смена локали обновляет тултипы и подписи.
 */
import { computed, ref } from "vue";
import {
  readStoredLocale,
  writeStoredLocale,
  type AppLocale,
} from "@/constants/i18n";

/**
 * Оболочка на русском, пока нет переключателя языка (BL-179).
 * Иначе каталог тултипов падает в en и в русском UI всплывают английские подписи.
 */
const SHELL_LOCALE: AppLocale = "ru";

const locale = ref<AppLocale>(readStoredLocale() ?? SHELL_LOCALE);

export function useAppLocale() {
  const current = computed(() => locale.value);

  function set(next: AppLocale): void {
    locale.value = next;
    writeStoredLocale(next);
  }

  return { locale: current, setLocale: set };
}

/** Прямой доступ к текущей локали вне компонентов (composables, core). */
export function getAppLocale(): AppLocale {
  return locale.value;
}
