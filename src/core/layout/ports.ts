/**
 * Глобальное назначение якорей.
 *
 * На каждой грани карточки якоря равномерно: n связей → позиции i/(n+1)
 * (1 — середина, 2 — концы центральной трети и т.д.). У одной связи оба конца
 * по возможности на одном коридоре (без микро-Z).
 */

import { cornerInset, type Box, type Port } from "./link";

export type Side = "top" | "bottom" | "left" | "right";

/** Равномерные слоты на грани: 1 → середина, n → i/(n+1). */
export function evenEdgeSlots(n: number, lo: number, hi: number): number[] {
  if (n <= 0 || hi <= lo) return [];
  if (n === 1) return [(lo + hi) / 2];
  const out: number[] = [];
  for (let i = 1; i <= n; i += 1) {
    out.push(lo + (i / (n + 1)) * (hi - lo));
  }
  return out;
}

/** Диапазон usable вдоль грани. */
export function edgeUsableRange(box: Box, side: Side): { lo: number; hi: number } {
  const horizontal = side === "top" || side === "bottom";
  const size = horizontal ? box.width : box.height;
  const inset = cornerInset(size);
  const lo = (horizontal ? box.x : box.y) + inset;
  const hi = (horizontal ? box.x + box.width : box.y + box.height) - inset;
  return { lo, hi };
}

export interface PortCard extends Box {
  id: string;
}

export interface PortLink {
  id: string;
  fromId: string;
  toId: string;
  kind: string;
  via?: readonly { x: number; y: number }[];
  /** Явно заданные грани (после драга якоря). */
  fromSide?: Side;
  toSide?: Side;
  /** Предпочтительная координата вдоль грани — порядок even-slots при драге. */
  fromAlong?: number;
  toAlong?: number;
}

export interface PortEnds {
  from: Port;
  to: Port;
  fromSide: Side;
  toSide: Side;
}

