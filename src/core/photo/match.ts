/**
 * Сопоставление фото с карточками (BL-106):
 * колонка photo → id файла → нормализованное имя; ручная правка снаружи.
 */
import { idFromName } from "@/core/edit/ops";
import { normalizePersonName } from "@/core/import/strategy";
import type { Person } from "@/core/model/doc";
import { findPhoto, stemOf, type PhotoEntry, type PhotoIndex } from "./index-files";

export type MatchReason = "photo-column" | "id" | "name" | "manual";

export interface PhotoMatchRow {
  personId: string;
  personName: string;
  /** Путь в индексе; null — без фото. */
  photoPath: string | null;
  reason: MatchReason | null;
}

export interface PhotoMatchPlan {
  rows: PhotoMatchRow[];
  /** Файлы индекса, не привязанные ни к кому. */
  unused: string[];
  matched: number;
}

function photoHint(person: Person): string {
  const fromFields = person.fields?.photo?.trim() || person.fields?.фото?.trim();
  if (fromFields) return fromFields;
  const url = person.photoUrl?.trim();
  if (!url) return "";
  // Берём basename URL/пути.
  const cleaned = url.split("?")[0] ?? url;
  const parts = cleaned.split(/[/\\]/);
  return parts[parts.length - 1] || "";
}

function nameKeys(person: Person): string[] {
  const keys = new Set<string>();
  const norm = normalizePersonName(person.name);
  keys.add(norm);
  keys.add(norm.replace(/\s+/g, ""));
  keys.add(norm.replace(/\s+/g, "-"));
  keys.add(norm.replace(/\s+/g, "_"));
  const slug = idFromName(person.name);
  if (slug) {
    keys.add(slug);
    keys.add(slug.replace(/-/g, ""));
    keys.add(slug.replace(/-/g, "_"));
  }
  return [...keys].filter(Boolean);
}

function claim(
  usedPhotos: Set<string>,
  usedPeople: Set<string>,
  personId: string,
  entry: PhotoEntry | undefined,
): PhotoEntry | undefined {
  if (!entry) return undefined;
  if (usedPhotos.has(entry.path) || usedPeople.has(personId)) return undefined;
  usedPhotos.add(entry.path);
  usedPeople.add(personId);
  return entry;
}

/**
 * Авто-сопоставление: сначала колонка photo, затем id, затем имя.
 * Каждый файл и каждая карточка — не больше одного раза.
 */
export function suggestPhotoMatches(people: Person[], index: PhotoIndex): PhotoMatchPlan {
  const usedPhotos = new Set<string>();
  const usedPeople = new Set<string>();
  const byId = new Map<string, PhotoMatchRow>();

  for (const person of people) {
    byId.set(person.id, {
      personId: person.id,
      personName: person.name,
      photoPath: null,
      reason: null,
    });
  }

  // 1. Колонка photo / photoUrl
  for (const person of people) {
    const hint = photoHint(person);
    if (!hint) continue;
    const entry = claim(usedPhotos, usedPeople, person.id, findPhoto(index, hint));
    if (!entry) continue;
    byId.set(person.id, {
      personId: person.id,
      personName: person.name,
      photoPath: entry.path,
      reason: "photo-column",
    });
  }

  // 2. Stem === id
  for (const person of people) {
    if (usedPeople.has(person.id)) continue;
    const entry = claim(
      usedPhotos,
      usedPeople,
      person.id,
      findPhoto(index, person.id) ?? index.entries.find((e) => e.stem === person.id.toLowerCase()),
    );
    if (!entry) continue;
    byId.set(person.id, {
      personId: person.id,
      personName: person.name,
      photoPath: entry.path,
      reason: "id",
    });
  }

  // 3. Нормализованное имя / транслит
  const byStem = new Map<string, PhotoEntry[]>();
  for (const entry of index.entries) {
    if (usedPhotos.has(entry.path)) continue;
    const list = byStem.get(entry.stem) ?? [];
    list.push(entry);
    byStem.set(entry.stem, list);
  }

  for (const person of people) {
    if (usedPeople.has(person.id)) continue;
    let found: PhotoEntry | undefined;
    for (const key of nameKeys(person)) {
      const stem = stemOf(key.includes(".") ? key : `${key}.jpg`);
      const candidates = byStem.get(stem) ?? byStem.get(key) ?? [];
      found = candidates.find((e) => !usedPhotos.has(e.path));
      if (found) break;
      // Прямой поиск по findPhoto
      found = findPhoto(index, key);
      if (found && usedPhotos.has(found.path)) found = undefined;
      if (found) break;
    }
    const entry = claim(usedPhotos, usedPeople, person.id, found);
    if (!entry) continue;
    byId.set(person.id, {
      personId: person.id,
      personName: person.name,
      photoPath: entry.path,
      reason: "name",
    });
  }

  const rows = people.map(
    (p) =>
      byId.get(p.id) ?? {
        personId: p.id,
        personName: p.name,
        photoPath: null,
        reason: null,
      },
  );
  const unused = index.entries.filter((e) => !usedPhotos.has(e.path)).map((e) => e.path);
  return {
    rows,
    unused,
    matched: rows.filter((r) => r.photoPath).length,
  };
}

/** Применить ручную правку: personId → photoPath | null. */
export function applyManualMatches(
  plan: PhotoMatchPlan,
  index: PhotoIndex,
  overrides: Record<string, string | null>,
): PhotoMatchPlan {
  const used = new Set<string>();
  const rows = plan.rows.map((row) => {
    if (!(row.personId in overrides)) {
      if (row.photoPath) used.add(row.photoPath);
      return row;
    }
    const path = overrides[row.personId];
    if (!path) {
      return { ...row, photoPath: null, reason: null };
    }
    used.add(path);
    return { ...row, photoPath: path, reason: "manual" as const };
  });
  // Один файл — одна карточка: если путь занят дважды, оставляем первую.
  const seen = new Set<string>();
  const deduped = rows.map((row) => {
    if (!row.photoPath) return row;
    if (seen.has(row.photoPath)) {
      return { ...row, photoPath: null, reason: null };
    }
    seen.add(row.photoPath);
    return row;
  });
  const unused = index.entries.filter((e) => !seen.has(e.path)).map((e) => e.path);
  return {
    rows: deduped,
    unused,
    matched: deduped.filter((r) => r.photoPath).length,
  };
}

export function entryByPath(index: PhotoIndex, path: string): PhotoEntry | undefined {
  return index.entries.find((e) => e.path === path);
}
