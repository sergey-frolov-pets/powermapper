/**
 * Сдвиг выделенных карточек стрелками (BL-121).
 * Шаг 8 px, с Shift — 40 px.
 */
import type { PlacedCard } from "@/core/layout";

export const NUDGE_STEP = 8;
export const NUDGE_STEP_LARGE = 40;

export type ArrowKey = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

export function isArrowKey(key: string): key is ArrowKey {
  return key === "ArrowUp" || key === "ArrowDown" || key === "ArrowLeft" || key === "ArrowRight";
}

/** Дельта сдвига по клавише. */
export function nudgeDelta(key: ArrowKey, large = false): { dx: number; dy: number } {
  const step = large ? NUDGE_STEP_LARGE : NUDGE_STEP;
  switch (key) {
    case "ArrowUp":
      return { dx: 0, dy: -step };
    case "ArrowDown":
      return { dx: 0, dy: step };
    case "ArrowLeft":
      return { dx: -step, dy: 0 };
    case "ArrowRight":
      return { dx: step, dy: 0 };
  }
}

/** Новые позиции выделенных карточек после nudge. */
export function nudgeCardMoves(
  cards: readonly PlacedCard[],
  selectedIds: readonly string[],
  dx: number,
  dy: number,
): { id: string; x: number; y: number }[] {
  if (!selectedIds.length || (dx === 0 && dy === 0)) return [];
  const want = new Set(selectedIds);
  const moves: { id: string; x: number; y: number }[] = [];
  for (const card of cards) {
    if (!want.has(card.id)) continue;
    moves.push({ id: card.id, x: card.x + dx, y: card.y + dy });
  }
  return moves;
}
