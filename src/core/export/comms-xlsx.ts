/**
 * Лист Excel таблицы коммуникаций: свойства слева кодами и их цветом,
 * комментарии справа, легенда полосы снизу.
 * Язык — выбранный язык приложения, не locale документа.
 */
import type { AppLocale } from "@/constants/i18n";
import { contrastInk } from "@/core/layout/card";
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
import { COUNTERPART_COLOR } from "@/core/render/legend";
import { buildXlsx, xlsxCol, type XlsxCell, type XlsxSheet, type XlsxValue } from "@/core/export/xlsx";

const HEADER_FILL = "#1f2328";
const HEADER_INK = "#ffffff";
const TEAM_FILL = "#e7eef8";
const SECTION_FILL = "#f3f6f8";
const INK = "#1f2328";
const TITLE_SIZE = 16;
const BANNER_HEIGHT = 22;
const HEADER_HEIGHT = 20;
/** Комментарии шире остальных колонок: текст переносится, а не сжимается в 48 символов. */
const COMMENTS_COL_MIN = 64;
const DATA_LINE = 15;

const FIELD_TITLE: Record<string, string> = {
  role: "roleColumn",
  influence: "influence",
  action: "action",
  attitude: "attitude",
};

const AXIS_CODES: Record<string, StripCode[]> = {
  role: ROLE_CODES,
  influence: INFLUENCE_CODES,
  action: ACTION_CODES,
  attitude: ATTITUDE_CODES,
};

function joinLines(lines: string[]): string {
  return lines.join("\n");
}

/** Сколько строк займёт текст при переносе по ширине колонки. */
function wrappedLines(text: string, width: number): number {
  return text.split("\n").reduce((sum, part) => sum + Math.max(1, Math.ceil(Math.max(part.length, 1) / width)), 0);
}

function defaultLabel(field: string): string | undefined {
  return defaultStripSections().find((section) => section.field === field)?.label;
}

function propertyHeader(section: StripSection, locale: AppLocale): string {
  const key = FIELD_TITLE[section.field];
  const stock = defaultLabel(section.field);
  if (key && stock && section.label === stock) return legendPhrase(locale, key, section.label || section.field);
  return section.label?.trim() || section.field;
}

function codeCaption(section: StripSection, item: StripCode, locale: AppLocale): string {
  const builtin = AXIS_CODES[section.field]?.find((code) => code.code === item.code);
  const fallback = item.label?.trim() || item.code;
  if (builtin && item.label === builtin.label) return legendCodePhrase(locale, section.field, item.code, fallback);
  return fallback;
}

function paint(text: string, fill: string, extra: Partial<XlsxCell> = {}): XlsxCell {
  return {
    text,
    fill,
    color: contrastInk(fill),
    bold: true,
    align: "center",
    valign: "center",
    border: true,
    ...extra,
  };
}

function banner(text: string, width: number, fill: string, color: string, size = 11): XlsxValue[] {
  return Array.from({ length: width }, (_, index) => ({
    text: index === 0 ? text : "",
    fill,
    color,
    bold: true,
    size,
    border: false,
    valign: "center" as const,
  }));
}

function propertyCell(person: Person, section: StripSection): XlsxValue {
  const chip = stripChip(person, section);
  if (!chip) return "";
  return paint(chip.code, chip.color);
}

