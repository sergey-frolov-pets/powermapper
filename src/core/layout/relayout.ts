/**
 * Авто-раскладка с уважением к закреплённым позициям (BL-101).
 *
 * Закреплённая карточка (`pinned: true`, появляется после перетаскивания) стоит
 * на месте. Остальные раскладываются деревом заново и раздвигаются вниз, чтобы
 * не налезать на закреплённые и друг на друга. Мягкие позиции пишутся в документ
 * с `pinned: false` — их можно пересчитать повторно.
 */
import type { Person, PowerMapDoc } from "@/core/model/doc";
import type { Theme } from "@/core/theme";
import { computeLayout, type LayoutResult, type PlacedCard } from "@/core/layout/layout";
import type { CardView } from "@/core/layout/card";

export interface RelayoutOptions {
  /** Отступ между карточками при раздвижке. */
  gap?: number;
  /** false — снять и закреплённые позиции, разложить всё заново. */
  keepPins?: boolean;
  /** Вид карточки: полный или компактный. Раскладка должна совпадать с холстом. */
  view?: CardView;
}

const MAX_STEPS = 200;

function intersects(a: PlacedCard, b: PlacedCard, gap: number): boolean {
  return (
    a.x < b.x + b.width + gap &&
    b.x < a.x + a.width + gap &&
    a.y < b.y + b.height + gap &&
    b.y < a.y + a.height + gap
  );
}

/** Раздвинуть свободные карточки вниз, чтобы не пересекали занятые места. */
export function separateAroundPinned(
  cards: PlacedCard[],
  gap = 16,
): PlacedCard[] {
  const order = cards
    .map((c, index) => ({ c, index }))
    .sort((a, b) => (b.c.pinned ? 1 : 0) - (a.c.pinned ? 1 : 0) || a.c.y - b.c.y || a.c.x - b.c.x);

  const placed: PlacedCard[] = [];
  for (const { c } of order) {
    if (c.pinned) {
      placed.push(c);
      continue;
    }
    let next = { ...c };
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const blocker = placed.find((p) => intersects(next, p, gap));
      if (!blocker) break;
      next = { ...next, y: blocker.y + blocker.height + gap };
    }
    placed.push(next);
  }
  // Возвращаем исходный порядок, чтобы не переставлять карточки в списке.
  const byId = new Map(placed.map((c) => [c.id, c]));
  return cards.map((c) => byId.get(c.id) ?? c);
}

export function autoRelayout(
  doc: PowerMapDoc,
  theme?: Theme,
  options: RelayoutOptions = {},
): PowerMapDoc {
  const gap = options.gap ?? 16;
  const keepPins = options.keepPins ?? true;
  const view = options.view ?? "full";

  const pinnedIds = new Set(
    keepPins
      ? doc.people.filter((p) => doc.positions[p.id]?.pinned === true).map((p) => p.id)
      : [],
  );

  if (!keepPins) {
    // Полный сброс: раскладка без ручных позиций возвращает и разнос команд.
    // Ручные изгибы связей (via) и сдвиги подписей (labelAt) тоже строятся с нуля.
    const clean: PowerMapDoc = {
      ...doc,
      positions: {},
      relations: doc.relations.map((r) => {
        if (r.via === undefined && r.labelAt === undefined) return r;
        const { via: _via, labelAt: _labelAt, ...rest } = r;
        return rest as typeof r;
      }),
    };
    const base = computeLayout(clean, theme, view);
    return { ...clean, positions: softPositions(base) };
  }

  const pinnedOnly: PowerMapDoc = {
    ...doc,
    positions: Object.fromEntries(
      [...pinnedIds].map((id) => [id, doc.positions[id]]),
    ) as PowerMapDoc["positions"],
  };

  const base = computeLayout(pinnedOnly, theme, view);
  const spread = separateAroundPinned(base.cards, gap);
  return { ...doc, positions: softPositions({ ...base, cards: spread }, pinnedIds) };
}

/** Позиции для записи в документ: закреплённые не трогаем, остальные мягкие. */
function softPositions(
  layout: LayoutResult,
  keepPinned: Set<string> = new Set(),
): PowerMapDoc["positions"] {
  const positions: PowerMapDoc["positions"] = {};
  for (const card of layout.cards) {
    positions[card.id] = keepPinned.has(card.id)
      ? { x: Math.round(card.x), y: Math.round(card.y), pinned: true }
      : { x: Math.round(card.x), y: Math.round(card.y), pinned: false };
  }
  return positions;
}

/** Люди, которых закрепил пользователь, — для подписи кнопки. */
export function pinnedCount(doc: PowerMapDoc, people: Person[] = doc.people): number {
  return people.filter((p) => doc.positions[p.id]?.pinned === true).length;
}
