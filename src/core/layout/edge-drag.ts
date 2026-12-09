/**
 * Логика перетаскивания связи: якорь по периметру или изгиб (via).
 * Хват середины / увод от хорды — вставка via, чтобы кривая выгибалась
 * за указателем (в т.ч. в обратную сторону). Прямая via не получает.
 */

import type { Box } from "./link";
import { alongFromPoint } from "./anchor-sticky";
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
  /** Абсолютная координата вдоль грани (непрерывный драг). */
  fromAlong?: number;
  toAlong?: number;
  via: Pt[];
  viaIndex: number;
  /** Явная прямая: via не добавляем, тип не меняем. */
  straight: boolean;
}

/** Порог увода от хорды / поперечный сдвиг → via (как drag section в draw.io). */
const VIA_INSERT_GAP = 20;
/**
 * Обход углов якорем: снаружи карточки до этой дистанции двигаем грань,
 * не via (иначе «бюджет» с верха на бок перехватывается изгибом).
 */
const ANCHOR_WALK = 96;
/** Доля длины хорды: хват «тела» связи, не конца. */
const MID_GRAB_FRAC = 0.36;
const MID_GRAB_MIN = 16;
const MID_GRAB_MAX = 52;
const MID_GRAB_BIAS = 8;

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
  const along = n.x !== 0 ? dx * n.x : dy * n.y;
  if (along < 0) return false;
  const cross = n.x !== 0 ? Math.abs(dy) : Math.abs(dx);
  const half = n.x !== 0 ? box.height * 0.75 + 40 : box.width * 0.75 + 40;
  return cross <= half + along;
}

/**
 * Ближайшая точка на периметре прямоугольника → грань и координата вдоль неё.
 * Обход снаружи даёт непрерывный переход низ→бок→верх без прыжка через карточку.
 */
export function projectToPerimeter(
  box: Box,
  point: Pt,
): { side: Side; along: number; point: Pt } {
  const l = box.x;
  const r = box.x + box.width;
  const t = box.y;
  const b = box.y + box.height;
  const cx = clamp(point.x, l, r);
  const cy = clamp(point.y, t, b);
  const inside = point.x >= l && point.x <= r && point.y >= t && point.y <= b;

  if (inside) {
    const dt = cy - t;
    const db = b - cy;
    const dl = cx - l;
    const dr = r - cx;
    const best = Math.min(dt, db, dl, dr);
    if (best === dt) return { side: "top", along: cx, point: { x: cx, y: t } };
    if (best === db) return { side: "bottom", along: cx, point: { x: cx, y: b } };
    if (best === dl) return { side: "left", along: cy, point: { x: l, y: cy } };
    return { side: "right", along: cy, point: { x: r, y: cy } };
  }

  // Снаружи: прямые зоны и углы.
  if (point.x < l && point.y >= t && point.y <= b) {
    return { side: "left", along: cy, point: { x: l, y: cy } };
  }
  if (point.x > r && point.y >= t && point.y <= b) {
    return { side: "right", along: cy, point: { x: r, y: cy } };
  }
  if (point.y < t && point.x >= l && point.x <= r) {
    return { side: "top", along: cx, point: { x: cx, y: t } };
  }
  if (point.y > b && point.x >= l && point.x <= r) {
    return { side: "bottom", along: cx, point: { x: cx, y: b } };
  }

  // Угловые квадранты: ближе к какой стороне угла.
  if (point.x < l && point.y < t) {
    const dLeft = Math.hypot(point.x - l, point.y - clamp(point.y, t, b));
    const dTop = Math.hypot(point.x - clamp(point.x, l, r), point.y - t);
    return dLeft <= dTop
      ? { side: "left", along: t, point: { x: l, y: t } }
      : { side: "top", along: l, point: { x: l, y: t } };
  }
  if (point.x > r && point.y < t) {
    const dRight = Math.hypot(point.x - r, point.y - clamp(point.y, t, b));
    const dTop = Math.hypot(point.x - clamp(point.x, l, r), point.y - t);
    return dRight <= dTop
      ? { side: "right", along: t, point: { x: r, y: t } }
      : { side: "top", along: r, point: { x: r, y: t } };
  }
  if (point.x < l && point.y > b) {
    const dLeft = Math.hypot(point.x - l, point.y - clamp(point.y, t, b));
    const dBottom = Math.hypot(point.x - clamp(point.x, l, r), point.y - b);
    return dLeft <= dBottom
      ? { side: "left", along: b, point: { x: l, y: b } }
      : { side: "bottom", along: l, point: { x: l, y: b } };
  }
  // point.x > r && point.y > b
  const dRight = Math.hypot(point.x - r, point.y - clamp(point.y, t, b));
  const dBottom = Math.hypot(point.x - clamp(point.x, l, r), point.y - b);
  return dRight <= dBottom
    ? { side: "right", along: b, point: { x: r, y: b } }
    : { side: "bottom", along: r, point: { x: r, y: b } };
}