/** Минимальный шаг между коридорами одной пары. */
/** Предел сдвига якоря при выравнивании по граням, px. */
export const MAX_ALIGN_SHIFT = 24;
export const PORT_GAP = 28;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function centerOf(box: Box): { x: number; y: number } {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function isHorizontal(side: Side): boolean {
  return side === "top" || side === "bottom";
}

function usableRange(box: Box, side: Side): { lo: number; hi: number; mid: number } {
  const { lo, hi } = edgeUsableRange(box, side);
  return { lo, hi, mid: (lo + hi) / 2 };
}

/** Якорь на стороне в абсолютной координате вдоль кромки. */
export function portAt(box: Box, side: Side, along: number): Port {
  // Even-slots держат inset≥12; драг по периметру допускает ближе к углу (~4),
  // иначе смена грани даёт скачок ~19px.
  const mx = Math.min(4, cornerInset(box.width));
  const my = Math.min(4, cornerInset(box.height));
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

function facingSide(box: Box, toward: { x: number; y: number }): Side {
  const c = centerOf(box);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (Math.abs(dx) * box.height >= Math.abs(dy) * box.width) {
    return dx >= 0 ? "right" : "left";
  }
  return dy >= 0 ? "bottom" : "top";
}

export function oppositeSide(side: Side): Side {
  if (side === "top") return "bottom";
  if (side === "bottom") return "top";
  if (side === "left") return "right";
  return "left";
}

/**
 * Противоположные грани «спиной» к цели: низ→верх при источнике ниже,
 * верх→низ при источнике выше и т.п. Такая пара даёт обход снаружи
 * (через низ к верхнему якорю) — запрещена.
 */
export function facesAway(from: Box, to: Box, fromSide: Side, toSide: Side): boolean {
  const fc = centerOf(from);
  const tc = centerOf(to);
  if (fromSide === "bottom" && toSide === "top") return fc.y >= tc.y - 0.5;
  if (fromSide === "top" && toSide === "bottom") return fc.y <= tc.y + 0.5;
  if (fromSide === "right" && toSide === "left") return fc.x >= tc.x - 0.5;
  if (fromSide === "left" && toSide === "right") return fc.x <= tc.x + 0.5;
  return false;
}

/**
 * Стороны потока.
 * Подчинение — низ→верх / верх→низ.
 * Влияние через ранг (релиз child→parent) — тоже вертикально, якоря
 * разводит even-slots на тех же гранях. Боковая петля не нужна.
 * Соседи в ряду — боковые грани.
 */
export function preferredSidePair(
  from: Box,
  to: Box,
  kind: string,
  via?: readonly { x: number; y: number }[],
): [Side, Side] {
  if (via && via.length) {
    const viaPair: [Side, Side] = [
      facingSide(from, via[0]),
      facingSide(to, via[via.length - 1]),
    ];
    // Via не должна навязывать обход «спиной» (низ нижнего → верх верхнего).
    if (!facesAway(from, to, viaPair[0], viaPair[1])) return viaPair;
  }
  const fc = centerOf(from);
  const tc = centerOf(to);
  const dx = tc.x - fc.x;
  const dy = tc.y - fc.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const rankGap = absDy >= Math.max(from.height, to.height) * 0.55;

  // Как code2graph crossTeamRoute: при перекрытии карточек по Y (>8) —
  // боковые порты, иначе полка низ→верх / дуга влияния.
  const overlapY =
    Math.min(from.y + from.height, to.y + to.height) - Math.max(from.y, to.y);
  if (overlapY > 8) {
    return dx >= 0 ? ["right", "left"] : ["left", "right"];
  }
  if (kind === "reports" || rankGap) {
    return dy >= 0 ? ["bottom", "top"] : ["top", "bottom"];
  }
  return absDx >= absDy
    ? dx >= 0
      ? ["right", "left"]
      : ["left", "right"]
    : dy >= 0
      ? ["bottom", "top"]
      : ["top", "bottom"];
}

/**
 * Итоговая пара граней: явные (после драга) или авто, без «спиной к цели».
 * Обход через низ к верхнему якорю и зеркальные случаи сбрасываем.
 */
export function resolveSidePair(
  from: Box,
  to: Box,
  kind: string,
  via?: readonly { x: number; y: number }[],
  fromSide?: Side,
  toSide?: Side,
): [Side, Side] {
  const auto = preferredSidePair(from, to, kind, via);
  let pair: [Side, Side] = [fromSide ?? auto[0], toSide ?? auto[1]];
  if (!facesAway(from, to, pair[0], pair[1])) return pair;
  // Явные/via дали обход — берём авто без via, затем зеркало.
  pair = preferredSidePair(from, to, kind, undefined);
  if (!facesAway(from, to, pair[0], pair[1])) return pair;
  return [oppositeSide(pair[0]), oppositeSide(pair[1])];
}

function alongKey(side: Side, peer: Box): number {
  const c = centerOf(peer);
  return isHorizontal(side) ? c.x : c.y;
}

function corridorBase(from: Box, to: Box, fromSide: Side, toSide: Side): number {
  if (isHorizontal(fromSide) === isHorizontal(toSide)) {
    const a = usableRange(from, fromSide);
    const b = usableRange(to, toSide);
    const lo = Math.max(a.lo, b.lo);
    const hi = Math.min(a.hi, b.hi);
    if (hi - lo >= 8) return (lo + hi) / 2;
  }
  const peer = isHorizontal(fromSide) ? centerOf(to).x : centerOf(to).y;
  const range = usableRange(from, fromSide);
  return clamp(peer, range.lo, range.hi);
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

/**
 * Назначить якоря: равномерно по граням, без совпадений.
 */
export function assignPorts(
  links: readonly PortLink[],
  cards: ReadonlyMap<string, PortCard>,
): Map<string, PortEnds> {
  const sides = new Map<string, { fromSide: Side; toSide: Side }>();
  const base = new Map<string, number>();
  const axis = new Map<string, "x" | "y">();

  for (const link of links) {
    const from = cards.get(link.fromId);
    const to = cards.get(link.toId);
    if (!from || !to) continue;
    // Явные грани держим, но «спиной к цели» (обход через низ к верху) —
    // сбрасываем на встречные; иначе sticky/драг рисует петлю вокруг карты.
    const [fromSide, toSide] = resolveSidePair(
      from,
      to,
      link.kind,
      link.via,
      link.fromSide,
      link.toSide,
    );
    sides.set(link.id, { fromSide, toSide });
    base.set(link.id, corridorBase(from, to, fromSide, toSide));
    axis.set(link.id, isHorizontal(fromSide) ? "x" : "y");
  }

  // Пары на одной оси — слегка развести базовые коридоры.
  const pairGroups = new Map<string, string[]>();
  for (const link of links) {
    if (!sides.has(link.id)) continue;
    const key = `${pairKey(link.fromId, link.toId)}|${axis.get(link.id)}`;
    const list = pairGroups.get(key) ?? [];
    list.push(link.id);
    pairGroups.set(key, list);
  }

  const corridor = new Map<string, number>();
  for (const ids of pairGroups.values()) {
    const sorted = [...ids].sort((a, b) => {
      const ka = base.get(a)!;
      const kb = base.get(b)!;
      return ka - kb || a.localeCompare(b);
    });
    if (sorted.length === 1) {
      corridor.set(sorted[0], base.get(sorted[0])!);
      continue;
    }
    const mid = sorted.reduce((sum, id) => sum + (base.get(id) ?? 0), 0) / sorted.length;
    const span = PORT_GAP * (sorted.length - 1);
    let cursor = mid - span / 2;
    for (const id of sorted) {
      corridor.set(id, cursor);
      cursor += PORT_GAP;
    }
  }

  type EdgeSlot = {
    linkId: string;
    end: "from" | "to";
    prefer: number;
    /** Явный along после драга — абсолютная позиция, не even-slot. */
    fixed?: number;
  };
  const edgeSlots = new Map<string, EdgeSlot[]>();
  for (const link of links) {
    const side = sides.get(link.id);
    const along = corridor.get(link.id);
    if (!side || along === undefined) continue;
    const from = cards.get(link.fromId);
    const to = cards.get(link.toId);
    if (!from || !to) continue;
    const fromPrefer =
      link.fromAlong !== undefined ? link.fromAlong : alongKey(side.fromSide, to) || along;
    const toPrefer =
      link.toAlong !== undefined ? link.toAlong : alongKey(side.toSide, from) || along;
    edgeSlots.set(`${link.fromId}|${side.fromSide}`, [
      ...(edgeSlots.get(`${link.fromId}|${side.fromSide}`) ?? []),
      {
        linkId: link.id,
        end: "from",
        prefer: fromPrefer,
        fixed: link.fromAlong,
      },
    ]);
    edgeSlots.set(`${link.toId}|${side.toSide}`, [
      ...(edgeSlots.get(`${link.toId}|${side.toSide}`) ?? []),
      {
        linkId: link.id,
        end: "to",
        prefer: toPrefer,
        fixed: link.toAlong,
      },
    ]);
  }

  // Слоты: явный along — как есть; остальные — равномерно i/(n+1).
  const adjusted = new Map<string, { fromAlong?: number; toAlong?: number }>();
  const edgeCount = new Map<string, number>();
  for (const [key, slots] of edgeSlots) {
    const [cardId, side] = key.split("|") as [string, Side];
    const card = cards.get(cardId);
    if (!card) continue;
    const { lo, hi } = usableRange(card, side);
    if (hi <= lo) continue;
    const sorted = [...slots].sort(
      (a, b) => a.prefer - b.prefer || a.linkId.localeCompare(b.linkId),
    );
    const unique: EdgeSlot[] = [];
    const seen = new Set<string>();
    for (const s of sorted) {
      const id = `${s.linkId}|${s.end}`;
      if (seen.has(id)) continue;
      seen.add(id);
      unique.push(s);
    }
    edgeCount.set(key, unique.length);
    const auto = unique.filter((s) => s.fixed === undefined);
    const positions = evenEdgeSlots(auto.length, lo, hi);
    let autoIndex = 0;
    for (const slot of unique) {
      const bucket = adjusted.get(slot.linkId) ?? {};
      // Фиксированный along после драга: мягкий inset (как portAt), не even-slot 12px.
      const softLo = (side === "top" || side === "bottom" ? card.x : card.y) + 4;
      const softHi =
        (side === "top" || side === "bottom" ? card.x + card.width : card.y + card.height) - 4;
      const value =
        slot.fixed !== undefined
          ? clamp(slot.fixed, softLo, softHi)
          : positions[autoIndex++];
      if (slot.end === "from") bucket.fromAlong = value;
      else bucket.toAlong = value;
      adjusted.set(slot.linkId, bucket);
    }
  }

  // Один якорь на каждой грани — общий коридор (без микро-Z).
  // Явный toAlong после драга не перетираем.
  for (const link of links) {
    if (link.toAlong !== undefined) continue;
    const side = sides.get(link.id);
    const bucket = adjusted.get(link.id);
    const to = cards.get(link.toId);
    if (!side || !bucket || !to) continue;
    if (bucket.fromAlong === undefined || bucket.toAlong === undefined) continue;
    if (isHorizontal(side.fromSide) !== isHorizontal(side.toSide)) continue;
    const fromKey = `${link.fromId}|${side.fromSide}`;
    const toKey = `${link.toId}|${side.toSide}`;
    if ((edgeCount.get(fromKey) ?? 0) > 1 || (edgeCount.get(toKey) ?? 0) > 1) continue;
    const bt = usableRange(to, side.toSide);
    if (bucket.fromAlong < bt.lo || bucket.fromAlong > bt.hi) continue;
    bucket.toAlong = bucket.fromAlong;
    adjusted.set(link.id, bucket);
  }

  // Выравнивание якорей по граням (эвристика 08.12): если кромки пересекаются
  // по диапазону, ставим общий along — связь идёт прямой линией без Z-ступеньки.
  // Ручной драг (fromAlong/toAlong) не трогаем; при нескольких связях на грани
  // не выравниваем — иначе якоря слипнутся и дадут наложение у порта.
  for (const link of links) {
    if (link.fromAlong !== undefined || link.toAlong !== undefined) continue;
    // Связь с обязательной точкой (via) держит свою геометрию: выравнивание
    // якорей увело бы путь с контрольной точки.
    if (link.via?.length) continue;
    const side = sides.get(link.id);
    const bucket = adjusted.get(link.id);
    const from = cards.get(link.fromId);
    const to = cards.get(link.toId);
    if (!side || !bucket || !from || !to) continue;
    if (bucket.fromAlong === undefined || bucket.toAlong === undefined) continue;
    if (Math.abs(bucket.fromAlong - bucket.toAlong) < 0.5) continue;
    const facing =
      (side.fromSide === "right" && side.toSide === "left") ||
      (side.fromSide === "left" && side.toSide === "right") ||
      (side.fromSide === "bottom" && side.toSide === "top") ||
      (side.fromSide === "top" && side.toSide === "bottom");
    if (!facing) continue;
    const fromKey = `${link.fromId}|${side.fromSide}`;
    const toKey = `${link.toId}|${side.toSide}`;
    if ((edgeCount.get(fromKey) ?? 0) > 1 || (edgeCount.get(toKey) ?? 0) > 1) continue;
    const rf = usableRange(from, side.fromSide);
    const rt = usableRange(to, side.toSide);
    const lo = Math.max(rf.lo, rt.lo);
    const hi = Math.min(rf.hi, rt.hi);
    if (hi - lo < 8) continue;
    const common = clamp((bucket.fromAlong + bucket.toAlong) / 2, lo, hi);
    // Мягкое выравнивание: якорь не «ползёт» за далеко перемещённым соседом
    // (иначе одиночный якорь теряет стабильность при драге карточки).
    if (
      Math.abs(common - bucket.fromAlong) > MAX_ALIGN_SHIFT ||
      Math.abs(common - bucket.toAlong) > MAX_ALIGN_SHIFT
    ) {
      continue;
    }
    if (Math.abs(common - bucket.fromAlong) < 0.5 && Math.abs(common - bucket.toAlong) < 0.5) {
      continue;
    }
    bucket.fromAlong = common;
    bucket.toAlong = common;
    adjusted.set(link.id, bucket);
  }

  const out = new Map<string, PortEnds>();
  for (const link of links) {
    const from = cards.get(link.fromId);
    const to = cards.get(link.toId);
    const side = sides.get(link.id);
    const along = adjusted.get(link.id);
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
