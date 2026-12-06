/**
 * Маппинг строк таблицы → люди / связи / команды + отчёт об ошибках (BL-103).
 */
import { idFromName, ID_RE } from "@/core/edit/ops";
import { newDoc, type Person, type PowerMapDoc, type Relation, type Team } from "@/core/model/doc";
import {
  parseAction,
  parseAttitude,
  parseGender,
  parseInfluence,
  parseRole,
  suggestMapping,
  type MappingTarget,
  type TemplateField,
} from "./fields";
import { sanitizeId, sanitizeName, sanitizePlainText } from "./sanitize";
import type { SheetGrid } from "./types";

export interface ImportIssue {
  /** Номер строки листа (1 = заголовок). */
  row: number;
  /** Индекс колонки 0-based, если известен. */
  col?: number;
  field?: string;
  message: string;
  level: "error" | "warning";
}

export interface MappedPersonRow {
  person: Person;
  reportsTo?: string;
  linkTo?: string;
  linkType?: string;
  linkLabel?: string;
  /** Имя файла фото — для BL-106. */
  photoFile?: string;
  /** Исходный номер строки листа. */
  row: number;
}

export interface MappingResult {
  people: MappedPersonRow[];
  issues: ImportIssue[];
  mapping: MappingTarget[];
  headers: string[];
}

export interface ApplyImportOptions {
  title?: string;
  /** Первая строка — заголовок (по умолчанию true). */
  headerRow?: boolean;
}

function cell(row: string[], index: number | undefined): string {
  if (index == null || index < 0) return "";
  return sanitizePlainText(String(row[index] ?? ""), 2000).trim();
}

function slugId(raw: string, name: string): string {
  const t = sanitizeId(raw);
  if (t && ID_RE.test(t)) return t;
  if (t) {
    const cleaned = t
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (cleaned && ID_RE.test(cleaned)) return cleaned;
  }
  return idFromName(name || "person");
}

/** Индексы колонок по целевому полю (первая колонка выигрывает). */
export function indexByField(mapping: MappingTarget[]): Partial<Record<TemplateField, number>> {
  const out: Partial<Record<TemplateField, number>> = {};
  mapping.forEach((target, i) => {
    if (target === "ignore" || target.startsWith("extra:")) return;
    const field = target as TemplateField;
    if (out[field] == null) out[field] = i;
  });
  return out;
}

/**
 * Разобрать таблицу по маппингу.
 * `rows[0]` — заголовки, если headerRow; иначе заголовки синтетические Col1…
 */
export function mapSheetRows(
  rows: SheetGrid,
  mapping?: MappingTarget[],
  opts: { headerRow?: boolean } = {},
): MappingResult {
  const headerRow = opts.headerRow !== false;
  if (!rows.length) {
    return { people: [], issues: [{ row: 0, message: "Таблица пуста", level: "error" }], mapping: [], headers: [] };
  }

  const headers = headerRow
    ? rows[0].map((h, i) => h.trim() || `Col${i + 1}`)
    : rows[0].map((_, i) => `Col${i + 1}`);
  const map = mapping ?? suggestMapping(headers);
  const by = indexByField(map);
  const dataRows = headerRow ? rows.slice(1) : rows;
  const issues: ImportIssue[] = [];
  const people: MappedPersonRow[] = [];
  const seenIds = new Set<string>();

  if (by.name == null && by.id == null) {
    issues.push({
      row: 1,
      message: "Нет колонок name или id — нечего импортировать",
      level: "error",
    });
  }

  dataRows.forEach((row, idx) => {
    const sheetRow = headerRow ? idx + 2 : idx + 1;
    const empty = row.every((c) => !String(c ?? "").trim());
    if (empty) return;

    const nameRaw = sanitizeName(cell(row, by.name));
    const idRaw = cell(row, by.id);
    if (!nameRaw && !idRaw) {
      issues.push({
        row: sheetRow,
        field: "name",
        message: "Пустые name и id — строка пропущена",
        level: "error",
      });
      return;
    }
    if (!nameRaw) {
      issues.push({
        row: sheetRow,
        field: "name",
        col: by.name,
        message: "Нет имени — строка пропущена",
        level: "error",
      });
      return;
    }

    const id = slugId(idRaw, nameRaw);
    if (seenIds.has(id)) {
      issues.push({
        row: sheetRow,
        field: "id",
        col: by.id,
        message: `Дубликат id «${id}» — строка пропущена`,
        level: "error",
      });
      return;
    }
    seenIds.add(id);

    const person: Person = { id, name: nameRaw };
    const extras: Record<string, string> = {};

    const title = cell(row, by.title);
    if (title) person.title = title;

    const roleRaw = cell(row, by.role);
    if (roleRaw) {
      const role = parseRole(roleRaw);
      if (role) person.role = role;
      else {
        issues.push({
          row: sheetRow,
          field: "role",
          col: by.role,
          message: `Неизвестная роль «${roleRaw}»`,
          level: "warning",
        });
      }
    }

    const influenceRaw = cell(row, by.influence);
    if (influenceRaw) {
      const influence = parseInfluence(influenceRaw);
      if (influence) person.influence = influence;
      else {
        issues.push({
          row: sheetRow,
          field: "influence",
          col: by.influence,
          message: `Неизвестное влияние «${influenceRaw}»`,
          level: "warning",
        });
      }
    }

    const actionRaw = cell(row, by.action);
    if (actionRaw) {
      const action = parseAction(actionRaw);
      if (action) person.action = action;
      else {
        issues.push({
          row: sheetRow,
          field: "action",
          col: by.action,
          message: `Неизвестное действие «${actionRaw}»`,
          level: "warning",
        });
      }
    }

    const attitudeRaw = cell(row, by.attitude);
    if (attitudeRaw) {
      const attitude = parseAttitude(attitudeRaw);
      if (attitude) person.attitude = attitude;
      else {
        issues.push({
          row: sheetRow,
          field: "attitude",
          col: by.attitude,
          message: `Неизвестное отношение «${attitudeRaw}»`,
          level: "warning",
        });
      }
    }

    const counterpart = cell(row, by.counterpart);
    if (counterpart) person.counterpart = counterpart;

    const genderRaw = cell(row, by.gender);
    if (genderRaw) {
      const gender = parseGender(genderRaw);
      if (gender) person.gender = gender;
      else {
        issues.push({
          row: sheetRow,
          field: "gender",
          col: by.gender,
          message: `Неизвестный пол «${genderRaw}»`,
          level: "warning",
        });
      }
    }

    const team = cell(row, by.team);
    if (team) person.team = team;

    const notes = cell(row, by.notes);
    if (notes) person.notes = notes;

    const photoFile = cell(row, by.photo) || undefined;
    if (photoFile) extras.photo = photoFile;

    map.forEach((target, colIdx) => {
      if (!target.startsWith("extra:")) return;
      const key = target.slice("extra:".length) || headers[colIdx] || `col${colIdx + 1}`;
      const val = cell(row, colIdx);
      if (val) extras[key] = val;
    });

    if (Object.keys(extras).length) person.fields = extras;

    people.push({
      person,
      reportsTo: cell(row, by.reports_to) || undefined,
      linkTo: cell(row, by.link_to) || undefined,
      linkType: cell(row, by.link_type) || undefined,
      linkLabel: cell(row, by.link_label) || undefined,
      photoFile,
      row: sheetRow,
    });
  });

  return { people, issues, mapping: map, headers };
}