/** Конус от центра (тесты / совместимость); драг использует projectToPerimeter. */
export function nearestSide(box: Box, point: Pt, current?: Side): Side {
  const c = centerOf(box);
  const dx = point.x - c.x;
  const dy = point.y - c.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const bias = 0.82;
  const bx = current === "left" || current === "right" ? absDx * bias : absDx;
  const by = current === "top" || current === "bottom" ? absDy * bias : absDy;
  if (bx * box.height >= by * box.width) {
    return dx >= 0 ? "right" : "left";
  }
  return dy >= 0 ? "bottom" : "top";
}

/** Проекция на usable-диапазон грани. */
export function alongOnSide(box: Box, side: Side, point: Pt): number {
  const { lo, hi } = edgeUsableRange(box, side);
  const raw = side === "top" || side === "bottom" ? point.x : point.y;
  return clamp(raw, lo, hi);
}

/** Грань, допустимая для прямой: peer должен быть в секторе видимости. */
export function allowedSidesForStraight(box: Box, peer: Box, peerSide: Side): Side[] {
  const range = edgeUsableRange(peer, peerSide);
  const along = (range.lo + range.hi) / 2;
  const peerPort = portAt(peer, peerSide, along);
  return SIDES.filter((side) => inVisibilitySector(box, side, peerPort.point));
}

/** Расстояние до линии грани (для гистерезиса смены стороны). */
function distToSideLine(box: Box, side: Side, point: Pt): number {
  const l = box.x;
  const r = box.x + box.width;
  const t = box.y;
  const b = box.y + box.height;
  if (side === "top") return Math.hypot(point.x - clamp(point.x, l, r), point.y - t);
  if (side === "bottom") return Math.hypot(point.x - clamp(point.x, l, r), point.y - b);
  if (side === "left") return Math.hypot(point.x - l, point.y - clamp(point.y, t, b));
  return Math.hypot(point.x - r, point.y - clamp(point.y, t, b));
}

/** Не прыгать на соседнюю грань у угла от дрожания пальца. */
const SIDE_HYSTERESIS = 14;

/** Порог прилипания via к оси пятачка: 8 px — дрожание пальца, не осознанный изгиб. */
const VIA_STUB_SNAP = 8;

/**
 * Выбрать грань и along по указателю: периметр + правила видимости для прямой.
 */
export function pickAnchorOnPerimeter(
  box: Box,
  peer: Box,
  peerSide: Side,
  pointer: Pt,
  straight: boolean,
  current: Side,
  currentAlong?: number,
): { side: Side; along: number } {
  const hit = projectToPerimeter(box, pointer);
  let side = hit.side;
  // Гистерезис у угла: тач иначе щёлкает низ↔бок. Явный уход на бок
  // (dNew заметно меньше и не «оба у угла») — переключаем сразу.
  if (side !== current) {
    const dNew = distToSideLine(box, side, pointer);
    const dCur = distToSideLine(box, current, pointer);
    if (dCur + 4 < dNew) {
      side = current;
    } else if (Math.abs(dCur - dNew) < SIDE_HYSTERESIS && dCur < SIDE_HYSTERESIS) {
      side = current;
    }
  }
  if (straight) {
    const allowed = allowedSidesForStraight(box, peer, peerSide);
    if (!allowed.includes(side)) {
      side = allowed.includes(current) ? current : (allowed[0] ?? current);
    }
  }
  // Мягкий inset для драга: continuous crawl у угла (не 12px → скачок 19px).
  const horizontal = side === "top" || side === "bottom";
  const base = horizontal ? box.x : box.y;
  const size = horizontal ? box.width : box.height;
  const soft = 4;
  const lo = base + soft;
  const hi = base + size - soft;
  let raw: number;
  if (side === current) {
    raw = side === hit.side ? hit.along : horizontal ? pointer.x : pointer.y;
    // После смены грани along у угла: не скакать к pointer сразу на 40px.
    if (currentAlong !== undefined) {
      const maxStep = 14;
      raw = clamp(raw, currentAlong - maxStep, currentAlong + maxStep);
    }
  } else if (currentAlong !== undefined) {
    // Смена грани: ближайшая точка к предыдущему порту (без скачка ~19px).
    const prev = portAt(box, current, currentAlong).point;
    raw = horizontal ? prev.x : prev.y;
  } else if (horizontal) {
    raw =
      current === "left" ? box.x : current === "right" ? box.x + box.width : pointer.x;
  } else {
    raw =
      current === "top" ? box.y : current === "bottom" ? box.y + box.height : pointer.y;
  }
  return { side, along: clamp(raw, lo, hi) };
}

