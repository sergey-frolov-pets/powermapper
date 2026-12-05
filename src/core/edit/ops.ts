/**
 * Правки документа: карточки, связи, дубли, удаление (BL-98/99/100).
 *
 * Всё здесь — чистые функции «документ → документ»: UI только вызывает их и
 * пишет шаг в историю. Так операции тестируются без DOM и не тянут Vue.
 */
import type { Person, PowerMapDoc, Relation } from "@/core/model/doc";

/** Похоже на идентификатор: латиница, цифры, дефис, подчёркивание. */
export const ID_RE = /^[a-z][a-z0-9_-]*$/i;

export function isIdFree(doc: PowerMapDoc, id: string): boolean {
  return !doc.people.some((p) => p.id === id);
}

/** Свободный id на основе желаемого: `cfo`, `cfo-2`, `cfo-3`. */
export function uniqueId(doc: PowerMapDoc, base: string): string {
  const root = base.trim() && ID_RE.test(base.trim()) ? base.trim() : "person";
  if (isIdFree(doc, root)) return root;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${root}-${n}`;
    if (isIdFree(doc, candidate)) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

/** Транслит для id из имени: «Иван Петров» → «ivan-petrov». */
const TRANSLIT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i",
  й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t",
  у: "u", ф: "f", х: "h", ц: "c", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "",
  э: "e", ю: "yu", я: "ya",
};

export function idFromName(name: string): string {
  const latin = [...name.toLowerCase()]
    .map((ch) => TRANSLIT[ch] ?? ch)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return latin.slice(0, 40) || "person";
}

export interface Point {
  x: number;
  y: number;
}

export function updatePerson(doc: PowerMapDoc, id: string, patch: Partial<Person>): PowerMapDoc {
  const index = doc.people.findIndex((p) => p.id === id);
  if (index < 0) return doc;
  const people = doc.people.slice();
  people[index] = { ...people[index], ...patch };
  return { ...doc, people };
}

export function addPerson(
  doc: PowerMapDoc,
  input: { name: string; id?: string; at?: Point; team?: string },
): { doc: PowerMapDoc; id: string } {
  const id = uniqueId(doc, input.id ?? idFromName(input.name));
  const person: Person = { id, name: input.name.trim() || "Без имени" };
  if (input.team) person.team = input.team;
  const next: PowerMapDoc = { ...doc, people: [...doc.people, person] };
  if (input.at) {
    next.positions = { ...next.positions, [id]: { ...roundPoint(input.at), pinned: true } };
  }
  return { doc: next, id };
}

function roundPoint(p: Point): Point {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

/** Удаление карточек: вместе с ними уходят их связи и ручные позиции. */
export function removePeople(doc: PowerMapDoc, ids: string[]): PowerMapDoc {
  const drop = new Set(ids);
  if (!drop.size) return doc;
  const people = doc.people.filter((p) => !drop.has(p.id));
  if (people.length === doc.people.length) return doc;
  const relations = doc.relations.filter((r) => !drop.has(r.from) && !drop.has(r.to));
  const positions = { ...doc.positions };
  for (const id of drop) delete positions[id];
  return { ...doc, people, relations, positions };
}

/** Дублирование: новые id, «(копия)» в имени, сдвиг на offset от текущего места. */
export function duplicatePeople(
  doc: PowerMapDoc,
  ids: string[],
  options: { offset?: Point; positions?: Record<string, Point> } = {},
): { doc: PowerMapDoc; ids: string[] } {
  const offset = options.offset ?? { x: 28, y: 28 };
  const source = doc.people.filter((p) => ids.includes(p.id));
  if (!source.length) return { doc, ids: [] };

  const people = doc.people.slice();
  const positions = { ...doc.positions };
  const created: string[] = [];

  for (const person of source) {
    const id = uniqueId({ ...doc, people }, idFromName(person.name));
    people.push({ ...person, id, name: `${person.name} (копия)` });
    const base = options.positions?.[person.id] ?? doc.positions[person.id];
    if (base) {
      positions[id] = {
        x: Math.round(base.x + offset.x),
        y: Math.round(base.y + offset.y),
        pinned: true,
      };
    }
    created.push(id);
  }
  return { doc: { ...doc, people, positions }, ids: created };
}

export function updateRelation(
  doc: PowerMapDoc,
  id: string,
  patch: Partial<Relation>,
): PowerMapDoc {
  const index = doc.relations.findIndex((r) => r.id === id);
  if (index < 0) return doc;
  const relations = doc.relations.slice();
  relations[index] = { ...relations[index], ...patch };
  return { ...doc, relations };
}

/** Тип изгибов связи: точки в мировых координатах. */
type Waypoints = NonNullable<Relation["via"]>;

/**
 * Правка маршрута связи после перетаскивания линии.
 *
 * «Прямая» не умеет обходить карточки, поэтому первый изгиб переводит её в
 * «ломаную»: иначе линия режет карточки насквозь. Остальные стили не трогаем —
 * кривая и ломаная изгибы поддерживают как есть.
 */
export function routePatch(relation: Relation, via: Waypoints): Partial<Relation> {
  const patch: Partial<Relation> = { via: via.length ? via : undefined };
  if (via.length && relation.line === "straight") patch.line = "elbow";
  return patch;
}

function relationId(doc: PowerMapDoc, from: string, to: string, kind: Relation["kind"]): string {
  const base = `${from}-${kind}-${to}`;
  if (!doc.relations.some((r) => r.id === base)) return base;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${base}-${n}`;
    if (!doc.relations.some((r) => r.id === candidate)) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/**
 * Новая связь. null — если связывать нечего: та же карточка, неизвестный id
 * или такая связь уже есть (повтор молча не создаём).
 */
export function addRelation(
  doc: PowerMapDoc,
  input: { from: string; to: string; kind: Relation["kind"]; label?: string },
): { doc: PowerMapDoc; id: string } | null {
  if (input.from === input.to) return null;
  const known = new Set(doc.people.map((p) => p.id));
  if (!known.has(input.from) || !known.has(input.to)) return null;
  const exists = doc.relations.some(
    (r) => r.from === input.from && r.to === input.to && r.kind === input.kind,
  );
  if (exists) return null;
  const id = relationId(doc, input.from, input.to, input.kind);
  const relation: Relation = { id, from: input.from, to: input.to, kind: input.kind };
  if (input.label) relation.label = input.label;
  return { doc: { ...doc, relations: [...doc.relations, relation] }, id };
}

export function removeRelations(doc: PowerMapDoc, ids: string[]): PowerMapDoc {
  const drop = new Set(ids);
  if (!drop.size) return doc;
  const relations = doc.relations.filter((r) => !drop.has(r.id));
  return relations.length === doc.relations.length ? doc : { ...doc, relations };
}

export function assignTeam(doc: PowerMapDoc, ids: string[], team?: string): PowerMapDoc {
  const people = doc.people.map((p) => {
    if (!ids.includes(p.id)) return p;
    const next = { ...p };
    if (team) next.team = team;
    else delete next.team;
    return next;
  });
  return { ...doc, people };
}

// ─── Валидация полей карточки (BL-98) ────────────────────────────────────────

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const PHOTO_URL = /^(?:https?:\/\/|data:image\/)/i;

export interface PersonIssues {
  /** Блокирующие ошибки: сохранять такое нельзя. */
  errors: Record<string, string>;
  /** Мягкие замечания: сохранить можно, но подсвечиваем. */
  warnings: Record<string, string>;
}

export function validatePerson(
  doc: PowerMapDoc,
  person: Person,
  originalId?: string,
): PersonIssues {
  const errors: Record<string, string> = {};
  const warnings: Record<string, string> = {};

  if (!person.name.trim()) errors.name = "Имя не может быть пустым";
  else if (person.name.length > 80) warnings.name = "Длинное имя: не влезет в карточку целиком";

  const id = person.id;
  if (!id) errors.id = "id не может быть пустым";
  else if (!ID_RE.test(id)) errors.id = "id: латиница, цифры, дефис или подчёркивание";
  else if (id !== (originalId ?? id) && doc.people.some((p) => p.id === id)) {
    errors.id = "Такой id уже занят другой карточкой";
  }

  if (person.color && !HEX_COLOR.test(person.color)) errors.color = "Цвет — #rgb или #rrggbb";
  if (person.photoUrl && !PHOTO_URL.test(person.photoUrl)) {
    errors.photoUrl = "Ссылка должна начинаться с http(s):// или data:image/";
  }
  if (person.title && person.title.length > 120) warnings.title = "Длинная должность: обрежется";
  if (person.notes && person.notes.length > 2000) warnings.notes = "Заметка длиннее 2000 символов";
  if (person.counterpart && !doc.people.some((p) => p.id === person.counterpart || p.name === person.counterpart)) {
    warnings.counterpart = "Такой карточки нет: связь «визави» никуда не ведёт";
  }
  return { errors, warnings };
}

/** Найти связь «спонсор» — для подсказки в панели карточки. */
export function relationsOf(doc: PowerMapDoc, id: string): Relation[] {
  return doc.relations.filter((r) => r.from === id || r.to === id);
}
