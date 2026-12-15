/**
 * Полный и компактный вид держат свои позиции карточек, подписи, линии,
 * легенды и таблицы коммуникаций. Переключение восстанавливает снимок.
 */
import type { CardView } from "@/core/layout";
import type { PowerMapDoc, Relation } from "@/core/model/doc";

const GEOM_KEYS = ["via", "labelAt", "fromSide", "toSide", "fromAlong", "toAlong"] as const;

type GeomKey = (typeof GEOM_KEYS)[number];
type RelationGeom = Pick<Relation, GeomKey>;

export interface PlacedPoint {
  id: string;
  x: number;
  y: number;
}

function cloneGeom(rel: Relation): RelationGeom | undefined {
  const geom: RelationGeom = {};
  let any = false;
  if (rel.via?.length) {
    geom.via = rel.via.map((p) => ({ x: p.x, y: p.y }));
    any = true;
  }
  if (rel.labelAt) {
    geom.labelAt = { x: rel.labelAt.x, y: rel.labelAt.y };
    any = true;
  }
  if (rel.fromSide) {
    geom.fromSide = rel.fromSide;
    any = true;
  }
  if (rel.toSide) {
    geom.toSide = rel.toSide;
    any = true;
  }
  if (rel.fromAlong !== undefined) {
    geom.fromAlong = rel.fromAlong;
    any = true;
  }
  if (rel.toAlong !== undefined) {
    geom.toAlong = rel.toAlong;
    any = true;
  }
  return any ? geom : undefined;
}

function applyGeom(rel: Relation, geom: RelationGeom | undefined): Relation {
  const next: Relation = { ...rel };
  for (const key of GEOM_KEYS) delete next[key];
  if (!geom) return next;
  return { ...next, ...geom, via: geom.via?.map((p) => ({ ...p })), labelAt: geom.labelAt ? { ...geom.labelAt } : undefined };
}

function capture(doc: PowerMapDoc, placed: readonly PlacedPoint[]) {
  const positions: PowerMapDoc["positions"] = {};
  const seen = new Set<string>();
  for (const card of placed) {
    seen.add(card.id);
    const saved = doc.positions[card.id];
    positions[card.id] = {
      x: Math.round(saved?.x ?? card.x),
      y: Math.round(saved?.y ?? card.y),
      ...(saved?.pinned ? { pinned: true } : {}),
    };
  }
  for (const [id, point] of Object.entries(doc.positions)) {
    if (seen.has(id)) continue;
    positions[id] = { x: point.x, y: point.y, ...(point.pinned ? { pinned: true } : {}) };
  }
  const relations: Record<string, RelationGeom> = {};
  for (const rel of doc.relations) {
    const geom = cloneGeom(rel);
    if (geom) relations[rel.id] = geom;
  }
  const legend =
    doc.legend.x !== undefined && doc.legend.y !== undefined
      ? { x: doc.legend.x, y: doc.legend.y }
      : undefined;
  return {
    positions,
    relations,
    ...(legend ? { legend } : {}),
    ...(doc.commsAt ? { commsAt: { x: doc.commsAt.x, y: doc.commsAt.y } } : {}),
  };
}

function legendOf(doc: PowerMapDoc, at: { x: number; y: number } | undefined): PowerMapDoc["legend"] {
  const rest: PowerMapDoc["legend"] = { on: doc.legend.on };
  if (!at) return rest;
  return { ...rest, x: at.x, y: at.y };
}

/** Сменить вид: запомнить текущий снимок и вернуть снимок другого вида. */
export function switchCardView(
  doc: PowerMapDoc,
  from: CardView,
  to: CardView,
  placed: readonly PlacedPoint[],
): PowerMapDoc {
  if (from === to) return doc;
  const viewLayouts = { ...(doc.viewLayouts ?? {}), [from]: capture(doc, placed) };
  const target = viewLayouts[to];
  const positions: PowerMapDoc["positions"] = {};
  if (target) {
    for (const [id, point] of Object.entries(target.positions)) {
      positions[id] = { x: point.x, y: point.y, ...(point.pinned ? { pinned: true } : {}) };
    }
  }
  return {
    ...doc,
    activeView: to,
    positions,
    relations: doc.relations.map((rel) => applyGeom(rel, target?.relations[rel.id])),
    legend: legendOf(doc, target?.legend),
    commsAt: target?.commsAt ? { x: target.commsAt.x, y: target.commsAt.y } : undefined,
    viewLayouts,
  };
}
