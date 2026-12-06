/**
 * Глобальное назначение якорей связей.
 *
 * 1) сторона по направлению потока (подчинение — низ→верх);
 * 2) на одной кромке — разнос ≥ PORT_GAP, порядок по позиции второй карточки;
 * 3) жёсткий отступ от углов;
 * 4) для вертикального потока: вход на ребёнке выравниваем с выходом родителя,
 *    если x попадает в допустимый диапазон — чистая вертикаль с шины.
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

/** Минимальный шаг между якорями на одной кромке. */
export const PORT_GAP = 24;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function centerOf(box: Box): { x: number; y: number } {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function isHorizontal(side: Side): boolean {
  return side === "top" || side === "bottom";
}

function usableRange(box: Box, side: Side): { lo: number; hi: number; mid: number } {
  const horizontal = isHorizontal(side);
  const size = horizontal ? box.width : box.height;
  const inset = cornerInset(size);
  const lo = (horizontal ? box.x : box.y) + inset;
  const hi = (horizontal ? box.x + box.width : box.y + box.height) - inset;
  return { lo, hi, mid: (lo + hi) / 2 };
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
  return isHorizontal(side) ? c.x : c.y;
}

/** Общий «коридор» по оси для выравнивания портов (без S-дрожи). */
function sharedAlong(from: Box, to: Box, fromSide: Side, toSide: Side): number | null {
  if (isHorizontal(fromSide) !== isHorizontal(toSide)) return null;
  const a = usableRange(from, fromSide);
  const b = usableRange(to, toSide);
  const lo = Math.max(a.lo, b.lo);
  const hi = Math.min(a.hi, b.hi);
  if (hi - lo < 8) return null;
  return (lo + hi) / 2;
}

interface Slot {
  linkId: string;
  end: "from" | "to";
  cardId: string;
  side: Side;
  peerKey: number;
}

function placeGroup(sorted: Slot[], lo: number, hi: number): Map<string, number> {
  const out = new Map<string, number>();
  const n = sorted.length;
  if (n === 0 || hi <= lo) return out;
  if (n === 1) {
    out.set(`${sorted[0].linkId}|${sorted[0].end}`, clamp(sorted[0].peerKey, lo, hi));
    return out;
  }
  const step = Math.max(PORT_GAP, Math.min(PORT_GAP * 1.25, (hi - lo) / (n - 1)));
  const fit = Math.max(14, Math.min(step, (hi - lo) / (n - 1)));
  const span = fit * (n - 1);
  const mid = (lo + hi) / 2;
  let cursor = Math.min(hi - span, Math.max(lo, mid - span / 2));
  for (const slot of sorted) {
    out.set(`${slot.linkId}|${slot.end}`, cursor);
    cursor += fit;
  }
  return out;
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
  const shared = new Map<string, number>();

  for (const link of links) {
    const from = cards.get(link.fromId);
    const to = cards.get(link.toId);
    if (!from || !to) continue;
    const [fromSide, toSide] = preferredSidePair(from, to, link.kind, link.via);
    sides.set(link.id, { fromSide, toSide });
    const align = sharedAlong(from, to, fromSide, toSide);
    if (align !== null) shared.set(link.id, align);
    slots.push({
      linkId: link.id,
      end: "from",
      cardId: link.fromId,
      side: fromSide,
      peerKey: align ?? alongKey(fromSide, to),
    });
    slots.push({
      linkId: link.id,
      end: "to",
      cardId: link.toId,
      side: toSide,
      peerKey: align ?? alongKey(toSide, from),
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

  // Сначала выходы (from) — от них потом выравниваем входы.
  const fromGroups: [string, Slot[]][] = [];
  const toGroups: [string, Slot[]][] = [];
  for (const [key, group] of groups) {
    if (group.every((s) => s.end === "from")) fromGroups.push([key, group]);
    else if (group.every((s) => s.end === "to")) toGroups.push([key, group]);
    else {
      // Смешанная кромка (редко): кладём все вместе.
      fromGroups.push([key, group]);
    }
  }

  for (const [, group] of fromGroups) {
    const card = cards.get(group[0].cardId);
    if (!card) continue;
    const { lo, hi } = usableRange(card, group[0].side);
    if (hi <= lo) continue;
    const sorted = [...group].sort((a, b) => a.peerKey - b.peerKey || a.linkId.localeCompare(b.linkId));
    for (const [id, along] of placeGroup(sorted, lo, hi)) {
      const [linkId, end] = id.split("|") as [string, "from" | "to"];
      const bucket = placed.get(linkId) ?? {};
      if (end === "from") bucket.fromAlong = along;
      else bucket.toAlong = along;
      placed.set(linkId, bucket);
    }
  }

  for (const [, group] of toGroups) {
    const card = cards.get(group[0].cardId);
    if (!card) continue;
    const { lo, hi } = usableRange(card, group[0].side);
    if (hi <= lo) continue;
    // Для входа: если уже есть выход на той же оси — тянем к нему (вертикаль/горизонталь с шины).
    const sorted = [...group].sort((a, b) => {
      const aExit = placed.get(a.linkId)?.fromAlong;
      const bExit = placed.get(b.linkId)?.fromAlong;
      const ak = aExit ?? a.peerKey;
      const bk = bExit ?? b.peerKey;
      return ak - bk || a.linkId.localeCompare(b.linkId);
    });
    const desired = sorted.map((slot) => {
      const exit = placed.get(slot.linkId)?.fromAlong;
      const align = shared.get(slot.linkId);
      return {
        slot,
        prefer: clamp(exit ?? align ?? slot.peerKey, lo, hi),
      };
    });
    // Если желаемые точки достаточно разведены — ставим их; иначе равномерный разнос вокруг центра желаемых.
    const n = desired.length;
    if (n === 1) {
      const bucket = placed.get(desired[0].slot.linkId) ?? {};
      bucket.toAlong = desired[0].prefer;
      placed.set(desired[0].slot.linkId, bucket);
      continue;
    }
    const prefs = desired.map((d) => d.prefer).sort((a, b) => a - b);
    let ok = true;
    for (let i = 1; i < prefs.length; i += 1) {
      if (prefs[i] - prefs[i - 1] < PORT_GAP - 0.5) ok = false;
    }
    if (ok && prefs[0] >= lo - 0.1 && prefs[prefs.length - 1] <= hi + 0.1) {
      for (const d of desired) {
        const bucket = placed.get(d.slot.linkId) ?? {};
        bucket.toAlong = d.prefer;
        placed.set(d.slot.linkId, bucket);
      }
      continue;
    }
    const placedMap = placeGroup(
      desired.map((d) => ({ ...d.slot, peerKey: d.prefer })),
      lo,
      hi,
    );
    for (const [id, along] of placedMap) {
      const linkId = id.split("|")[0]!;
      const bucket = placed.get(linkId) ?? {};
      bucket.toAlong = along;
      placed.set(linkId, bucket);
    }
  }

  // Смешанные группы уже обработаны в fromGroups — доберём toAlong, если пусто.
  for (const slot of slots) {
    if (slot.end !== "to") continue;
    const bucket = placed.get(slot.linkId) ?? {};
    if (bucket.toAlong !== undefined) continue;
    const card = cards.get(slot.cardId);
    if (!card) continue;
    const { lo, hi } = usableRange(card, slot.side);
    if (hi <= lo) continue;
    const exit = bucket.fromAlong;
    bucket.toAlong = clamp(exit ?? shared.get(slot.linkId) ?? slot.peerKey, lo, hi);
    placed.set(slot.linkId, bucket);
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
