/**
 * Наконечники связи: отдельно в начале (from) и в конце (to).
 * Пустые поля — значения по умолчанию (начало без, конец — стрелка).
 * Старый `both: true` читается как стрелки с обеих сторон.
 */
import type { Relation } from "./doc";

export const ARROW_TIPS = ["none", "arrow"] as const;
export type ArrowTip = (typeof ARROW_TIPS)[number];

export interface RelationArrows {
  fromArrow: ArrowTip;
  toArrow: ArrowTip;
}

/** Значения по умолчанию: стрелка только в конце. */
export const DEFAULT_ARROWS: RelationArrows = { fromArrow: "none", toArrow: "arrow" };

export function relationArrows(relation: Relation): RelationArrows {
  const from = relation.fromArrow;
  const to = relation.toArrow;
  if (from !== undefined || to !== undefined) {
    return {
      fromArrow: from ?? DEFAULT_ARROWS.fromArrow,
      toArrow: to ?? DEFAULT_ARROWS.toArrow,
    };
  }
  if (relation.both === true) return { fromArrow: "arrow", toArrow: "arrow" };
  return { ...DEFAULT_ARROWS };
}

/** Оба конца — стрелки (для mermaid `<-name->` и таблицы коммуникаций). */
export function relationBothWays(relation: Relation): boolean {
  const tips = relationArrows(relation);
  return tips.fromArrow === "arrow" && tips.toArrow === "arrow";
}

export function arrowTipLabel(tip: ArrowTip): string {
  return tip === "arrow" ? "стрелка" : "нет";
}
