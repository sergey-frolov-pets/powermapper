/**
 * Лист Excel таблицы коммуникаций: свойства слева, комментарии справа, легенда снизу.
 * Язык — выбранный язык приложения, не locale документа.
 */
import type { AppLocale } from "@/constants/i18n";
import type { LayoutResult } from "@/core/layout/layout";
import type { Person, PowerMapDoc } from "@/core/model/doc";
import {
  ACTION_CODES,
  ATTITUDE_CODES,
  INFLUENCE_CODES,
  ROLE_CODES,
  defaultStripSections,
  formatNumber,
  personField,
  stripChip,
  type StripCode,
  type StripSection,
} from "@/core/model/strip";
import { commsRows, type CommsRow } from "@/core/render/comms";
import {
  commsHeadersFor,
  legendCodePhrase,
  legendPhrase,
} from "@/core/render/legend-locale";
import { buildXlsx, type XlsxSheet } from "@/core/export/xlsx";

const FIELD_TITLE: Record<string, string> = {
  role: "roleColumn",
  influence: "influence",
  action: "action",
  attitude: "attitude",
};

const AXIS_CODES: Record<string, { axis: string; codes: StripCode[] }> = {
  role: { axis: "role", codes: ROLE_CODES },
  influence: { axis: "influence", codes: INFLUENCE_CODES },
  action: { axis: "action", codes: ACTION_CODES },
  attitude: { axis: "attitude", codes: ATTITUDE_CODES },
};

function joinLines(lines: string[]): string {
  return lines.join("\n");
}

function propertyHeader(section: StripSection, locale: AppLocale): string {
  const key = FIELD_TITLE[section.field];
  if (key) return legendPhrase(locale, key, section.label || section.field);
  return section.label?.trim() || section.field;
}

function propertyValue(person: Person, section: StripSection, locale: AppLocale): string {
  const chip = stripChip(person, section);
  if (!chip) return "";
  const known = AXIS_CODES[section.field];
  if (known && section.kind === "codes") {
    return legendCodePhrase(locale, known.axis, chip.code, chip.label || chip.code);
  }
  if (section.kind === "number") return chip.code;
  return chip.label || chip.code;
}

function codeLine(locale: AppLocale, axis: string, item: StripCode): string {
  const name = legendCodePhrase(locale, axis, item.code, item.label || item.code);
  return `${item.code} — ${name}`;
}

function legendRows(doc: PowerMapDoc, locale: AppLocale): string[][] {
  const rows: string[][] = [
    [legendPhrase(locale, "roles", "Роли"), ...ROLE_CODES.map((item) => codeLine(locale, "role", item))],
    [legendPhrase(locale, "influence", "Влияние"), ...INFLUENCE_CODES.map((item) => codeLine(locale, "influence", item))],
    [legendPhrase(locale, "action", "Действие"), ...ACTION_CODES.map((item) => codeLine(locale, "action", item))],
    [legendPhrase(locale, "attitude", "Отношение"), ...ATTITUDE_CODES.map((item) => codeLine(locale, "attitude", item))],
  ];
  if (doc.strip?.counterpart !== false) {
    rows.push([
      legendPhrase(locale, "counterpart", "Визави"),
      legendPhrase(locale, "otherCompany", "Другая компания"),
    ]);
  }
  const links = doc.linkStyles.map((link) => link.label?.trim() || link.name).filter(Boolean);
  if (links.length) rows.push([legendPhrase(locale, "links", "Связи"), ...links]);
  const extra = (doc.strip?.sections ?? []).filter((section) => !AXIS_CODES[section.field]);
  for (const section of extra) {
    if (section.kind === "number") {
      const stops = [...section.stops]
        .sort((a, b) => a.at - b.at)
        .map((stop) => `${formatNumber(stop.at, section.digits)} ${stop.color}`);
      rows.push([propertyHeader(section, locale), `${section.min}–${section.max}`, ...stops]);
      continue;
    }
    rows.push([
      propertyHeader(section, locale),
      ...section.codes.map((item) => `${item.code} — ${item.label?.trim() || item.code}`),
    ]);
  }
  return rows;
}

export interface CommsSheetModel {
  sheet: XlsxSheet;
  /** Индекс колонки «Сотрудник» — свойства стоят левее. */
  nameColumn: number;
}

/** Сетка листа: группы команд, заголовки и легенда. Пусто, если на карте нет людей. */
export function buildCommsSheet(doc: PowerMapDoc, layout: LayoutResult, locale: AppLocale): CommsSheetModel | null {
  const rows = commsRows(doc, layout);
  if (!rows.length) return null;

  const people = new Map(doc.people.map((person) => [person.id, person]));
  const sections = (doc.strip?.sections ?? defaultStripSections()).filter((section) => section.field !== "notes");
  const core = commsHeadersFor(locale);
  const headers = [
    ...sections.map((section) => propertyHeader(section, locale)),
    ...core,
    legendPhrase(locale, "comments", "Комментарии"),
  ];
  const nameColumn = sections.length;

  const byTeam = new Map<string, CommsRow[]>();
  const free: CommsRow[] = [];
  for (const row of rows) {
    if (!row.team || !doc.teams.some((team) => team.id === row.team)) {
      free.push(row);
      continue;
    }
    const bucket = byTeam.get(row.team) ?? [];
    bucket.push(row);
    byTeam.set(row.team, bucket);
  }

  const groups: { caption: string; rows: CommsRow[] }[] = [];
  for (const team of doc.teams) {
    const bucket = byTeam.get(team.id);
    if (bucket?.length) groups.push({ caption: team.label?.trim() || team.id, rows: bucket });
  }
  if (free.length) {
    groups.push({ caption: legendPhrase(locale, "teamless", "Без команды"), rows: free });
  }

  const companyWord = legendPhrase(locale, "company", "Компания");
  const company = doc.meta.company?.trim();
  const title = company ? `${companyWord} ${company}` : companyWord;
  const grid: string[][] = [[title]];
  const bold = new Set<number>([1]);

  for (const group of groups) {
    grid.push([group.caption]);
    bold.add(grid.length);
    grid.push(headers);
    bold.add(grid.length);
    for (const row of group.rows) {
      const person = people.get(row.id);
      const props = person ? sections.map((section) => propertyValue(person, section, locale)) : sections.map(() => "");
      const notes = person ? personField(person, "notes") ?? "" : "";
      grid.push([...props, row.name, joinLines(row.manager), joinLines(row.contacts), joinLines(row.links), notes]);
    }
  }

  grid.push([]);
  grid.push([legendPhrase(locale, "legend", "Легенда")]);
  bold.add(grid.length);
  for (const line of legendRows(doc, locale)) grid.push(line);

  return {
    nameColumn,
    sheet: {
      name: legendPhrase(locale, "sheetComms", "Коммуникации"),
      rows: grid,
      boldRows: [...bold],
    },
  };
}

export function commsWorkbook(doc: PowerMapDoc, layout: LayoutResult, locale: AppLocale): Uint8Array | null {
  const model = buildCommsSheet(doc, layout, locale);
  if (!model) return null;
  return buildXlsx(model.sheet);
}
