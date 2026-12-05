import { parsePowermap, type PowerModel, type PowerPerson } from "@/vendor/code2graph/engines/powermap";
import type { ExtParseError } from "@/vendor/code2graph/types";
import {
  docSchema,
  newDoc,
  newDocId,
  type LinkStyleDef,
  type Person,
  type PowerMapDoc,
  type Relation,
} from "@/core/model/doc";

export interface ParseOutcome {
  ok: boolean;
  doc?: PowerMapDoc;
  errors: ExtParseError[];
}

function codeOf(swatch: { code: string } | undefined): string | undefined {
  return swatch?.code;
}

function toPerson(p: PowerPerson): Person {
  const person: Person = { id: p.id, name: p.name };
  if (p.title) person.title = p.title;
  const role = codeOf(p.role);
  if (role) person.role = role as Person["role"];
  const influence = codeOf(p.influence);
  if (influence) person.influence = influence as Person["influence"];
  const action = codeOf(p.action);
  if (action) person.action = action as Person["action"];
  const attitude = codeOf(p.attitude);
  if (attitude) person.attitude = attitude as Person["attitude"];
  if (p.counterpart && p.counterpart !== "-") person.counterpart = p.counterpart;
  if (p.gender) person.gender = p.gender;
  if (p.team) person.team = p.team;
  if (p.photo) person.photoUrl = p.photo;
  return person;
}

/** PowerModel движка → документ приложения. Ручные позиции переносятся как есть. */
export function fromPowerModel(model: PowerModel, sourceTitle?: string): PowerMapDoc {
  const doc = newDoc();
  doc.meta.title = model.title || sourceTitle || doc.meta.title;
  if (model.company) doc.meta.company = model.company;
  doc.legend.on = model.legend;
  doc.comms = model.comms;
  doc.people = model.people.map(toPerson);

  // Позиции только для известных карточек: id из `x=`/`y=` без узла отбрасываем.
  const known = new Set(doc.people.map((p) => p.id));
  for (const [id, pos] of Object.entries(model.positions ?? {})) {
    if (!known.has(id)) continue;
    doc.positions[id] = { x: pos.x, y: pos.y, ...(pos.pinned === false ? { pinned: false } : {}) };
  }

  const seen = new Set<string>();
  const relations: Relation[] = [];
  for (const r of model.reports) {
    const id = `rep:${r.from}->${r.to}`;
    if (seen.has(id)) continue;
    seen.add(id);
    relations.push({
      id,
      from: r.from,
      to: r.to,
      kind: "reports",
      style: r.style === "dotted" ? "dash" : "solid",
    });
  }
  model.influences.forEach((e, i) => {
    relations.push({
      id: `inf:${e.from}->${e.to}:${i}`,
      from: e.from,
      to: e.to,
      kind: "influence",
      linkType: e.name,
      ...(e.label ? { label: e.label } : {}),
      ...(e.both ? { both: true } : {}),
    });
  });
  doc.relations = relations;

  doc.teams = model.teams.map((t) => ({
    id: t.id,
    label: t.title,
    ...(t.parent ? { parent: t.parent } : {}),
    ...(t.fill ? { fill: t.fill } : {}),
    ...(t.stroke ? { stroke: t.stroke } : {}),
    ...(t.dash ? { style: t.dash } : {}),
    ...(t.strokeWidth !== undefined ? { strokeWidth: t.strokeWidth } : {}),
    radius: t.radius,
    padding: t.padding,
    ...(t.frame === false ? { frame: false } : {}),
  }));

  doc.linkStyles = model.links.map<LinkStyleDef>((l) => ({
    name: l.name,
    color: l.color,
    style: l.style,
    label: l.label,
    width: l.width,
  }));

  return docSchema.parse(doc);
}

export function parseMermaid(source: string): ParseOutcome {
  const res = parsePowermap(source);
  if (!res.ok || !res.value) return { ok: false, errors: res.errors };
  try {
    const doc = fromPowerModel(res.value);
    return { ok: true, doc, errors: [] };
  } catch (e) {
    return {
      ok: false,
      errors: [{ message: e instanceof Error ? e.message : String(e), line: 1, col: 0 }],
    };
  }
}

export { newDocId };
