/**
 * Глобальное назначение якорей связей.
 *
 * Практика оргсхем / drumlin / ELK:
 * 1) сторона по направлению потока (подчинение — низ→верх);
 * 2) на одной кромке — равномерный разнос ≥ PORT_GAP, порядок по позиции второй карточки
 *    (меньше пересечений у выхода);
 * 3) отступ от углов.
 */

import { cornerInset, type Box, type Port } from "./link";

export type Side = "top" | "bottom" | "left" | "right";

export interface PortCard extends Box {
  id: string;
}

export interface PortLink {
  id: string;
  fromId: string;
  toId: string;
  kind: string;
  via?: readonly { x: number; y: number }[];
}

export interface PortEnds {
  from: Port;
  to: Port;
  fromSide: Side;
  toSide: Side;
}

/** Минимальный шаг между якорями на одной кромке (drumlin: 24px). */
export const PORT_GAP = 24;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function centerOf(box: Box): { x: number; y: number } {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Якорь на стороне в абсолютной координате вдоль кромки. */
export function portAt(box: Box, side: Side, along: number): Port {
  const mx = cornerInset(box.width);
  const my = cornerInset(box.height);
  switch (side) {
    case "top":
      return {
        point: { x: clamp(along, box.x + mx, box.x + box.width - mx), y: box.y },
        normal: { x: 0, y: -1 },
      };
    case "bottom":
      return {
        point: {
          x: clamp(along, box.x + mx, box.x + box.width - mx),
          y: box.y + box.height,
        },
        normal: { x: 0, y: 1 },
      };
    case "left":
      return {
        point: { x: box.x, y: clamp(along, box.y + my, box.y + box.height - my) },
        normal: { x: -1, y: 0 },
      };
    default:
      return {
        point: {
          x: box.x + box.width,
          y: clamp(along, box.y + my, box.y + box.height - my),
        },
        normal: { x: 1, y: 0 },
      };
  }
}

/**
 * Предпочтительная пара сторон.
 * Подчинение и сильный вертикальный разнос — поток низ→верх (оргсхема).
 * Соседи в ряду — боковые грани.
 */
export function preferredSidePair(
  from: Box,
  to: Box,
  kind: string,
  via?: readonly { x: number; y: number }[],
): [Side, Side] {
  if (via && via.length) {
    const a = facingSide(from, via[0]);
    const b = facingSide(to, via[via.length - 1]);
    return [a, b];
  }
  const fc = centerOf(from);
  const tc = centerOf(to);
  const dx = tc.x - fc.x;
  const dy = tc.y - fc.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  if (kind === "reports" || absDy >= absDx * 0.85) {
    return dy >= 0 ? ["bottom", "top"] : ["top", "bottom"];
  }
  if (absDy < Math.max(36, Math.min(from.height, to.height) * 0.35)) {
    return dx >= 0 ? ["right", "left"] : ["left", "right"];
  }
  return absDx >= absDy
    ? dx >= 0
      ? ["right", "left"]
      : ["left", "right"]
    : dy >= 0
      ? ["bottom", "top"]
      : ["top", "bottom"];
}

function facingSide(box: Box, toward: { x: number; y: number }): Side {
  const c = centerOf(box);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (Math.abs(dx) * box.height >= Math.abs(dy) * box.width) {
    return dx >= 0 ? "right" : "left";
  }
  return dy >= 0 ? "bottom" : "top";
}

function alongKey(side: Side, peer: Box): number {
  const c = centerOf(peer);
  return side === "top" || side === "bottom" ? c.x : c.y;
}

interface Slot {
  linkId: string;
  end: "from" | "to";
  cardId: string;
  side: Side;
  peerKey: number;
}

/**
 * Назначить якоря всем связям сразу: равномерно по кромкам, без углов.
 */
export function assignPorts(
  links: readonly PortLink[],
  cards: ReadonlyMap<string, PortCard>,
): Map<string, PortEnds> {
  const sides = new Map<string, { fromSide: Side; toSide: Side }>();
  const slots: Slot[] = [];

  for (const link of links) {
    const from = cards.get(link.fromId);
    const to = cards.get(link.toId);
    if (!from || !to) continue;
    const [fromSide, toSide] = preferredSidePair(from, to, link.kind, link.via);
    sides.set(link.id, { fromSide, toSide });
    slots.push({
      linkId: link.id,
      end: "from",
      cardId: link.fromId,
      side: fromSide,
      peerKey: alongKey(fromSide, to),
    });
    slots.push({
      linkId: link.id,
      end: "to",
      cardId: link.toId,
      side: toSide,
      peerKey: alongKey(toSide, from),
    });
  }

  const placed = new Map<string, { fromAlong?: number; toAlong?: number }>();
  const groups = new Map<string, Slot[]>();
  for (const slot of slots) {
    const key = `${slot.cardId}|${slot.side}`;
    const list = groups.get(key) ?? [];
    list.push(slot);
    groups.set(key, list);
  }

  for (const group of groups.values()) {
    const card = cards.get(group[0].cardId);
    if (!card) continue;
    const horizontal = group[0].side === "top" || group[0].side === "bottom";
    const size = horizontal ? card.width : card.height;
    const inset = cornerInset(size);
    const lo = (horizontal ? card.x : card.y) + inset;
    const hi = (horizontal ? card.x + card.width : card.y + card.height) - inset;
    if (hi <= lo) continue;

    const sorted = [...group].sort((a, b) => a.peerKey - b.peerKey || a.linkId.localeCompare(b.linkId));
    const n = sorted.length;
    // Один якорь — тянем к центру второй карточки (скользит при драге), не в угол.
    if (n === 1) {
      const along = clamp(sorted[0].peerKey, lo, hi);
      const bucket = placed.get(sorted[0].linkId) ?? {};
      if (sorted[0].end === "from") bucket.fromAlong = along;
      else bucket.toAlong = along;
      placed.set(sorted[0].linkId, bucket);
      continue;
    }
    const step = Math.max(PORT_GAP, Math.min(PORT_GAP * 1.4, (hi - lo) / (n - 1)));
    // Если не влезает с PORT_GAP — ужимаем, но не меньше 12 px.
    const fit = Math.max(12, Math.min(step, (hi - lo) / (n - 1)));
    const span = fit * (n - 1);
    const mid = (lo + hi) / 2;
    let cursor = Math.min(hi - span, Math.max(lo, mid - span / 2));

    for (const slot of sorted) {
      const bucket = placed.get(slot.linkId) ?? {};
      if (slot.end === "from") bucket.fromAlong = cursor;
      else bucket.toAlong = cursor;
      placed.set(slot.linkId, bucket);
      cursor += fit;
    }
  }

  const out = new Map<string, PortEnds>();
  for (const link of links) {
    const from = cards.get(link.fromId);
    const to = cards.get(link.toId);
    const side = sides.get(link.id);
    const along = placed.get(link.id);
    if (!from || !to || !side || !along || along.fromAlong === undefined || along.toAlong === undefined) {
      continue;
    }
    out.set(link.id, {
      from: portAt(from, side.fromSide, along.fromAlong),
      to: portAt(to, side.toSide, along.toAlong),
      fromSide: side.fromSide,
      toSide: side.toSide,
    });
  }
  return out;
}
