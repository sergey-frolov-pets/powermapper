import { computed, ref } from "vue";
import { translatePresentation, type TranslateFn } from "@/core/present/locale";

/** Локаль презентации: сейчас только ru (BL-179 — полный i18n позже). */
export function useLocale() {
  const locale = ref("ru");
  const t: TranslateFn = (key, params) => translatePresentation(key, params);
  return {
    locale,
    t,
    dir: computed(() => "ltr" as const),
  };
}
