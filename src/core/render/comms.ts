/**
 * Таблица коммуникаций под картой: кто, кому подчиняется, с кем контакт и какие связи.
 * Геометрия считается здесь, чтобы холст и строковый SVG-экспорт рисовали одно и то же.
 */

import { textWidth, type LayoutResult } from "@/core/layout/layout";
import { commsHeaders, legendTitle, teamlessCaption } from "@/core/render/legend-locale";
import type { PowerMapDoc } from "@/core/model/doc";
import { relationBothWays } from "@/core/model/arrows";

export const COMMS_GAP = 28;
export const COMMS_FONT = 11;
export const COMMS_LINE = 15;
export const COMMS_PAD_Y = 6;
const COMMS_PADS = [12, 10, 8, 8] as const;
const HEADER_BOLD = 1.12;
const LINK_SLACK = 1.15;
const MIN_COLUMNS = [132, 124, 96, 180] as const;
export const COMMS_HEADERS = ["Сотрудник", "Руководитель", "Контакты", "Связи"] as const;

export interface CommsRow {
  /** id человека — для группировки по командам. */
  id: string;
  team?: string;
  name: string;
  manager: string[];
  contacts: string[];
  links: string[];
}

export interface CommsTable {
  rows: CommsRow[];
  headers: string[];
  columns: number[];
  pads: readonly [number, number, number, number];
  rowHeights: number[];
  headerHeight: number;
  width: number;
  height: number;
}

export interface CommsGroup {
  caption: string;
  table: CommsTable;
}

export interface CommsBlock {
  title: string;
  groups: CommsGroup[];
  width: number;
  height: number;
}

function byName(a: string, b: string): number {
  return a.localeCompare(b, "ru", { sensitivity: "base" });
}

function uniqueFold(values: string[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const value of values) {
    const key = value.trim().toLocaleLowerCase("ru");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    kept.push(value);
  }
  return kept;
}

function splitCounterpart(value: string | undefined): string[] {
  if (!value?.trim()) return ["—"];
  return uniqueFold(value.split(/[,;]/).map((s) => s.trim()));
}

/** Строки таблицы по документу и разложенной карте. */
export function commsRows(doc: PowerMapDoc, layout: LayoutResult): CommsRow[] {
  const card = new Map(layout.cards.map((c) => [c.id, c]));
  const nameOf = (id: string): string => card.get(id)?.person.name ?? id;
  const teamLabel = new Map(doc.teams.map((t) => [t.id, t.label?.trim() || t.id]));
  const teamOf = (id: string): string | undefined => card.get(id)?.person.team;
  const styleLabel = (name: string | undefined): string => {
    if (!name) return "связь";
    return doc.linkStyles.find((l) => l.name === name)?.label?.trim() || name;
  };

  return layout.cards
    .map(({ id, person }) => {
      const managers = doc.relations
        .filter((r) => r.kind === "reports" && r.to === id)
        .map((r) => nameOf(r.from))
        .sort(byName);
      const own = teamOf(id);
      const links = layout.influences
        .filter((p) => p.from && p.to && (p.relation.from === id || p.relation.to === id))
        .map((p) => {
          const otherId = p.relation.from === id ? p.relation.to : p.relation.from;
          const arrow = relationBothWays(p.relation, doc) ? "↔" : p.relation.from === id ? "→" : "←";
          const otherTeam = teamOf(otherId);
          const suffix =
            teamLabel.size && otherTeam && otherTeam !== own
              ? ` (${teamLabel.get(otherTeam) ?? otherTeam})`
              : "";
          const detail = p.relation.label?.trim()
            ? `${styleLabel(p.relation.linkType)} — ${p.relation.label.trim()}`
            : styleLabel(p.relation.linkType);
          return `${arrow} ${nameOf(otherId)}${suffix}: ${detail}`;
        })
        .sort(byName);
      return {
        id,
        team: person.team,
        name: person.name,
        manager: managers.length ? managers : ["—"],
        contacts: splitCounterpart(person.counterpart),
        links: uniqueFold(links).length ? uniqueFold(links) : ["—"],
      };
    })
    .sort((a, b) => byName(a.name, b.name));
}

function measureTable(rows: CommsRow[], headers: readonly string[]): CommsTable {
  const cells = (row: CommsRow): string[][] => [[row.name], row.manager, row.contacts, row.links];
  const columns = headers.map((header, index) => {
    const slack = index === 3 ? LINK_SLACK : 1;
    const headerWidth = textWidth(header, COMMS_FONT) * HEADER_BOLD;
    const widest = rows.reduce((max, row) => {
      const lines = cells(row)[index];
      return Math.max(max, ...lines.map((line) => textWidth(line, COMMS_FONT) * slack), 0);
    }, 0);
    return Math.max(MIN_COLUMNS[index], Math.ceil(Math.max(headerWidth, widest) + COMMS_PADS[index] * 2));
  });
  const headerHeight = COMMS_LINE + COMMS_PAD_Y * 2;
  const rowHeights = rows.map((row) => {
    const lines = Math.max(1, row.manager.length, row.contacts.length, row.links.length);
    return lines * COMMS_LINE + COMMS_PAD_Y * 2;
  });
  return {
    rows,
    headers: [...headers],
    columns,
    pads: COMMS_PADS,
    rowHeights,
    headerHeight,
    width: columns.reduce((sum, width) => sum + width, 0),
    height: headerHeight + rowHeights.reduce((sum, h) => sum + h, 0),
  };
}

/** Таблица целиком: заголовок «Компания …», по таблице на команду, остальные — вместе. */
export function buildComms(doc: PowerMapDoc, layout: LayoutResult): CommsBlock | null {
  if (!doc.comms) return null;
  const rows = commsRows(doc, layout);
  if (!rows.length) return null;

  const byTeam = new Map<string, CommsRow[]>();
  const free: CommsRow[] = [];
  for (const row of rows) {
    const team = row.team;
    if (!team || !doc.teams.some((t) => t.id === team)) {
      free.push(row);
      continue;
    }
    const bucket = byTeam.get(team) ?? [];
    bucket.push(row);
    byTeam.set(team, bucket);
  }

  const headers = commsHeaders(doc.meta.locale, COMMS_HEADERS);
  const groups: CommsGroup[] = [];
  for (const team of doc.teams) {
    const bucket = byTeam.get(team.id);
    if (!bucket?.length) continue;
    groups.push({ caption: team.label?.trim() || team.id, table: measureTable(bucket, headers) });
  }
  if (free.length) {
    groups.push({
      caption: teamlessCaption(doc.meta.locale, "Без команды"),
      table: measureTable(free, headers),
    });
  }
  if (!groups.length) return null;

  const gap = 26;
  const captionHeight = 20;
  const companyWord = legendTitle(doc.meta.locale, "company", "Компания");
  const title = doc.meta.company?.trim() ? `${companyWord} ${doc.meta.company.trim()}` : companyWord;
  const height =
    24 +
    groups.reduce((sum, g) => sum + captionHeight + g.table.height + gap, 0) -
    gap;
  return {
    title,
    groups,
    width: Math.max(...groups.map((g) => g.table.width), textWidth(title, 14)),
    height,
  };
}
