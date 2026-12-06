/**
 * Стратегии импорта таблицы в документ + дифф (BL-104).
 * replace | update-id | merge-name.
 */
import { uniqueId } from "@/core/edit/ops";
import type { Person, PowerMapDoc, Relation, Team } from "@/core/model/doc";

export type ImportStrategy = "replace" | "update-id" | "merge-name";

export const IMPORT_STRATEGIES: { id: ImportStrategy; label: string; hint: string }[] = [
  {
    id: "replace",
    label: "Заменить карту",
    hint: "Новый документ из таблицы; текущие карточки не сохраняются",
  },
  {
    id: "update-id",
    label: "Обновить по id",
    hint: "Совпадение по id: обновить поля; новые id — добавить; остальные оставить",
  },
  {
    id: "merge-name",
    label: "Слить по имени",
    hint: "Совпадение по нормализованному ФИО; иначе добавить",
  },
];

export interface PersonDiff {
  id: string;
  name: string;
  kind: "add" | "update" | "remove" | "keep";
  changes?: string[];
}

export interface ImportDiff {
  strategy: ImportStrategy;
  people: PersonDiff[];
  relationsAdded: number;
  relationsRemoved: number;
  teamsAdded: number;
  summary: {
    added: number;
    updated: number;
    removed: number;
    kept: number;
  };
}

export function normalizePersonName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function personChanges(before: Person, after: Person): string[] {
  const keys: (keyof Person)[] = [
    "name",
    "title",
    "role",
    "influence",
    "action",
    "attitude",
    "counterpart",
    "gender",
    "team",
    "notes",
  ];
  const out: string[] = [];
  for (const key of keys) {
    const a = before[key] ?? "";
    const b = after[key] ?? "";
    if (String(a) !== String(b)) out.push(String(key));
  }
  const bf = JSON.stringify(before.fields ?? {});
  const af = JSON.stringify(after.fields ?? {});
  if (bf !== af) out.push("fields");
  return out;
}

function mergePerson(base: Person, patch: Person): Person {
  const next: Person = { ...base, ...patch, id: base.id };
  // Пустые optional из patch не должны затирать, если пришли undefined —
  // spread уже так работает. fields сливаем.
  if (base.fields || patch.fields) {
    next.fields = { ...base.fields, ...patch.fields };
  }
  return next;
}

function relationKey(r: Relation): string {
  return `${r.kind}|${r.from}|${r.to}|${r.linkType ?? ""}|${r.label ?? ""}`;
}

function mergeRelations(base: Relation[], incoming: Relation[]): {
  relations: Relation[];
  added: number;
  removed: number;
} {
  const map = new Map<string, Relation>();
  for (const r of base) map.set(relationKey(r), r);
  let added = 0;
  for (const r of incoming) {
    const key = relationKey(r);
    if (!map.has(key)) {
      map.set(key, r);
      added += 1;
    }
  }
  return { relations: [...map.values()], added, removed: 0 };
}

function mergeTeams(base: Team[], incoming: Team[]): { teams: Team[]; added: number } {
  const map = new Map(base.map((t) => [t.id, t]));
  let added = 0;
  for (const t of incoming) {
    if (!map.has(t.id)) {
      map.set(t.id, t);
      added += 1;
    } else {
      const prev = map.get(t.id)!;
      map.set(t.id, { ...prev, ...t, id: prev.id });
    }
  }
  return { teams: [...map.values()], added };
}

function summarize(people: PersonDiff[]): ImportDiff["summary"] {
  return {
    added: people.filter((p) => p.kind === "add").length,
    updated: people.filter((p) => p.kind === "update").length,
    removed: people.filter((p) => p.kind === "remove").length,
    kept: people.filter((p) => p.kind === "keep").length,
  };
}

function diffReplace(base: PowerMapDoc, incoming: PowerMapDoc): ImportDiff {
  const baseIds = new Set(base.people.map((p) => p.id));
  const incomingIds = new Set(incoming.people.map((p) => p.id));
  const people: PersonDiff[] = [
    ...incoming.people.map((p) => ({
      id: p.id,
      name: p.name,
      kind: (baseIds.has(p.id) ? "update" : "add") as PersonDiff["kind"],
      changes: baseIds.has(p.id)
        ? personChanges(base.people.find((x) => x.id === p.id)!, p)
        : undefined,
    })),
    ...base.people
      .filter((p) => !incomingIds.has(p.id))
      .map((p) => ({ id: p.id, name: p.name, kind: "remove" as const })),
  ];
  // Для update в replace помечаем только если реально есть изменения.
  for (const row of people) {
    if (row.kind === "update" && (!row.changes || !row.changes.length)) row.kind = "keep";
  }
  return {
    strategy: "replace",
    people,
    relationsAdded: incoming.relations.length,
    relationsRemoved: base.relations.length,
    teamsAdded: incoming.teams.length,
    summary: summarize(people),
  };
}

function applyReplace(base: PowerMapDoc, incoming: PowerMapDoc): PowerMapDoc {
  return {
    ...incoming,
    meta: {
      ...incoming.meta,
      id: base.meta.id,
      theme: base.meta.theme,
      locale: base.meta.locale || incoming.meta.locale,
    },
    strip: base.strip ?? incoming.strip,
    legend: base.legend ?? incoming.legend,
  };
}