function legendRows(doc: PowerMapDoc, locale: AppLocale, width: number): XlsxValue[][] {
  const rows: XlsxValue[][] = [];
  const sections = doc.strip?.sections ?? defaultStripSections();
  for (const section of sections) {
    rows.push(banner(propertyHeader(section, locale), width, SECTION_FILL, INK));
    if (section.kind === "number") {
      const stops = [...section.stops].sort((a, b) => a.at - b.at);
      const range = `${formatNumber(section.min, section.digits)}–${formatNumber(section.max, section.digits)}`;
      rows.push([range]);
      for (const stop of stops) {
        rows.push([paint(formatNumber(stop.at, section.digits), stop.color)]);
      }
      continue;
    }
    for (const item of section.codes) {
      rows.push([paint(item.code, item.color), codeCaption(section, item, locale)]);
    }
  }
  if (doc.strip?.counterpart !== false) {
    rows.push(banner(legendPhrase(locale, "counterpart", "Визави"), width, SECTION_FILL, INK));
    rows.push([
      paint(" ", COUNTERPART_COLOR),
      legendPhrase(locale, "otherCompany", "Другая компания"),
    ]);
  }
  if (doc.linkStyles.length) {
    rows.push(banner(legendPhrase(locale, "links", "Связи"), width, SECTION_FILL, INK));
    for (const link of doc.linkStyles) {
      const label = link.label?.trim() || link.name;
      rows.push([paint(link.name, link.color), label]);
    }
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
    legendPhrase(locale, "whoContacts", "Кто контактирует"),
    legendPhrase(locale, "whenContacts", "Когда контактирует"),
    legendPhrase(locale, "comments", "Комментарии"),
  ];
  const nameColumn = sections.length;
  const width = headers.length;
  const commentsColumn = width - 1;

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
  const grid: XlsxValue[][] = [];
  const merges: string[] = [];
  const rowHeights: Record<number, number> = {};
  const spanRows: number[] = [];

  const pushSpan = (line: XlsxValue[], height: number): void => {
    grid.push(line);
    const at = grid.length;
    merges.push(`A${at}:${xlsxCol(width - 1)}${at}`);
    rowHeights[at] = height;
    spanRows.push(at);
  };

  pushSpan(banner(title, width, HEADER_FILL, HEADER_INK, TITLE_SIZE), 26);

  const headerLine: XlsxValue[] = headers.map((header) =>
    paint(header, HEADER_FILL, { color: HEADER_INK, align: "center", size: 11 }),
  );

  for (const group of groups) {
    pushSpan(banner(group.caption, width, TEAM_FILL, INK), BANNER_HEIGHT);
    grid.push(headerLine);
    rowHeights[grid.length] = HEADER_HEIGHT;
    for (const row of group.rows) {
      const person = people.get(row.id);
      const props = person ? sections.map((section) => propertyCell(person, section)) : sections.map(() => "");
      const notes = person ? personField(person, "notes") ?? "" : "";
      const name: XlsxCell = { text: row.name, bold: true, border: true, valign: "center" };
      const contacts = row.contacts.length ? row.contacts : ["—"];
      for (const contact of contacts) {
        const line = [
          ...props,
          name,
          joinLines(row.manager),
          contact,
          joinLines(row.links),
          "",
          "",
          notes,
        ];
        grid.push(line);
        const lines = line.reduce((max, cell, index) => {
          const text = typeof cell === "string" ? cell : cell.text;
          const col = index === commentsColumn ? COMMENTS_COL_MIN : 32;
          return Math.max(max, wrappedLines(text, col));
        }, 1);
        rowHeights[grid.length] = Math.max(DATA_LINE, lines * DATA_LINE);
      }
    }
  }

  grid.push([]);
  pushSpan(banner(legendPhrase(locale, "legend", "Легенда"), width, HEADER_FILL, HEADER_INK, 13), BANNER_HEIGHT);
  for (const line of legendRows(doc, locale, width)) {
    grid.push(line);
    const at = grid.length;
    const first = line[0];
    const spanned = typeof first !== "string" && first.fill === SECTION_FILL && line.length === width;
    if (spanned) {
      merges.push(`A${at}:${xlsxCol(width - 1)}${at}`);
      spanRows.push(at);
      rowHeights[at] = HEADER_HEIGHT;
    }
  }

  return {
    nameColumn,
    sheet: {
      name: legendPhrase(locale, "sheetComms", "Коммуникации"),
      rows: grid,
      merges,
      rowHeights,
      spanRows,
      colMin: { [commentsColumn]: COMMENTS_COL_MIN },
    },
  };
}

export function commsWorkbook(doc: PowerMapDoc, layout: LayoutResult, locale: AppLocale): Uint8Array | null {
  const model = buildCommsSheet(doc, layout, locale);
  if (!model) return null;
  return buildXlsx(model.sheet);
}
