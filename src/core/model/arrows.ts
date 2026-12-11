/**
 * Наконечники связи. Со схемы 2.1 стрелки задаются на типе связи
 * (`linkStyle.arrows`: end | both | none), per-link fromArrow/toArrow —
 * устаревшие поля, читаются и приоритетны для совместимости.
 */
import type { PowerMapDoc, Relation } from "./doc";

export const ARROW_TIPS = ["none", "arrow"] as const;
export type ArrowTip = (typeof ARROW_TIPS)[number];

export interface RelationArrows {
  fromArrow: ArrowTip;
  toArrow: ArrowTip;
}

/** Значения по умолчанию: стрелка только в конце. */
export const DEFAULT_ARROWS: RelationArrows = { fromArrow: "none", toArrow: "arrow" };

export function relationArrows(relation: Relation, doc?: PowerMapDoc): RelationArrows {
  if (relation.fromArrow !== undefined || relation.toArrow !== undefined) {
    return {
      fromArrow: relation.fromArrow ?? DEFAULT_ARROWS.fromArrow,
      toArrow: relation.toArrow ?? DEFAULT_ARROWS.toArrow,
    };
  }
  if (relation.both === true) return { fromArrow: "arrow", toArrow: "arrow" };
  if (relation.kind === "reports") return { ...DEFAULT_ARROWS };
  const style = doc?.linkStyles.find((l) => l.name === relation.linkType);
  if (!style || style.arrows === undefined || style.arrows === "end") return { ...DEFAULT_ARROWS };
  if (style.arrows === "both") return { fromArrow: "arrow", toArrow: "arrow" };
  return { fromArrow: "none", toArrow: "none" };
}

/** Оба конца — стрелки (для mermaid `<-name->` и таблицы коммуникаций). */
export function relationBothWays(relation: Relation, doc?: PowerMapDoc): boolean {
  const tips = relationArrows(relation, doc);
  return tips.fromArrow === "arrow" && tips.toArrow === "arrow";
}

export function arrowTipLabel(tip: ArrowTip): string {
  return tip === "arrow" ? "стрелка" : "нет";
}
