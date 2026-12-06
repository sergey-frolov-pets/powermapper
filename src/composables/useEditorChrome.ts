/**
 * Оболочка редактора: тема, вид карточки, drawer, coarse-pointer, статусная строка (R1c).
 */
import { computed, onMounted, onScopeDispose, ref, watch, watchEffect, type Ref } from "vue";
import { CARD_VIEWS, type CardView } from "@/core/layout";
import { applyTheme, resolveTheme, THEMES, type Theme, type ThemeName } from "@/core/theme";

const THEME_KEY = "powermapper.theme";
const CARD_VIEW_KEY = "powermapper.cardView";

function loadThemeName(): ThemeName {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved && saved in THEMES) return saved as ThemeName;
  } catch {
    // приватный режим — тема не сохраняется
  }
  return "light";
}

function loadCardView(): CardView {
  try {
    const saved = localStorage.getItem(CARD_VIEW_KEY);
    if (saved && (CARD_VIEWS as readonly string[]).includes(saved)) return saved as CardView;
  } catch {
    // приватный режим — вид не сохраняется
  }
  return "full";
}

export interface EditorChrome {
  theme: Ref<ThemeName>;
  themeTokens: Ref<Theme>;
  cardView: Ref<CardView>;
  drawerOpen: Ref<boolean>;
  coarsePointer: Ref<boolean>;
  notice: Ref<string>;
  say: (text: string) => void;
  /** На телефоне закрыть drawer после клика по кнопке внутри сайдбара. */
  onSidebarAct: (e: MouseEvent) => void;
}

export function useEditorChrome(): EditorChrome {
  const theme = ref<ThemeName>(loadThemeName());
  const themeTokens = computed(() => resolveTheme(theme.value));
  watchEffect(() => applyTheme(themeTokens.value));
  watch(theme, (name) => {
    try {
      localStorage.setItem(THEME_KEY, name);
    } catch {
      // нет хранилища
    }
  });

  const cardView = ref<CardView>(loadCardView());
  watch(cardView, (next) => {
    try {
      localStorage.setItem(CARD_VIEW_KEY, next);
    } catch {
      // нет хранилища
    }
  });

  const drawerOpen = ref(false);
  const coarsePointer = ref(false);
  const coarseMq =
    typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(pointer: coarse)") : null;

  function syncCoarse(): void {
    coarsePointer.value = Boolean(coarseMq?.matches);
  }

  onMounted(() => {
    syncCoarse();
    coarseMq?.addEventListener("change", syncCoarse);
  });
  onScopeDispose(() => {
    coarseMq?.removeEventListener("change", syncCoarse);
  });

  const notice = ref("");
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  function say(text: string): void {
    notice.value = text;
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice.value = ""), 4000);
  }
  onScopeDispose(() => {
    if (noticeTimer) clearTimeout(noticeTimer);
  });

  function onSidebarAct(e: MouseEvent): void {
    if (!drawerOpen.value) return;
    const el = e.target as HTMLElement | null;
    if (!el) return;
    // Библиотека: свернуть папку / выбрать карту — drawer остаётся.
    // Явное открытие карты помечают data-close-drawer.
    if (el.closest("[data-keep-drawer]") && !el.closest("[data-close-drawer]")) return;
    if (el.closest("button:not(.drawer-close)")) drawerOpen.value = false;
  }

  return {
    theme,
    themeTokens,
    cardView,
    drawerOpen,
    coarsePointer,
    notice,
    say,
    onSidebarAct,
  };
}
