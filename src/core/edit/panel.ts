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
  | "paste"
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
  /**
   * Мировая точка: `attach` — правый край объекта (карточка/группа);
   * `topLeft` — уже посчитанный угол панели (связи).
   */
  at: Point;
  actions: PanelAction[];
  place?: "attach" | "topLeft";
}

/**
 * Кнопки всплывающей панели по тапу на пустое место (BL-213):
 * создать карточку / группу / импорт .mmd; «Вставить» — если буфер не пуст.
 */
export function emptySpotActions(clipboardReady: boolean): PanelAction[] {
  const actions: PanelAction[] = [];
  if (clipboardReady) actions.push({ id: "paste", title: "Вставить", icon: "paste" });
  actions.push(
    { id: "new", title: "Новая карточка", icon: "plus" },
    { id: "new-group", title: "Новая группа", icon: "group" },
    { id: "group-import", title: "Группа из .mmd…", icon: "import" },
  );
  return actions;
}

/**
 * Зазор от трассы до центра панели (React Flow / Fragiola: toolbar beside path,
 * не на path; панель центрируется, иначе «левая» сторона растёт в линию).
 */
export const EDGE_PANEL_GAP = 96;
/** Компактная кнопка панели (desktop); на таче CSS чуть крупнее. */
export const EDGE_PANEL_BTN = 28;
export const EDGE_PANEL_PAD = 3;
export const EDGE_PANEL_GAP_Y = 2;
/** Ширина колонки кнопок (padding + кнопка). */
export const EDGE_PANEL_W = EDGE_PANEL_PAD * 2 + EDGE_PANEL_BTN;

/** Высота панели по числу действий — для раскладки у связи. */
export function edgePanelHeight(actionCount: number): number {
  if (actionCount <= 0) return EDGE_PANEL_PAD * 2;
  return actionCount * EDGE_PANEL_BTN + (actionCount - 1) * EDGE_PANEL_GAP_Y + EDGE_PANEL_PAD * 2;
}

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

function distPointToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

function distRectToPoly(rect: Box, poly: readonly Point[]): number {
  if (poly.length === 0) return Infinity;
  let best = Infinity;
  const corners: Point[] = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.width, y: rect.y },
    { x: rect.x, y: rect.y + rect.height },
    { x: rect.x + rect.width, y: rect.y + rect.height },
    { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
  ];
  for (const c of corners) {
    if (poly.length === 1) {
      best = Math.min(best, Math.hypot(c.x - poly[0].x, c.y - poly[0].y));
      continue;
    }
    for (let i = 0; i < poly.length - 1; i += 1) {
      best = Math.min(best, distPointToSegment(c, poly[i], poly[i + 1]));
    }
  }
  for (const p of poly) {
    best = Math.min(best, clearance(p, rect));
  }
  return best;
}

/**
 * Точка привязки панели у связи (top-left): центр смещён по нормали к хорде,
 * кандидаты скорятся по зазору до трассы и карточек (не поверх «релиз»).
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
  const panelH = edgePanelHeight(actionCount);
  const poly = link.points.length ? link.points : [link.from, link.to];
  // Якорь — середина хорды (не выпуклость Безье: иначе панель липнет к дуге).
  const mx = (link.from.x + link.to.x) / 2;
  const my = (link.from.y + link.to.y) / 2;
  const dx = link.to.x - link.from.x;
  const dy = link.to.y - link.from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  // Касательная — запасной сдвиг «вдоль» если нормаль забита карточками.
  const tx = dx / len;
  const ty = dy / len;

  const amps = [EDGE_PANEL_GAP, EDGE_PANEL_GAP + 24, EDGE_PANEL_GAP + 48];
  const dirs: Point[] = [
    { x: nx, y: ny },
    { x: -nx, y: -ny },
    { x: -ny, y: nx },
    { x: ny, y: -nx },
    { x: tx, y: ty },
    { x: -tx, y: -ty },
  ];

  let bestTopLeft = { x: mx + EDGE_PANEL_GAP - EDGE_PANEL_W / 2, y: my - panelH / 2 };
  let bestScore = -Infinity;
  for (const dir of dirs) {
    for (const amp of amps) {
      const center = { x: mx + dir.x * amp, y: my + dir.y * amp };
      const topLeft = { x: center.x - EDGE_PANEL_W / 2, y: center.y - panelH / 2 };
      const rect = {
        x: topLeft.x,
        y: topLeft.y,
        width: EDGE_PANEL_W,
        height: panelH,
      };
      const pathClear = distRectToPoly(rect, poly);
      let cardClear = Infinity;
      for (const c of cards) cardClear = Math.min(cardClear, clearance(center, c));
      // Сильный штраф за наезд на трассу / карточку.
      let score = Math.min(pathClear, 80) * 3;
      score += cardClear < 0 ? cardClear * 10 : Math.min(cardClear, 48);
      // Чуть предпочитаем меньшую амплитуду при равном зазоре.
      score -= (amp - EDGE_PANEL_GAP) * 0.05;
      if (score > bestScore) {
        bestScore = score;
        bestTopLeft = topLeft;
      }
    }
  }
  return bestTopLeft;
}