function relationId(from: string, to: string, kind: string): string {
  return `${kind}-${from}-${to}`;
}

/** Собрать документ из результата маппинга (стратегия «заменить» — основа для BL-104). */
export function buildDocFromMapping(
  mapped: MappingResult,
  opts: ApplyImportOptions = {},
): { doc: PowerMapDoc; issues: ImportIssue[] } {
  const issues = [...mapped.issues];
  const doc = newDoc(opts.title ?? "Импорт из Excel");
  const idSet = new Set(mapped.people.map((p) => p.person.id));

  const teamIds = new Set<string>();
  for (const row of mapped.people) {
    if (row.person.team) teamIds.add(row.person.team);
  }
  const teams: Team[] = [...teamIds].map((id) => ({ id, label: id }));

  const relations: Relation[] = [];
  const relKeys = new Set<string>();

  for (const row of mapped.people) {
    if (row.reportsTo) {
      if (!idSet.has(row.reportsTo)) {
        issues.push({
          row: row.row,
          field: "reports_to",
          message: `Руководитель «${row.reportsTo}» не найден среди id`,
          level: "warning",
        });
      } else {
        const id = relationId(row.reportsTo, row.person.id, "reports");
        if (!relKeys.has(id)) {
          relKeys.add(id);
          relations.push({
            id,
            from: row.reportsTo,
            to: row.person.id,
            kind: "reports",
          });
        }
      }
    }

    if (row.linkTo) {
      if (!idSet.has(row.linkTo)) {
        issues.push({
          row: row.row,
          field: "link_to",
          message: `Цель связи «${row.linkTo}» не найдена среди id`,
          level: "warning",
        });
      } else {
        const type = row.linkType?.trim() || "influence";
        const id = relationId(row.person.id, row.linkTo, `inf-${type}`);
        if (!relKeys.has(id)) {
          relKeys.add(id);
          const rel: Relation = {
            id,
            from: row.person.id,
            to: row.linkTo,
            kind: "influence",
          };
          if (row.linkType) rel.linkType = row.linkType.trim();
          if (row.linkLabel) rel.label = row.linkLabel.trim();
          relations.push(rel);
        }
      }
    }
  }

  doc.people = mapped.people.map((p) => p.person);
  doc.teams = teams;
  doc.relations = relations;
  return { doc, issues };
}

/** Удобный вход: строки + опциональный маппинг → документ. */
export function importSheetToDoc(
  rows: SheetGrid,
  mapping?: MappingTarget[],
  opts: ApplyImportOptions = {},
): { doc: PowerMapDoc; result: MappingResult; issues: ImportIssue[] } {
  const result = mapSheetRows(rows, mapping, { headerRow: opts.headerRow !== false });
  const { doc, issues } = buildDocFromMapping(result, opts);
  return { doc, result, issues };
}
