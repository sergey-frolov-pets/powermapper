/**
 * Целевые поля шаблона Excel и алиасы заголовков/значений (BL-103).
 * Коды ролей/влияния — как в модели документа и code2graph.
 */
import type { Person } from "@/core/model/doc";
import type { StripSection } from "@/core/model/strip";

/** Колонки шаблона (plan.md M3). */
export const TEMPLATE_FIELDS = [
  "id",
  "name",
  "title",
  "role",
  "influence",
  "action",
  "attitude",
  "counterpart",
  "gender",
  "team",
  "reports_to",
  "link_to",
  "link_type",
  "link_label",
  "photo",
  "notes",
] as const;

export type TemplateField = (typeof TEMPLATE_FIELDS)[number];

export type MappingTarget =
  | TemplateField
  | "ignore"
  /** Произвольное поле → person.fields[key]. */
  | `extra:${string}`;

export interface FieldOption {
  id: MappingTarget;
  label: string;
}

export const FIELD_OPTIONS: FieldOption[] = [
  { id: "ignore", label: "— пропустить —" },
  { id: "id", label: "id" },
  { id: "name", label: "name (ФИО)" },
  { id: "title", label: "title (должность)" },
  { id: "role", label: "role" },
  { id: "influence", label: "influence" },
  { id: "action", label: "action" },
  { id: "attitude", label: "attitude" },
  { id: "counterpart", label: "counterpart" },
  { id: "gender", label: "gender" },
  { id: "team", label: "team" },
  { id: "reports_to", label: "reports_to" },
  { id: "link_to", label: "link_to" },
  { id: "link_type", label: "link_type" },
  { id: "link_label", label: "link_label" },
  { id: "photo", label: "photo" },
  { id: "notes", label: "notes" },
];

/** Нормализация заголовка для сопоставления. */
export function normalizeHeader(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^\uFEFF/, "")
    .replace(/[\s-]+/g, "_")
    .replace(/[^\p{L}\p{N}_]/gu, "");
}

/** Алиасы заголовков → поле шаблона. */
const HEADER_ALIASES: Record<string, TemplateField> = {
  id: "id",
  идентификатор: "id",
  ключ: "id",
  key: "id",
  name: "name",
  фио: "name",
  имя: "name",
  full_name: "name",
  fullname: "name",
  title: "title",
  должность: "title",
  должность_титул: "title",
  job_title: "title",
  role: "role",
  роль: "role",
  influence: "influence",
  влияние: "influence",
  action: "action",
  действие: "action",
  срочность: "action",
  attitude: "attitude",
  отношение: "attitude",
  counterpart: "counterpart",
  визави: "counterpart",
  gender: "gender",
  пол: "gender",
  team: "team",
  команда: "team",
  группа: "team",
  group: "team",
  reports_to: "reports_to",
  reportsto: "reports_to",
  руководитель: "reports_to",
  подчиняется: "reports_to",
  manager: "reports_to",
  link_to: "link_to",
  linkto: "link_to",
  связь_к: "link_to",
  to: "link_to",
  link_type: "link_type",
  linktype: "link_type",
  тип_связи: "link_type",
  link_label: "link_label",
  linklabel: "link_label",
  подпись_связи: "link_label",
  label: "link_label",
  photo: "photo",
  фото: "photo",
  файл_фото: "photo",
  photo_file: "photo",
  notes: "notes",
  заметки: "notes",
  комментарий: "notes",
  comment: "notes",
};

function isTemplateField(value: string): value is TemplateField {
  return (TEMPLATE_FIELDS as readonly string[]).includes(value);
}

/**
 * Колонка свойства: заголовок совпадает с id секции или с её подписью
 * (а также с полем карточки). Значение пишется в поле секции.
 */
export function matchPropertyColumn(header: string, sections: readonly StripSection[]): MappingTarget | null {
  const key = normalizeHeader(header);
  if (!key) return null;
  for (const section of sections) {
    const names = [section.id, section.label, section.field].map((name) => normalizeHeader(name));
    if (!names.includes(key)) continue;
    if (isTemplateField(section.field)) return section.field;
    return `extra:${section.field}`;
  }
  return null;
}

export function suggestField(header: string, sections: readonly StripSection[] = []): MappingTarget {
  const key = normalizeHeader(header);
  if (!key) return "ignore";
  const hit = HEADER_ALIASES[key];
  if (hit) return hit;
  const property = matchPropertyColumn(header, sections);
  if (property) return property;
  return `extra:${key}`;
}

