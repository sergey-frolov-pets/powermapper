/**
 * Глобальное назначение якорей.
 *
 * На каждой грани карточки якоря равномерно: n связей → позиции i/(n+1)
 * (1 — середина, 2 — концы центральной трети и т.д.). У одной связи оба конца
 * по возможности на одном коридоре (без микро-Z).
 */

import { cornerInset, type Box, type Port } from "./link";
import { projectToPerimeter } from "./minimal";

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
/** Минимальный зазор между якорями на одной грани: ширина стрелки (7) + воздух. */
export const MIN_ANCHOR_GAP = 14;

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
    // Грань — ближайшая к точке драга, а не к центру карточки (требование 08.12).
    const viaPair: [Side, Side] = [
      projectToPerimeter(from, via[0]).side,
      projectToPerimeter(to, via[via.length - 1]).side,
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

  // Слоты на грани: цель — координата второго конца связи (линия прямой),
  // затем минимальный раздвиг, чтобы якоря не слипались под стрелкой.
  // Явный along после драга — как есть.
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
    // Фиксированный along после драга: мягкий inset (как portAt), не even-slot 12px.
    const softLo = (side === "top" || side === "bottom" ? card.x : card.y) + 4;
    const softHi =
      (side === "top" || side === "bottom" ? card.x + card.width : card.y + card.height) - 4;
    // Якорь держим не ближе углового отступа: 16 px от угла (стрелка не липнет).
    const nearLo = Math.min(card.x + 16, hi);
    const nearHi = Math.max(card.x + card.width - 16, lo);
    const wide = side === "left" || side === "right";
    const pLo = wide ? Math.min(card.y + 16, hi) : nearLo;
    const pHi = wide ? Math.max(card.y + card.height - 16, lo) : nearHi;
    const place = unique.map((slot) => {
      const fixed = slot.fixed !== undefined ? clamp(slot.fixed, softLo, softHi) : undefined;
      return {
        slot,
        fixed,
        pos: fixed ?? clamp(slot.prefer, Math.max(lo, pLo), Math.min(hi, pHi)),
      };
    });
    if (place.length * MIN_ANCHOR_GAP <= hi - lo) {
      // Минимальный раздвиг от «идеальных» координат: вперёд, затем назад.
      for (let i = 0; i < place.length; i += 1) {
        const want = i === 0 ? Math.max(lo, pLo) : place[i - 1].pos + MIN_ANCHOR_GAP;
        if (place[i].pos < want) place[i].pos = want;
        const fi = place[i].fixed;
        if (fi !== undefined) place[i].pos = fi;
        else place[i].pos = clamp(place[i].pos, lo, hi);
      }
      for (let i = place.length - 1; i >= 0; i -= 1) {
        const want = i === place.length - 1 ? Math.min(hi, pHi) : place[i + 1].pos - MIN_ANCHOR_GAP;
        if (place[i].pos > want) place[i].pos = want;
        const fi = place[i].fixed;
        if (fi !== undefined) place[i].pos = fi;
        else place[i].pos = clamp(place[i].pos, lo, hi);
      }
    } else {
      const positions = evenEdgeSlots(place.length, lo, hi);
      place.forEach((p, i) => {
        p.pos = p.fixed ?? positions[i] ?? p.pos;
      });
    }
    for (const p of place) {
      const bucket = adjusted.get(p.slot.linkId) ?? {};
      if (p.slot.end === "from") bucket.fromAlong = p.pos;
      else bucket.toAlong = p.pos;
      adjusted.set(p.slot.linkId, bucket);
    }
  }

  // ── Порядок якорей на грани ───────────────────────────────────────────────
  // Две связи с одной грани, у которых вторые концы стоят в обратном порядке,
  // заведомо пересекаются. Меняем якоря местами — обмен позициями, не пересчёт.
  const slotAlong = (s: EdgeSlot): number => {
    const b = adjusted.get(s.linkId);
    return (s.end === "from" ? b?.fromAlong : b?.toAlong) ?? Number.NaN;
  };
  const peerAlong = (s: EdgeSlot): number => {
    const b = adjusted.get(s.linkId);
    return (s.end === "from" ? b?.toAlong : b?.fromAlong) ?? Number.NaN;
  };
  const setAlong = (s: EdgeSlot, v: number): void => {
    const b = adjusted.get(s.linkId);
    if (!b) return;
    if (s.end === "from") b.fromAlong = v;
    else b.toAlong = v;
  };
  const uniqueFace = (slots: readonly EdgeSlot[]): EdgeSlot[] => {
    const seen = new Set<string>();
    const out: EdgeSlot[] = [];
    for (const s of slots) {
      const id = `${s.linkId}|${s.end}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(s);
    }
    return out;
  };

  for (let pass = 0; pass < 2; pass += 1) {
    let swapped = 0;
    for (const slots of edgeSlots.values()) {
      const unique = uniqueFace(slots);
      if (unique.length < 2) continue;
      const ordered = [...unique].sort((a, b) => slotAlong(a) - slotAlong(b));
      for (let i = 0; i + 1 < ordered.length; i += 1) {
        const a = ordered[i];
        const b = ordered[i + 1];
        if (a.fixed !== undefined || b.fixed !== undefined) continue;
        const pa = peerAlong(a);
        const pb = peerAlong(b);
        if (!Number.isFinite(pa) || !Number.isFinite(pb) || pa <= pb) continue;
        const va = slotAlong(a);
        const vb = slotAlong(b);
        setAlong(a, vb);
        setAlong(b, va);
        swapped += 1;
      }
    }
    if (swapped === 0) break;
  }

  // ── Прямая линия важнее равномерности ─────────────────────────────────────
  // Если на одной грани якорь связи единственный, а на другой — слот общего
  // коридора, свободный якорь сдвигаем к слоту (в пределах своей грани, с
  // учётом ширины стрелки). Недолёт до 24 px — двигаем и сам слот.
  const facingPair = (fs: Side, ts: Side): boolean =>
    (fs === "right" && ts === "left") ||
    (fs === "left" && ts === "right") ||
    (fs === "bottom" && ts === "top") ||
    (fs === "top" && ts === "bottom");

  for (const link of links) {
    if (link.fromAlong !== undefined || link.toAlong !== undefined) continue;
    if (link.via?.length) continue;
    const side = sides.get(link.id);
    const bucket = adjusted.get(link.id);
    const from = cards.get(link.fromId);
    const to = cards.get(link.toId);
    if (!side || !bucket || !from || !to) continue;
    if (bucket.fromAlong === undefined || bucket.toAlong === undefined) continue;
    if (!facingPair(side.fromSide, side.toSide)) continue;
    const nf = edgeCount.get(`${link.fromId}|${side.fromSide}`) ?? 0;
    const nt = edgeCount.get(`${link.toId}|${side.toSide}`) ?? 0;
    // Интересен ровно один свободный конец: оба свободных — случай общего
    // коридора ниже, оба занятых — сдвигать некуда.
    if ((nf === 1) === (nt === 1)) continue;
    const freeIsFrom = nf === 1;
    const freeBox = freeIsFrom ? from : to;
    const freeSide = freeIsFrom ? side.fromSide : side.toSide;
    const holdKey = freeIsFrom
      ? `${link.toId}|${side.toSide}`
      : `${link.fromId}|${side.fromSide}`;
    const range = usableRange(freeBox, freeSide);
    // Углы: якорь не ближе 16 px от кромки-перпендикуляра (стрелка не липнет).
    const horiz = freeSide === "top" || freeSide === "bottom";
    const edgeLo = (horiz ? freeBox.x : freeBox.y) + 16;
    const edgeHi = (horiz ? freeBox.x + freeBox.width : freeBox.y + freeBox.height) - 16;
    range.lo = Math.max(range.lo, Math.min(edgeLo, range.hi));
    range.hi = Math.min(range.hi, Math.max(edgeHi, range.lo));
    const hold = freeIsFrom ? bucket.toAlong : bucket.fromAlong;
    let target = hold;
    if (target < range.lo || target > range.hi) {
      // Слот почти попал в грань — доводим его, если не слипнется с соседями.
      const want = clamp(hold, range.lo, range.hi);
      if (Math.abs(want - hold) > MAX_ALIGN_SHIFT) continue;
      const neighbours = uniqueFace(edgeSlots.get(holdKey) ?? []).filter(
        (s) => !(s.linkId === link.id && s.end === (freeIsFrom ? "to" : "from")),
      );
      const clash = neighbours.some((s) => Math.abs(slotAlong(s) - want) < MIN_ANCHOR_GAP);
      if (clash) continue;
      target = want;
      if (freeIsFrom) bucket.toAlong = want;
      else bucket.fromAlong = want;
    }
    if (freeIsFrom) bucket.fromAlong = target;
    else bucket.toAlong = target;
    adjusted.set(link.id, bucket);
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
    // Якорь не ближе 16 px к углам грани (инвариант lanes-тестов).
    const horizT = side.toSide === "top" || side.toSide === "bottom";
    const cLoT = (horizT ? to.x : to.y) + 16;
    const cHiT = (horizT ? to.x + to.width : to.y + to.height) - 16;
    bucket.toAlong = clamp(
      bucket.fromAlong,
      Math.max(bt.lo, Math.min(cLoT, bt.hi)),
      Math.min(bt.hi, Math.max(cHiT, bt.lo)),
    );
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
