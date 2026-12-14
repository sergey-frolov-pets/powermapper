/**
 * Правки документа: карточки, связи, дубли, удаление (BL-98/99/100).
 *
 * Всё здесь — чистые функции «документ → документ»: UI только вызывает их и
 * пишет шаг в историю. Так операции тестируются без DOM и не тянут Vue.
 */
import type { LinkStyleDef, Person, PowerMapDoc, Relation } from "@/core/model/doc";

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
 * Явная «прямая» тип не меняет и via не принимает — только грани якорей.
 * Ломаная/кривая (и стиль по умолчанию) принимают via как есть.
 */
export function routePatch(
  relation: Relation,
  via: Waypoints,
  sides?: {
    fromSide?: Relation["fromSide"];
    toSide?: Relation["toSide"];
    fromAlong?: number;
    toAlong?: number;
  },
): Partial<Relation> {
  const patch: Partial<Relation> = {};
  if (relation.line === "straight") {
    patch.via = undefined;
  } else {
    patch.via = via.length ? via : undefined;
  }
  if (sides?.fromSide !== undefined) patch.fromSide = sides.fromSide;
  if (sides?.toSide !== undefined) patch.toSide = sides.toSide;
  if (sides?.fromAlong !== undefined) patch.fromAlong = sides.fromAlong;
  if (sides?.toAlong !== undefined) patch.toAlong = sides.toAlong;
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
  input: {
    from: string;
    to: string;
    kind: Relation["kind"];
    label?: string;
    linkType?: string;
  },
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
  if (input.linkType) relation.linkType = input.linkType;
  return { doc: { ...doc, relations: [...doc.relations, relation] }, id };
}