/** Пункты маппинга для свойств текущей карты: «id / подпись». */
export function propertyFieldOptions(sections: readonly StripSection[]): FieldOption[] {
  const seen = new Set<string>();
  const options: FieldOption[] = [];
  for (const section of sections) {
    const id: MappingTarget = isTemplateField(section.field) ? section.field : `extra:${section.field}`;
    if (seen.has(id) || isTemplateField(section.field)) continue;
    seen.add(id);
    const caption = section.label.trim();
    options.push({
      id,
      label: caption && normalizeHeader(caption) !== normalizeHeader(section.id)
        ? `${section.id} / ${caption}`
        : section.id,
    });
  }
  return options;
}

export function suggestMapping(headers: string[], sections: readonly StripSection[] = []): MappingTarget[] {
  const used = new Set<TemplateField>();
  return headers.map((h): MappingTarget => {
    const suggested = suggestField(h, sections);
    if (suggested === "ignore" || suggested.startsWith("extra:")) return suggested;
    const field = suggested as TemplateField;
    if (used.has(field)) return `extra:${normalizeHeader(h) || field}`;
    used.add(field);
    return field;
  });
}

type Role = NonNullable<Person["role"]>;
type Influence = NonNullable<Person["influence"]>;
type Action = NonNullable<Person["action"]>;
type Attitude = NonNullable<Person["attitude"]>;
type Gender = NonNullable<Person["gender"]>;

function aliasMap(entries: [string, string][]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of entries) out[k.toLowerCase()] = v;
  return out;
}

const ROLE_ALIASES = aliasMap([
  ["e", "E"],
  ["d", "D"],
  ["a", "A"],
  ["u", "U"],
  ["c", "C"],
  ["endorser", "E"],
  ["decider", "D"],
  ["assessor", "A"],
  ["user", "U"],
  ["coach", "C"],
  ["спонсор", "E"],
  ["sponsor", "E"],
  ["решатель", "D"],
  ["оценщик", "A"],
  ["пользователь", "U"],
  ["коуч", "C"],
  ["наставник", "C"],
]);

const INFLUENCE_ALIASES = aliasMap([
  ["l", "L"],
  ["m", "M"],
  ["s", "S"],
  ["large", "L"],
  ["medium", "M"],
  ["small", "S"],
  ["high", "L"],
  ["low", "S"],
  ["высокий", "L"],
  ["средний", "M"],
  ["низкий", "S"],
  ["большой", "L"],
  ["малый", "S"],
]);

const ACTION_ALIASES = aliasMap([
  ["u", "U"],
  ["s", "S"],
  ["m", "M"],
  ["urgent", "U"],
  ["significant", "S"],
  ["modest", "M"],
  ["push", "U"],
  ["hold", "S"],
  ["срочно", "U"],
  ["значимо", "S"],
  ["скромно", "M"],
]);

const ATTITUDE_ALIASES = aliasMap([
  ["++", "++"],
  ["+", "+"],
  ["0", "0"],
  ["-", "-"],
  ["--", "--"],
  ["enthusiastic", "++"],
  ["positive", "+"],
  ["neutral", "0"],
  ["negative", "-"],
  ["hostile", "--"],
  ["support", "++"],
  ["ally", "+"],
  ["blocker", "--"],
  ["энтузиазм", "++"],
  ["позитив", "+"],
  ["нейтрально", "0"],
  ["негатив", "-"],
  ["враждебно", "--"],
]);

const GENDER_ALIASES = aliasMap([
  ["m", "m"],
  ["f", "f"],
  ["?", "?"],
  ["male", "m"],
  ["female", "f"],
  ["м", "m"],
  ["ж", "f"],
  ["муж", "m"],
  ["жен", "f"],
]);

export function parseRole(raw: string): Role | null {
  const v = ROLE_ALIASES[raw.trim().toLowerCase()];
  return (v as Role | undefined) ?? null;
}

export function parseInfluence(raw: string): Influence | null {
  const v = INFLUENCE_ALIASES[raw.trim().toLowerCase()];
  return (v as Influence | undefined) ?? null;
}

export function parseAction(raw: string): Action | null {
  const v = ACTION_ALIASES[raw.trim().toLowerCase()];
  return (v as Action | undefined) ?? null;
}

export function parseAttitude(raw: string): Attitude | null {
  const key = raw.trim().toLowerCase();
  const v = ATTITUDE_ALIASES[key] ?? ATTITUDE_ALIASES[raw.trim()];
  return (v as Attitude | undefined) ?? null;
}

export function parseGender(raw: string): Gender | null {
  const v = GENDER_ALIASES[raw.trim().toLowerCase()];
  return (v as Gender | undefined) ?? null;
}