function applyUpdateId(base: PowerMapDoc, incoming: PowerMapDoc): {
  doc: PowerMapDoc;
  diff: ImportDiff;
} {
  const byId = new Map(base.people.map((p) => [p.id, p]));
  const peopleDiff: PersonDiff[] = [];
  const nextPeople: Person[] = [];
  const seen = new Set<string>();

  for (const p of incoming.people) {
    const prev = byId.get(p.id);
    if (prev) {
      const merged = mergePerson(prev, p);
      const changes = personChanges(prev, merged);
      nextPeople.push(merged);
      peopleDiff.push({
        id: p.id,
        name: merged.name,
        kind: changes.length ? "update" : "keep",
        changes: changes.length ? changes : undefined,
      });
    } else {
      nextPeople.push(p);
      peopleDiff.push({ id: p.id, name: p.name, kind: "add" });
    }
    seen.add(p.id);
  }

  for (const p of base.people) {
    if (seen.has(p.id)) continue;
    nextPeople.push(p);
    peopleDiff.push({ id: p.id, name: p.name, kind: "keep" });
  }

  const { relations, added: relationsAdded } = mergeRelations(base.relations, incoming.relations);
  const { teams, added: teamsAdded } = mergeTeams(base.teams, incoming.teams);

  const doc: PowerMapDoc = {
    ...base,
    people: nextPeople,
    relations,
    teams,
    meta: { ...base.meta, title: incoming.meta.title || base.meta.title },
  };
  return {
    doc,
    diff: {
      strategy: "update-id",
      people: peopleDiff,
      relationsAdded,
      relationsRemoved: 0,
      teamsAdded,
      summary: summarize(peopleDiff),
    },
  };
}

function applyMergeName(base: PowerMapDoc, incoming: PowerMapDoc): {
  doc: PowerMapDoc;
  diff: ImportDiff;
} {
  const byName = new Map<string, Person>();
  for (const p of base.people) {
    const key = normalizePersonName(p.name);
    if (!byName.has(key)) byName.set(key, p);
  }

  const peopleDiff: PersonDiff[] = [];
  const nextPeople: Person[] = base.people.map((p) => ({ ...p }));
  const indexById = new Map(nextPeople.map((p, i) => [p.id, i]));
  const matchedBase = new Set<string>();
  const idRemap = new Map<string, string>(); // incoming id → final id
  let working: PowerMapDoc = { ...base, people: nextPeople };

  for (const p of incoming.people) {
    const key = normalizePersonName(p.name);
    const prev = byName.get(key);
    if (prev) {
      matchedBase.add(prev.id);
      idRemap.set(p.id, prev.id);
      const idx = indexById.get(prev.id)!;
      const merged = mergePerson(prev, { ...p, id: prev.id });
      const changes = personChanges(prev, merged);
      nextPeople[idx] = merged;
      peopleDiff.push({
        id: prev.id,
        name: merged.name,
        kind: changes.length ? "update" : "keep",
        changes: changes.length ? changes : undefined,
      });
    } else {
      const id = uniqueId(working, p.id);
      idRemap.set(p.id, id);
      const added = { ...p, id };
      nextPeople.push(added);
      indexById.set(id, nextPeople.length - 1);
      working = { ...working, people: nextPeople };
      byName.set(key, added);
      peopleDiff.push({ id, name: p.name, kind: "add" });
    }
  }

  for (const p of base.people) {
    if (matchedBase.has(p.id)) continue;
    peopleDiff.push({ id: p.id, name: p.name, kind: "keep" });
  }

  const remappedIncomingRelations: Relation[] = incoming.relations.map((r) => ({
    ...r,
    from: idRemap.get(r.from) ?? r.from,
    to: idRemap.get(r.to) ?? r.to,
    id: r.id,
  }));

  const { relations, added: relationsAdded } = mergeRelations(base.relations, remappedIncomingRelations);
  const remappedTeams = incoming.teams;
  const { teams, added: teamsAdded } = mergeTeams(base.teams, remappedTeams);

  const doc: PowerMapDoc = {
    ...base,
    people: nextPeople,
    relations,
    teams,
    meta: { ...base.meta, title: incoming.meta.title || base.meta.title },
  };
  return {
    doc,
    diff: {
      strategy: "merge-name",
      people: peopleDiff,
      relationsAdded,
      relationsRemoved: 0,
      teamsAdded,
      summary: summarize(peopleDiff),
    },
  };
}

/** Посчитать дифф без применения (для превью). */
export function previewImport(
  base: PowerMapDoc | null,
  incoming: PowerMapDoc,
  strategy: ImportStrategy,
): ImportDiff {
  if (!base || strategy === "replace") return diffReplace(base ?? incoming, incoming);
  if (strategy === "update-id") return applyUpdateId(base, incoming).diff;
  return applyMergeName(base, incoming).diff;
}

/** Применить стратегию: вернуть новый документ и дифф. */
export function applyImportStrategy(
  base: PowerMapDoc | null,
  incoming: PowerMapDoc,
  strategy: ImportStrategy,
): { doc: PowerMapDoc; diff: ImportDiff } {
  if (!base || strategy === "replace") {
    const doc = base ? applyReplace(base, incoming) : incoming;
    return { doc, diff: diffReplace(base ?? incoming, incoming) };
  }
  if (strategy === "update-id") return applyUpdateId(base, incoming);
  return applyMergeName(base, incoming);
}
