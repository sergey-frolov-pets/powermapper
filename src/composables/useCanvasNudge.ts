import type { Ref } from "vue";
import type { LayoutResult } from "@/core/layout";
import type { Selection } from "@/core/selection";
import type { ShortcutRegistry } from "@/core/shortcuts";
import { isArrowKey, nudgeCardMoves, nudgeDelta } from "@/core/a11y/nudge";

/** Регистрирует стрелки / Shift+стрелки для сдвига карточек (BL-121). */
export function registerNudgeShortcuts(
  shortcuts: ShortcutRegistry,
  deps: {
    selection: Ref<Selection>;
    layout: Ref<LayoutResult | null>;
    presentOpen: Ref<boolean>;
    isLocked: () => boolean;
    onMoveMany: (moves: { id: string; x: number; y: number }[]) => void;
  },
): void {
  function nudgeSelection(key: string, large: boolean): void {
    if (deps.presentOpen.value || deps.isLocked()) return;
    if (!isArrowKey(key) || !deps.layout.value || !deps.selection.value.cards.length) return;
    const { dx, dy } = nudgeDelta(key, large);
    const moves = nudgeCardMoves(deps.layout.value.cards, deps.selection.value.cards, dx, dy);
    if (moves.length) deps.onMoveMany(moves);
  }

  for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] as const) {
    shortcuts.register({
      id: `nudge-${key}`,
      label: `Сдвиг (${key.replace("Arrow", "")})`,
      combo: key,
      run: () => nudgeSelection(key, false),
    });
    shortcuts.register({
      id: `nudge-shift-${key}`,
      label: `Сдвиг крупный (${key.replace("Arrow", "")})`,
      combo: `Shift+${key}`,
      run: () => nudgeSelection(key, true),
    });
  }
}
