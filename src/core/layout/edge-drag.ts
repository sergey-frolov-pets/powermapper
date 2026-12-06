/**
 * Логика перетаскивания связи: сначала якорь/грань, потом узел via.
 * Прямая не меняет тип; грань — только в секторе видимости второй стороны.
 */

import type { Box } from "./link";
import { edgeUsableRange, portAt, type Side } from "./ports";

export type Pt = { x: number; y: number };

export interface EdgeDragCards {
  from: Box & { id: string };
  to: Box & { id: string };
}

export type EdgeDragPhase = "anchor" | "via";

export interface EdgeDragModel {
  phase: EdgeDragPhase;
  /** Какой конец ближе к хвату — его якорь двигаем в фазе anchor. */
  end: "from" | "to";
  fromSide: Side;
  toSide: Side;
  via: Pt[];
  viaIndex: number;
  /** Явная прямая: via не добавляем, тип не меняем. */
  straight: boolean;
}

const SIDES: Side[] = ["top", "right", "bottom", "left"];

function centerOf(box: Box): Pt {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export { evenEdgeSlots, edgeUsableRange } from "./ports";

function outwardNormal(side: Side): Pt {
  if (side === "top") return { x: 0, y: -1 };
  if (side === "bottom") return { x: 0, y: 1 };
  if (side === "left") return { x: -1, y: 0 };
  return { x: 1, y: 0 };
}

/**
 * Сектор видимости грани: точка «видна», если лежит в полуплоскости
 * наружу от грани (по нормали) с небольшим боковым допуском.
 */
export function inVisibilitySector(box: Box, side: Side, point: Pt): boolean {
  const c = centerOf(box);
  const n = outwardNormal(side);
  const dx = point.x - c.x;
  const dy = point.y - c.y;
  // Доминирующая ось нормали + допуск ±45° по другой оси относительно размера.
  const along = n.x !== 0 ? dx * n.x : dy * n.y;
  if (along < 0) return false;
  const cross = n.x !== 0 ? Math.abs(dy) : Math.abs(dx);
  const half = n.x !== 0 ? box.height * 0.75 + 40 : box.width * 0.75 + 40;
  return cross <= half + along;
}

/** Ближайшая грань карточки к точке (для смены якоря). */
export function nearestSide(box: Box, point: Pt): Side {
  const dTop = Math.abs(point.y - box.y);
  const dBottom = Math.abs(point.y - (box.y + box.height));
  const dLeft = Math.abs(point.x - box.x);
  const dRight = Math.abs(point.x - (box.x + box.width));
  const best = Math.min(dTop, dBottom, dLeft, dRight);
  if (best === dTop) return "top";
  if (best === dBottom) return "bottom";
  if (best === dLeft) return "left";
  return "right";
}

function distToBox(box: Box, p: Pt): number {
  const cx = clamp(p.x, box.x, box.x + box.width);
  const cy = clamp(p.y, box.y, box.y + box.height);
  return Math.hypot(p.x - cx, p.y - cy);
}

function distToSegment(a: Pt, b: Pt, p: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1);
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** Грань, допустимая для прямой: peer должен быть в секторе видимости. */
export function allowedSidesForStraight(box: Box, peer: Box, peerSide: Side): Side[] {
  const range = edgeUsableRange(peer, peerSide);
  const along = (range.lo + range.hi) / 2;
  const peerPort = portAt(peer, peerSide, along);
  return SIDES.filter((side) => inVisibilitySector(box, side, peerPort.point));
}

export function pickSideForDrag(
  box: Box,
  peer: Box,
  peerSide: Side,
  pointer: Pt,
  straight: boolean,
  current: Side,
): Side {
  const nearest = nearestSide(box, pointer);
  if (!straight) return nearest;
  const allowed = allowedSidesForStraight(box, peer, peerSide);
  if (allowed.includes(nearest)) return nearest;
  // Оставляем текущую, если ближайшая вне сектора.
  if (allowed.includes(current)) return current;
  return allowed[0] ?? current;
}

/**
 * Старт драга: фаза якоря, via ещё не вставляем (кроме уже существующих узлов).
 */
export function startEdgeDrag(input: {
  pointer: Pt;
  from: Pt;
  to: Pt;
  via: readonly Pt[];
  fromSide: Side;
  toSide: Side;
  straight: boolean;
  /** Если задан — тянем существующий via. */
  existingViaIndex?: number;
}): EdgeDragModel {
  if (input.existingViaIndex !== undefined) {
    return {
      phase: "via",
      end: "from",
      fromSide: input.fromSide,
      toSide: input.toSide,
      via: input.via.map((p) => ({ ...p })),
      viaIndex: input.existingViaIndex,
      straight: input.straight,
    };
  }
  const dFrom = Math.hypot(input.pointer.x - input.from.x, input.pointer.y - input.from.y);
  const dTo = Math.hypot(input.pointer.x - input.to.x, input.pointer.y - input.to.y);
  return {
    phase: "anchor",
    end: dFrom <= dTo ? "from" : "to",
    fromSide: input.fromSide,
    toSide: input.toSide,
    via: input.via.map((p) => ({ ...p })),
    viaIndex: 0,
    straight: input.straight,
  };
}

const VIA_INSERT_GAP = 28;

/**
 * Шаг драга: сначала якорь, при уходе от хорды — вставка via (не для прямой).
 */
export function stepEdgeDrag(
  model: EdgeDragModel,
  cards: EdgeDragCards,
  pointer: Pt,
): EdgeDragModel {
  const next: EdgeDragModel = {
    ...model,
    via: model.via.map((p) => ({ ...p })),
  };

  if (next.phase === "via") {
    next.via[next.viaIndex] = { x: Math.round(pointer.x), y: Math.round(pointer.y) };
    return next;
  }

  // Фаза якоря: меняем грань у ближайшего конца (и при необходимости у второго).
  if (next.end === "from") {
    next.fromSide = pickSideForDrag(
      cards.from,
      cards.to,
      next.toSide,
      pointer,
      next.straight,
      next.fromSide,
    );
    // Симметрично подобрать грань второй карточки, чтобы укоротить путь.
    if (!next.straight) {
      next.toSide = pickSideForDrag(
        cards.to,
        cards.from,
        next.fromSide,
        centerOf(cards.from),
        false,
        next.toSide,
      );
    } else {
      const allowed = allowedSidesForStraight(cards.to, cards.from, next.fromSide);
      if (!allowed.includes(next.toSide) && allowed.length) next.toSide = allowed[0];
    }
  } else {
    next.toSide = pickSideForDrag(
      cards.to,
      cards.from,
      next.fromSide,
      pointer,
      next.straight,
      next.toSide,
    );
    if (!next.straight) {
      next.fromSide = pickSideForDrag(
        cards.from,
        cards.to,
        next.toSide,
        centerOf(cards.to),
        false,
        next.fromSide,
      );
    } else {
      const allowed = allowedSidesForStraight(cards.from, cards.to, next.toSide);
      if (!allowed.includes(next.fromSide) && allowed.length) next.fromSide = allowed[0];
    }
  }

  if (next.straight) return next;

  // Переход к via: далеко от обеих карточек и от текущей хорды.
  const fromPort = portAt(
    cards.from,
    next.fromSide,
    (edgeUsableRange(cards.from, next.fromSide).lo + edgeUsableRange(cards.from, next.fromSide).hi) / 2,
  ).point;
  const toPort = portAt(
    cards.to,
    next.toSide,
    (edgeUsableRange(cards.to, next.toSide).lo + edgeUsableRange(cards.to, next.toSide).hi) / 2,
  ).point;
  const awayCards =
    distToBox(cards.from, pointer) > VIA_INSERT_GAP && distToBox(cards.to, pointer) > VIA_INSERT_GAP;
  const awayChord = distToSegment(fromPort, toPort, pointer) > VIA_INSERT_GAP;
  if (awayCards && awayChord) {
    const via = next.via.slice();
    // Вставляем в середину цепочки from…via…to по проекции.
    let slot = via.length;
    const chain = [fromPort, ...via, toPort];
    let best = Infinity;
    for (let i = 0; i < chain.length - 1; i += 1) {
      const d = distToSegment(chain[i], chain[i + 1], pointer);
      if (d < best) {
        best = d;
        slot = i;
      }
    }
    via.splice(slot, 0, { x: Math.round(pointer.x), y: Math.round(pointer.y) });
    next.phase = "via";
    next.via = via;
    next.viaIndex = slot;
  }
  return next;
}
