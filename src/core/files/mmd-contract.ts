/**
 * Контракт совместимости `.mmd` (BL-146): структурный отпечаток документа
 * для сравнения round-trip без нестабильных id связей.
 */
import type { PowerMapDoc } from "@/core/model/doc";
import { relationBothWays } from "@/core/model/arrows";

export interface PersonPrint {
  id: string;
  name: string;
  title?: string;
  role?: string;
  influence?: string;
  action?: string;
  attitude?: string;
  gender?: string;
  team?: string;
  counterpart?: string;
}

export interface RelationPrint {
  from: string;
  to: string;
  kind: string;
  linkType?: string;
  label?: string;
  both?: boolean;
}

export interface TeamPrint {
  id: string;
  label?: string;
  parent?: string;
  fill?: string;
  stroke?: string;
}

export interface LinkStylePrint {
  name: string;
  color: string;
  style: string;
  label: string;
}

export interface PositionPrint {
  id: string;
  x: number;
  y: number;
  pinned?: boolean;
}

export interface DocFingerprint {
  title: string;
  company?: string;
  people: PersonPrint[];
  relations: RelationPrint[];
  teams: TeamPrint[];
  linkStyles: LinkStylePrint[];
  positions: PositionPrint[];
}

function sortById<T extends { id: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.id.localeCompare(b.id));
}

function sortRelations(items: RelationPrint[]): RelationPrint[] {
  return [...items].sort((a, b) =>
    `${a.from}|${a.to}|${a.kind}|${a.linkType ?? ""}|${a.label ?? ""}`.localeCompare(
      `${b.from}|${b.to}|${b.kind}|${b.linkType ?? ""}|${b.label ?? ""}`,
    ),
  );
}

/** Стабильный отпечаток людей / связей / команд / позиций. */
export function fingerprintDoc(doc: PowerMapDoc): DocFingerprint {
  return {
    title: doc.meta.title,
    ...(doc.meta.company ? { company: doc.meta.company } : {}),
    people: sortById(
      doc.people.map((p) => ({
        id: p.id,
        name: p.name,
        ...(p.title ? { title: p.title } : {}),
        ...(p.role ? { role: p.role } : {}),
        ...(p.influence ? { influence: p.influence } : {}),
        ...(p.action ? { action: p.action } : {}),
        ...(p.attitude ? { attitude: p.attitude } : {}),
        ...(p.gender ? { gender: p.gender } : {}),
        ...(p.team ? { team: p.team } : {}),
        ...(p.counterpart ? { counterpart: p.counterpart } : {}),
      })),
    ),
    relations: sortRelations(
      doc.relations.map((r) => ({
        from: r.from,
        to: r.to,
        kind: r.kind,
        ...(r.linkType ? { linkType: r.linkType } : {}),
        ...(r.label ? { label: r.label } : {}),
        ...(relationBothWays(r, doc) ? { both: true } : {}),
      })),
    ),
    teams: sortById(
      doc.teams.map((t) => ({
        id: t.id,
        ...(t.label ? { label: t.label } : {}),
        ...(t.parent ? { parent: t.parent } : {}),
        ...(t.fill ? { fill: t.fill } : {}),
        ...(t.stroke ? { stroke: t.stroke } : {}),
      })),
    ),
    linkStyles: [...doc.linkStyles]
      .map((l) => ({ name: l.name, color: l.color, style: l.style, label: l.label }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    positions: Object.entries(doc.positions)
      .map(([id, pos]) => ({
        id,
        x: pos.x,
        y: pos.y,
        ...(pos.pinned === false ? { pinned: false as const } : {}),
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
}

export function fingerprintWithoutPositions(doc: PowerMapDoc): Omit<DocFingerprint, "positions"> {
  const full = fingerprintDoc(doc);
  const { positions: _drop, ...rest } = full;
  return rest;
}