/** Свободное имя типа связи: `mentor`, `mentor-2`. */
export function uniqueLinkStyleName(doc: PowerMapDoc, base: string): string {
  const root = base.trim() && ID_RE.test(base.trim()) ? base.trim() : "link";
  const taken = new Set(doc.linkStyles.map((l) => l.name.toLowerCase()));
  if (!taken.has(root.toLowerCase())) return root;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${root}-${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

const DEFAULT_LINK_STYLE: Omit<LinkStyleDef, "name"> = {
  color: "#6e7781",
  style: "solid",
  label: "",
  width: 1.4,
};

/** Новый тип связи. null — имя занято или не подходит под id. */
export function addLinkStyle(
  doc: PowerMapDoc,
  input: Partial<LinkStyleDef> & { name?: string } = {},
): { doc: PowerMapDoc; name: string } | null {
  const wanted = (input.name ?? "link").trim();
  if (!ID_RE.test(wanted)) return null;
  if (doc.linkStyles.some((l) => l.name.toLowerCase() === wanted.toLowerCase())) return null;
  const style: LinkStyleDef = {
    name: wanted,
    color: input.color ?? DEFAULT_LINK_STYLE.color,
    style: input.style ?? DEFAULT_LINK_STYLE.style,
    label: input.label ?? wanted,
    width: input.width ?? DEFAULT_LINK_STYLE.width,
    arrows: input.arrows,
  };
  return { doc: { ...doc, linkStyles: [...doc.linkStyles, style] }, name: wanted };
}

/**
 * Правка типа связи. При смене `name` переименовываем `linkType` у рёбер.
 * null — тип не найден, новое имя занято или невалидно.
 */
export function updateLinkStyle(
  doc: PowerMapDoc,
  name: string,
  patch: Partial<LinkStyleDef>,
): PowerMapDoc | null {
  const index = doc.linkStyles.findIndex((l) => l.name === name);
  if (index < 0) return null;
  const current = doc.linkStyles[index]!;
  const nextName = patch.name !== undefined ? patch.name.trim() : current.name;
  if (!ID_RE.test(nextName)) return null;
  if (
    nextName.toLowerCase() !== name.toLowerCase() &&
    doc.linkStyles.some((l) => l.name.toLowerCase() === nextName.toLowerCase())
  ) {
    return null;
  }
  const next: LinkStyleDef = {
    name: nextName,
    color: patch.color ?? current.color,
    style: patch.style ?? current.style,
    label: patch.label ?? current.label,
    width: patch.width ?? current.width,
    arrows: patch.arrows ?? current.arrows,
  };
  const linkStyles = doc.linkStyles.slice();
  linkStyles[index] = next;
  const relations =
    nextName === name
      ? doc.relations
      : doc.relations.map((r) => (r.linkType === name ? { ...r, linkType: nextName } : r));
  return { ...doc, linkStyles, relations };
}

/** Удаление типа: у рёбер с этим `linkType` поле снимаем. */
export function removeLinkStyle(doc: PowerMapDoc, name: string): PowerMapDoc {
  if (!doc.linkStyles.some((l) => l.name === name)) return doc;
  return {
    ...doc,
    linkStyles: doc.linkStyles.filter((l) => l.name !== name),
    relations: doc.relations.map((r) => {
      if (r.linkType !== name) return r;
      const next = { ...r };
      delete next.linkType;
      return next;
    }),
  };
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
// ─── Команды: создание, дублирование, роспуск (BL-166) ──────────────────────

/** Свободный id команды: `sales`, `sales-2`, … */
export function uniqueTeamId(doc: PowerMapDoc, base: string): string {
  return freeTeamId(new Set(doc.teams.map((t) => t.id)), base);
}

function freeTeamId(taken: Set<string>, base: string): string {
  // Имя группы может быть любым («Отдел продаж») — id делаем транслитом.
  const root = base.trim() ? idFromName(base) : "team";
  if (!taken.has(root)) return root;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${root}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

export function createTeam(
  doc: PowerMapDoc,
  input: { label?: string; parent?: string; id?: string } = {},
): { doc: PowerMapDoc; id: string } {
  const label = (input.label ?? "Новая группа").trim() || "Новая группа";
  const id = uniqueTeamId(doc, input.id ?? idFromName(label));
  const team: PowerMapDoc["teams"][number] = { id, label };
  if (input.parent) team.parent = input.parent;
  return { doc: { ...doc, teams: [...doc.teams, team] }, id };
}

/** Группа из выделенных карточек: новая команда, все карточки переезжают в неё. */
export function groupCards(
  doc: PowerMapDoc,
  ids: string[],
  input: { label?: string; parent?: string } = {},
): { doc: PowerMapDoc; id: string } {
  if (!ids.length) return { doc, id: "" };
  const res = createTeam(doc, input);
  return { doc: assignTeam(res.doc, ids, res.id), id: res.id };
}

export function updateTeam(
  doc: PowerMapDoc,
  id: string,
  patch: { label?: string; parent?: string; levels?: number },
): PowerMapDoc {
  const index = doc.teams.findIndex((t) => t.id === id);
  if (index < 0) return doc;
  const teams = doc.teams.slice();
  const next: PowerMapDoc["teams"][number] = { ...teams[index], ...patch };
  if (!next.parent) delete next.parent;
  if (next.levels === undefined) delete next.levels;
  teams[index] = next;
  return { ...doc, teams };
}

/** Видимая глубина структур группы: undefined — показать все уровни. */
export function setTeamLevels(doc: PowerMapDoc, id: string, levels: number | undefined): PowerMapDoc {
  return updateTeam(doc, id, { levels });
}

/** Раскрыть один следующий уровень свёрнутой группы (клик по «⋯ N»). */
export function expandTeamLevel(doc: PowerMapDoc, id: string): PowerMapDoc {
  const team = doc.teams.find((t) => t.id === id);
  if (!team) return doc;
  const current = team.levels ?? 0;
  return setTeamLevels(doc, id, current + 1);
}

/** Все команды поддерева, начиная с корня. */
function teamSubtree(doc: PowerMapDoc, teamId: string): string[] {
  const out = [teamId];
  for (let i = 0; i < out.length; i += 1) {
    for (const t of doc.teams) {
      if (t.parent === out[i] && !out.includes(t.id)) out.push(t.id);
    }
  }
  return out;
}

/** Дублирование команды: поддерево команд, участники и связи внутри копии. */
export function duplicateTeam(
  doc: PowerMapDoc,
  teamId: string,
  options: { positions?: Record<string, Point>; offset?: Point } = {},
): { doc: PowerMapDoc; teamId: string; ids: string[] } {
  const source = doc.teams.find((t) => t.id === teamId);
  if (!source) return { doc, teamId: "", ids: [] };
  const subtree = teamSubtree(doc, teamId);
  const offset = options.offset ?? { x: 60, y: 60 };
  const used = new Set(doc.teams.map((t) => t.id));
  const teamMap = new Map<string, string>();

  const teams = doc.teams.slice();
  for (const id of subtree) {
    const team = doc.teams.find((t) => t.id === id);
    if (!team) continue;
    const label = `${team.label || team.id} (копия)`;
    const nextId = freeTeamId(used, idFromName(label));
    used.add(nextId);
    teamMap.set(id, nextId);
    const copy: PowerMapDoc["teams"][number] = { ...team, id: nextId, label };
    if (team.parent && teamMap.has(team.parent)) copy.parent = teamMap.get(team.parent);
    teams.push(copy);
  }

  const people = doc.people.slice();
  const positions = { ...doc.positions };
  const idMap = new Map<string, string>();
  const created: string[] = [];
  for (const person of doc.people) {
    if (!person.team || !teamMap.has(person.team)) continue;
    const id = uniqueId({ ...doc, people }, idFromName(person.name));
    idMap.set(person.id, id);
    people.push({ ...person, id, name: `${person.name} (копия)`, team: teamMap.get(person.team) });
    const base = options.positions?.[person.id] ?? doc.positions[person.id];
    if (base) {
      positions[id] = { x: Math.round(base.x + offset.x), y: Math.round(base.y + offset.y), pinned: true };
    }
    created.push(id);
  }

  const relations = doc.relations.slice();
  for (const relation of doc.relations) {
    const from = idMap.get(relation.from);
    const to = idMap.get(relation.to);
    if (!from || !to) continue;
    relations.push({ ...relation, id: relationId({ ...doc, relations }, from, to, relation.kind), from, to });
  }

  const rootId = teamMap.get(teamId) ?? "";
  return { doc: { ...doc, teams, people, positions, relations }, teamId: rootId, ids: created };
}

/**
 * Роспуск группы. `keep` — люди остаются на карте, `people` — удаляются вместе с группой.
 * Вложенные команды поднимаются к родителю распущенной.
 */
export function dissolveTeam(
  doc: PowerMapDoc,
  teamId: string,
  mode: "keep" | "people",
): PowerMapDoc {
  const team = doc.teams.find((t) => t.id === teamId);
  if (!team) return doc;
  const parent = team.parent;
  let next: PowerMapDoc = {
    ...doc,
    teams: doc.teams
      .filter((t) => t.id !== teamId)
      .map((t) => (t.parent === teamId ? { ...t, parent } : t)),
  };
  if (mode === "people") {
    const members = doc.people.filter((p) => p.team === teamId).map((p) => p.id);
    next = removePeople(next, members);
  } else {
    const members = doc.people.filter((p) => p.team === teamId).map((p) => p.id);
    next = assignTeam(next, members, undefined);
  }
  return next;
}

// ─── Родственники на карте: начальник, коллега, подчинённый (BL-166) ────────

export type RelativeKind = "boss" | "colleague" | "subordinate";

export interface CardBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const RELATIVE_GAP = 48;

function boxesOverlap(a: CardBox, b: CardBox, pad: number): boolean {
  return a.x < b.x + b.width + pad
    && a.x + a.width + pad > b.x
    && a.y < b.y + b.height + pad
    && a.y + a.height + pad > b.y;
}

/**
 * Сдвигает прямоугольник вдоль шага, пока он не перестанет пересекать занятые карточки.
 * Пустой шаг или свободное место — исходная точка.
 */
export function placeClear(
  preferred: Point,
  size: { width: number; height: number },
  obstacles: readonly CardBox[],
  step: Point,
  pad = 16,
): Point {
  const limit = 40;
  let at = { ...preferred };
  for (let i = 0; i < limit; i += 1) {
    const box = { x: at.x, y: at.y, width: size.width, height: size.height };
    const hit = obstacles.some((other) => boxesOverlap(box, other, pad));
    if (!hit) return at;
    if (step.x === 0 && step.y === 0) return at;
    at = { x: at.x + step.x, y: at.y + step.y };
  }
  return at;
}

/**
 * Новая карточка рядом с текущей и связь `reports` по смыслу:
 * начальник — над (и встаёт между прежним руководителем и карточкой),
 * коллега — справа, одна связь reports от того же начальника к новой карточке,
 * подчинённый — ровно на уровень ниже, связь от текущей карточки вниз.
 * Если клетка занята, новая карточка сдвигается вправо, уровень не меняется.
 */
export function addRelative(
  doc: PowerMapDoc,
  id: string,
  kind: RelativeKind,
  box: CardBox,
  name = "Новая карточка",
  obstacles: readonly CardBox[] = [],
): { doc: PowerMapDoc; id: string } | null {
  const source = doc.people.find((p) => p.id === id);
  if (!source) return null;

  const preferred: Point =
    kind === "boss"
      ? { x: box.x, y: box.y - box.height - RELATIVE_GAP }
      : kind === "colleague"
        ? { x: box.x + box.width + RELATIVE_GAP, y: box.y }
        : { x: box.x, y: box.y + box.height + RELATIVE_GAP };
  // Занятый уровень не уезжает дальше вверх или вниз: карточка сдвигается вправо.
  const step: Point = { x: box.width + RELATIVE_GAP, y: 0 };
  const at = placeClear(preferred, { width: box.width, height: box.height }, obstacles, step);

  const added = addPerson(doc, { name, at, team: source.team });
  let next = added.doc;
  const managers = doc.relations.filter((r) => r.kind === "reports" && r.to === id);

  if (kind === "boss" && managers.length === 1) {
    // Начальник встаёт на место руководителя: прежняя связь переезжает на новую карточку.
    next = updateRelation(next, managers[0].id, { to: added.id });
  }
  if (kind === "boss") {
    next = addRelation(next, { from: added.id, to: id, kind: "reports" })?.doc ?? next;
  }
  if (kind === "colleague" && managers.length >= 1) {
    next = addRelation(next, { from: managers[0].from, to: added.id, kind: "reports" })?.doc ?? next;
  }
  if (kind === "subordinate") {
    next = addRelation(next, { from: id, to: added.id, kind: "reports" })?.doc ?? next;
  }
  return { doc: next, id: added.id };
}

// ─── Буфер обмена: копировать / вставить (BL-166 / BL-204) ───────────────────

export interface ClipboardPayload {
  people: Person[];
  relations: Relation[];
  positions: Record<string, Point>;
  /** Поддерево групп при копировании команды; без него карточки сохраняют team как есть. */
  teams?: PowerMapDoc["teams"];
}

function cloneRelation(relation: Relation): Relation {
  const copy: Relation = { ...relation };
  if (relation.via) copy.via = relation.via.map((p) => ({ x: p.x, y: p.y }));
  if (relation.labelAt) copy.labelAt = { x: relation.labelAt.x, y: relation.labelAt.y };
  return copy;
}

/**
 * Снимок выделенного: карточки и только связи, у которых оба конца внутри
 * выделения. Внешние рёбра не копируются. `layoutPositions` — экранные
 * координаты из раскладки (у незакреплённых нет записи в doc.positions).
 */
export function copySelection(
  doc: PowerMapDoc,
  ids: string[],
  layoutPositions?: Record<string, Point>,
): ClipboardPayload {
  const inside = new Set(ids);
  const people = doc.people.filter((p) => inside.has(p.id)).map((p) => ({ ...p }));
  const relations = doc.relations
    .filter((r) => inside.has(r.from) && inside.has(r.to))
    .map(cloneRelation);
  const positions: Record<string, Point> = {};
  for (const id of ids) {
    const p = layoutPositions?.[id] ?? doc.positions[id];
    if (p) positions[id] = { x: p.x, y: p.y };
  }
  return { people, relations, positions };
}

/**
 * Снимок группы: поддерево команд, участники и только связи внутри.
 * Внешние рёбра и родитель корня не копируются.
 */
export function copyTeam(
  doc: PowerMapDoc,
  teamId: string,
  layoutPositions?: Record<string, Point>,
): ClipboardPayload {
  if (!doc.teams.some((t) => t.id === teamId)) {
    return { people: [], relations: [], positions: {} };
  }
  const subtree = teamSubtree(doc, teamId);
  const teamSet = new Set(subtree);
  // Порядок как в поддереве: корень первым — удобно выделять после вставки.
  const teams = subtree
    .map((id) => doc.teams.find((t) => t.id === id))
    .filter((t): t is PowerMapDoc["teams"][number] => Boolean(t))
    .map((t) => {
      const copy = { ...t };
      // Корень вставки без внешнего родителя.
      if (t.id === teamId) delete copy.parent;
      else if (t.parent && !teamSet.has(t.parent)) delete copy.parent;
      return copy;
    });
  const peopleIds = doc.people.filter((p) => p.team && teamSet.has(p.team)).map((p) => p.id);
  const payload = copySelection(doc, peopleIds, layoutPositions);
  return { ...payload, teams };
}

/** Вставка: новые id, взаимная геометрия и via/labelAt со сдвигом к точке. */
export function pasteClipboard(
  doc: PowerMapDoc,
  payload: ClipboardPayload,
  at: Point,
): { doc: PowerMapDoc; ids: string[]; teamIds: string[] } {
  if (!payload.people.length && !payload.teams?.length) return { doc, ids: [], teamIds: [] };
  const known = Object.values(payload.positions);
  const minX = known.length ? Math.min(...known.map((p) => p.x)) : at.x;
  const minY = known.length ? Math.min(...known.map((p) => p.y)) : at.y;
  const dx = at.x - minX;
  const dy = at.y - minY;

  const teamMap = new Map<string, string>();
  const teams = doc.teams.slice();
  const createdTeams: string[] = [];
  if (payload.teams?.length) {
    const used = new Set(doc.teams.map((t) => t.id));
    for (const team of payload.teams) {
      const label = team.label || team.id;
      const id = freeTeamId(used, idFromName(label));
      used.add(id);
      teamMap.set(team.id, id);
      createdTeams.push(id);
    }
    for (const team of payload.teams) {
      const id = teamMap.get(team.id);
      if (!id) continue;
      const copy: PowerMapDoc["teams"][number] = { ...team, id, label: team.label || team.id };
      if (team.parent && teamMap.has(team.parent)) copy.parent = teamMap.get(team.parent);
      else delete copy.parent;
      teams.push(copy);
    }
  }

  const people = doc.people.slice();
  const positions = { ...doc.positions };
  const idMap = new Map<string, string>();
  const created: string[] = [];

  for (const person of payload.people) {
    const id = uniqueId({ ...doc, people }, idFromName(person.name));
    idMap.set(person.id, id);
    const next: Person = { ...person, id, name: person.name };
    if (person.team && teamMap.has(person.team)) next.team = teamMap.get(person.team);
    people.push(next);
    const base = payload.positions[person.id];
    positions[id] = {
      x: Math.round(at.x + (base ? base.x - minX : 0)),
      y: Math.round(at.y + (base ? base.y - minY : 0)),
      pinned: true,
    };
    created.push(id);
  }

  const relations = doc.relations.slice();
  for (const relation of payload.relations) {
    const from = idMap.get(relation.from);
    const to = idMap.get(relation.to);
    // Только рёбра между вставляемыми карточками — внешних id в idMap нет.
    if (!from || !to) continue;
    const next = cloneRelation(relation);
    next.id = relationId({ ...doc, relations }, from, to, relation.kind);
    next.from = from;
    next.to = to;
    if (next.via?.length) {
      next.via = next.via.map((p) => ({ x: Math.round(p.x + dx), y: Math.round(p.y + dy) }));
    }
    if (next.labelAt) {
      next.labelAt = {
        x: Math.round(next.labelAt.x + dx),
        y: Math.round(next.labelAt.y + dy),
      };
    }
    relations.push(next);
  }
  return {
    doc: { ...doc, teams, people, positions, relations },
    ids: created,
    teamIds: createdTeams,
  };
}

// ─── Импорт групп из .mmd (BL-166) ──────────────────────────────────────────

/**
 * Вставка выбранных команд из разобранной схемы: команды с людьми и связями,
 * у которых оба конца внутри выбранного. id при конфликте получают суффикс.
 */
export function importGroups(
  doc: PowerMapDoc,
  parsed: PowerMapDoc,
  teamIds: string[],
  at: Point,
): { doc: PowerMapDoc; teamId: string; ids: string[]; teams: number } {
  const picked = new Set(teamIds);
  if (!picked.size) return { doc, teamId: "", ids: [], teams: 0 };
  // Дочерние команды выбранной родительской берём вместе с ней.
  for (const t of parsed.teams) {
    if (t.parent && picked.has(t.parent)) picked.add(t.id);
  }

  const usedTeams = new Set(doc.teams.map((t) => t.id));
  const teamMap = new Map<string, string>();
  const teams = doc.teams.slice();
  for (const team of parsed.teams) {
    if (!picked.has(team.id)) continue;
    const label = team.label || team.id;
    const id = freeTeamId(usedTeams, idFromName(label));
    usedTeams.add(id);
    teamMap.set(team.id, id);
    const copy: PowerMapDoc["teams"][number] = { ...team, id, label };
    delete copy.parent;
    if (team.parent && picked.has(team.parent)) copy.parent = teamMap.get(team.parent) ?? team.parent;
    teams.push(copy);
  }

  const people = doc.people.slice();
  const positions = { ...doc.positions };
  const idMap = new Map<string, string>();
  const created: string[] = [];
  for (const person of parsed.people) {
    if (!person.team || !teamMap.has(person.team)) continue;
    const id = uniqueId({ ...doc, people }, idFromName(person.name));
    idMap.set(person.id, id);
    people.push({ ...person, id, team: teamMap.get(person.team) });
    created.push(id);
  }

  // Раскладка вставки: сохраняем взаимное расположение, если оно было; иначе сеткой.
  const src = Object.entries(parsed.positions).filter(([id]) => idMap.has(id));
  if (src.length) {
    const minX = Math.min(...src.map(([, p]) => p.x));
    const minY = Math.min(...src.map(([, p]) => p.y));
    for (const [oldId, p] of src) {
      const id = idMap.get(oldId);
      if (!id) continue;
      positions[id] = { x: Math.round(at.x + p.x - minX), y: Math.round(at.y + p.y - minY), pinned: true };
    }
  } else {
    created.forEach((id, i) => {
      positions[id] = { x: Math.round(at.x + (i % 4) * 180), y: Math.round(at.y + Math.floor(i / 4) * 120), pinned: true };
    });
  }

  const relations = doc.relations.slice();
  for (const relation of parsed.relations) {
    const from = idMap.get(relation.from);
    const to = idMap.get(relation.to);
    if (!from || !to) continue;
    relations.push({ ...relation, id: relationId({ ...doc, relations }, from, to, relation.kind), from, to });
  }

  const root = teamMap.get(teamIds[0]) ?? "";
  return {
    doc: { ...doc, teams, people, positions, relations },
    teamId: root,
    ids: created,
    teams: teamMap.size,
  };
}