export function pickSideForDrag(
  box: Box,
  peer: Box,
  peerSide: Side,
  pointer: Pt,
  straight: boolean,
  current: Side,
): Side {
  return pickAnchorOnPerimeter(box, peer, peerSide, pointer, straight, current).side;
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

function bestViaSlot(chain: readonly Pt[], pointer: Pt): number {
  let slot = Math.max(0, chain.length - 1);
  let best = Infinity;
  for (let i = 0; i < chain.length - 1; i += 1) {
    const d = distToSegment(chain[i], chain[i + 1], pointer);
    if (d < best) {
      best = d;
      slot = i;
    }
  }
  return slot;
}

function portPoint(box: Box, side: Side, along?: number): Pt {
  const range = edgeUsableRange(box, side);
  const at = along ?? (range.lo + range.hi) / 2;
  return portAt(box, side, clamp(at, range.lo, range.hi)).point;
}

/**
 * Прилипание via к осям пятачков (линиям якорей вдоль их нормалей):
 * дрожание пальца на 2–3 px вокруг прямой иначе даёт зубцы вокруг опоры
 * на каждом кадре драга. Снапим в модели — тогда путь, точки и документ
 * согласованы: via хранится уже прилипшей. Осознанный изгиб дальше
 * 8 px от обеих осей остаётся как есть.
 */
function snapViaTremor(pointer: Pt, cards: EdgeDragCards, model: EdgeDragModel): Pt {
  const from = portPoint(cards.from, model.fromSide, model.fromAlong);
  const to = portPoint(cards.to, model.toSide, model.toAlong);
  // Ось — вдоль пятачка каждого конца: горизонтальный пятачок даёт ось Y,
  // вертикальный — ось X.
  const xs: number[] = [];
  const ys: number[] = [];
  if (model.fromSide === "top" || model.fromSide === "bottom") xs.push(from.x);
  else ys.push(from.y);
  if (model.toSide === "top" || model.toSide === "bottom") xs.push(to.x);
  else ys.push(to.y);
  let { x, y } = pointer;
  for (const axis of ys) {
    if (Math.abs(y - axis) <= VIA_STUB_SNAP) {
      y = axis;
      break;
    }
  }
  for (const axis of xs) {
    if (Math.abs(x - axis) <= VIA_STUB_SNAP) {
      x = axis;
      break;
    }
  }
  return { x, y };
}

function chordCross(a: Pt, b: Pt, p: Pt): { len: number; along: number; cross: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const tx = dx / len;
  const ty = dy / len;
  const along = (p.x - a.x) * tx + (p.y - a.y) * ty;
  const cross = (p.x - a.x) * -ty + (p.y - a.y) * tx;
  return { len, along, cross };
}

/**
 * Вставка via: поперечный увод от хорды на теле связи (draw.io / yFiles).
 * В узком зазоре «релиз» нельзя требовать «далеко от обеих карточек».
 */
function tryInsertVia(
  model: EdgeDragModel,
  cards: EdgeDragCards,
  pointer: Pt,
): EdgeDragModel | null {
  if (model.straight) return null;
  const fromPort = portPoint(cards.from, model.fromSide, model.fromAlong);
  const toPort = portPoint(cards.to, model.toSide, model.toAlong);
  const { len, along, cross } = chordCross(fromPort, toPort, pointer);
  const margin = Math.min(24, len * 0.18);
  const onBody = along > margin && along < len - margin;
  if (!onBody || Math.abs(cross) < VIA_INSERT_GAP) return null;
  const via = model.via.map((p) => ({ ...p }));
  const slot = bestViaSlot([fromPort, ...via, toPort], pointer);
  via.splice(slot, 0, snapViaTremor(pointer, cards, model));
  return {
    ...model,
    phase: "via",
    via,
    viaIndex: slot,
  };
}

/**
 * Старт драга: якорь у конца; середина кривой/ломаной — сразу via.
 */
export function startEdgeDrag(input: {
  pointer: Pt;
  from: Pt;
  to: Pt;
  via: readonly Pt[];
  fromSide: Side;
  toSide: Side;
  fromAlong?: number;
  toAlong?: number;
  straight: boolean;
  /** Если задан — тянем существующий via. */
  existingViaIndex?: number;
  /** Явный захват конца (ручка якоря) — не mid-grab. */
  forceEnd?: "from" | "to";
}): EdgeDragModel {
  const fromAlong = input.fromAlong ?? alongFromPoint(input.fromSide, input.from);
  const toAlong = input.toAlong ?? alongFromPoint(input.toSide, input.to);
  if (input.existingViaIndex !== undefined) {
    return {
      phase: "via",
      end: "from",
      fromSide: input.fromSide,
      toSide: input.toSide,
      fromAlong,
      toAlong,
      via: input.via.map((p) => ({ ...p })),
      viaIndex: input.existingViaIndex,
      straight: input.straight,
    };
  }
  if (input.forceEnd) {
    return {
      phase: "anchor",
      end: input.forceEnd,
      fromSide: input.fromSide,
      toSide: input.toSide,
      fromAlong,
      toAlong,
      via: input.via.map((p) => ({ ...p })),
      viaIndex: 0,
      straight: input.straight,
    };
  }
  const dFrom = Math.hypot(input.pointer.x - input.from.x, input.pointer.y - input.from.y);
  const dTo = Math.hypot(input.pointer.x - input.to.x, input.pointer.y - input.to.y);
  const nearEnd = Math.min(dFrom, dTo);
  const chordLen = Math.hypot(input.to.x - input.from.x, input.to.y - input.from.y) || 1;
  // Порог от длины: короткий «релиз» (~64px) иначе никогда не попадает в mid-grab.
  const midGrabEnd = Math.min(MID_GRAB_MAX, Math.max(MID_GRAB_MIN, chordLen * MID_GRAB_FRAC));
  // Середина непрямой: сразу via, якоря не трогаем — иначе дуга не выгнется обратно.
  if (!input.straight && nearEnd > midGrabEnd) {
    const chain = [input.from, ...input.via, input.to];
    const chordDist = distToSegment(input.from, input.to, input.pointer);
    if (chordDist < nearEnd - MID_GRAB_BIAS) {
      const via = input.via.map((p) => ({ ...p }));
      const slot = bestViaSlot(chain, input.pointer);
      via.splice(slot, 0, {
        x: Math.round(input.pointer.x),
        y: Math.round(input.pointer.y),
      });
      return {
        phase: "via",
        end: dFrom <= dTo ? "from" : "to",
        fromSide: input.fromSide,
        toSide: input.toSide,
        fromAlong,
        toAlong,
        via,
        viaIndex: slot,
        straight: input.straight,
      };
    }
  }
  return {
    phase: "anchor",
    end: dFrom <= dTo ? "from" : "to",
    fromSide: input.fromSide,
    toSide: input.toSide,
    fromAlong,
    toAlong,
    via: input.via.map((p) => ({ ...p })),
    viaIndex: 0,
    straight: input.straight,
  };
}

/**
 * Шаг драга: via следует за указателем; иначе якорь, при уводе от хорды — via.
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
    next.via[next.viaIndex] = snapViaTremor(pointer, cards, model);
    return next;
  }

  // Обход углов: пока указатель у схваченной карточки — только якорь.
  // Via из фазы anchor — лишь далеко от неё (середину берёт mid-grab при старте).
  const active = next.end === "from" ? cards.from : cards.to;
  if (distToBox(active, pointer) > ANCHOR_WALK) {
    const inserted = tryInsertVia(next, cards, pointer);
    if (inserted) return inserted;
  }

  // Двигаем только схваченный конец: якорь = грань + along на этой карточке.
  // Второй конец не трогаем — иначе «конкретный» якорь на другой карточке срывается.
  if (next.end === "from") {
    const hit = pickAnchorOnPerimeter(
      cards.from,
      cards.to,
      next.toSide,
      pointer,
      next.straight,
      next.fromSide,
      next.fromAlong,
    );
    next.fromSide = hit.side;
    next.fromAlong = hit.along;
  } else {
    const hit = pickAnchorOnPerimeter(
      cards.to,
      cards.from,
      next.fromSide,
      pointer,
      next.straight,
      next.toSide,
      next.toAlong,
    );
    next.toSide = hit.side;
    next.toAlong = hit.along;
  }

  return next;
}
