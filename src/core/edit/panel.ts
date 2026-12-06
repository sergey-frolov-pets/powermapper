/**
 * Всплывающая панель действий у карточки и группы (BL-166).
 *
 * Список кнопок собирает App по выделению, рисует PowerCanvas поверх холста:
 * панель живёт в экранных координатах и не уезжает при панораме.
 */
import type { Point } from "@/core/layout/layout";

export type PanelIcon =
  | "boss"
  | "colleague"
  | "subordinate"
  | "link"
  | "duplicate"
  | "copy"
  | "trash"
  | "props"
  | "group"
  | "subgroup"
  | "plus"
  | "minus"
  | "text-move"
  | "import"
  | "levels";

export interface PanelAction {
  id: string;
  title: string;
  icon: PanelIcon;
  danger?: boolean;
  disabled?: boolean;
}

/** Группа из присланного .mmd — строка списка в диалоге импорта. */
export interface ImportGroupOption {
  id: string;
  label: string;
  count: number;
  parent?: string;
}

export interface PanelSpec {
  /** Мировая точка привязки: правый край карточки или рамки. */
  at: Point;
  actions: PanelAction[];
}

/** Зазор от трассы до левого края панели (~ширина кнопки + поле). */
export const EDGE_PANEL_GAP = 52;

type Box = { x: number; y: number; width: number; height: number };

function clearance(p: Point, box: Box): number {
  const dx = Math.max(box.x - p.x, 0, p.x - (box.x + box.width));
  const dy = Math.max(box.y - p.y, 0, p.y - (box.y + box.height));
  if (dx === 0 && dy === 0) {
    return -Math.min(
      p.x - box.x,
      box.x + box.width - p.x,
      p.y - box.y,
      box.y + box.height - p.y,
    );
  }
  return Math.hypot(dx, dy);
}

/**
 * Точка привязки панели у связи: середина трассы + нормаль,
 * сторона с большим зазором до карточек (не поверх линии).
 */
export function edgePanelAt(
  link: {
    from: Point;
    to: Point;
    points: readonly Point[];
  },
  cards: readonly Box[],
  actionCount: number,
): Point {
  const pts = link.points;
  const i = Math.min(pts.length - 2, Math.max(0, Math.floor((pts.length - 1) / 2)));
  const a = pts[i] ?? link.from;
  const b = pts[i + 1] ?? link.to;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const right = { x: mx + nx * EDGE_PANEL_GAP, y: my + ny * EDGE_PANEL_GAP };
  const left = { x: mx - nx * EDGE_PANEL_GAP, y: my - ny * EDGE_PANEL_GAP };
  const score = (p: Point): number => {
    if (!cards.length) return 0;
    let best = Infinity;
    for (const c of cards) best = Math.min(best, clearance(p, c));
    return best;
  };
  const at = score(right) >= score(left) ? right : left;
  // Панель растёт вниз: центрируем по числу кнопок.
  const panelH = actionCount * 38 + 10;
  return { x: at.x, y: at.y - panelH / 2 };
}
