/**
 * Легенда powermap как в code2graph: колонки Role / Influence / Action / Attitude,
 * визави и образцы типов связей. Геометрия чистая — холст и SVG-экспорт рисуют одно.
 */

import { textWidth, type LayoutResult, type Point } from "@/core/layout/layout";
import { legendCodeName, legendTitle } from "@/core/render/legend-locale";
import type { PowerMapDoc } from "@/core/model/doc";
import {
  ACTION_CODES,
  ATTITUDE_CODES,
  INFLUENCE_CODES,
  ROLE_CODES,
  type StripCode,
} from "@/core/model/strip";

export const LEGEND_DRAG_ID = "__pm_legend__";
export const COMMS_DRAG_ID = "__pm_comms__";

export const LEGEND_FONT = 10;
export const LEGEND_TITLE = 11;
export const LEGEND_ROW = 20;
export const LEGEND_PAD = 12;
export const LEGEND_GAP = 18;
export const LEGEND_SWATCH_W = 22;
export const LEGEND_SWATCH_H = 14;
export const LEGEND_LINK_SAMPLE = 26;
export const LEGEND_LINK_GAP = 6;
/** Базовая линия заголовка колонки и верх первого ряда, от верха легенды. */
export const LEGEND_TITLE_Y = 18;
export const LEGEND_ROW_Y = 28;
/** Отступ легенды/таблицы от низа карты, если позиция не сохранена. */
export const LEGEND_MAP_GAP = 16;

export const COUNTERPART_COLOR = "#ddd6fe";
export const CHIP_STROKE = "#d0d7de";

const STROKE_DASH: Record<string, string | undefined> = {
  solid: undefined,
  dash: "6 4",
  dot: "2 3",
  dashdot: "8 3 2 3",
};

export interface LegendSwatch {
  code: string;
  name: string;
  color: string;
}

export interface LegendColumn {
  title: string;
  rows: LegendSwatch[];
}

export interface LegendLinkSample {
  label: string;
  color: string;
  style: string;
  width: number;
  dash?: string;
}

export interface ScoreLegendBox {
  width: number;
  height: number;
  columns: LegendColumn[];
  linksTitle: string;
  linkLines: LegendLinkSample[][];
  scalesHeight: number;
}

export function isOverlayDragId(id: string): boolean {
  return id === LEGEND_DRAG_ID || id === COMMS_DRAG_ID;
}

export function strokeDash(style: string | undefined): string | undefined {
  if (!style) return undefined;
  return STROKE_DASH[style];
}

/** Контрастный цвет текста на плашке: светлый фон → тёмный текст. */
export function contrastInk(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#1f2328";
  const n = Number.parseInt(m[1]!, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luma > 0.62 ? "#1f2328" : "#ffffff";
}

function scoreRows(list: readonly StripCode[], locale: string | undefined, axis: string): LegendSwatch[] {
  return list.map((item) => ({
    code: item.code,
    name: legendCodeName(locale, axis, item.code, item.label),
    color: item.color,
  }));
}

function legendTitleWidth(text: string): number {
  return textWidth(text, LEGEND_TITLE) * 1.45;
}

export function legendColumnWidth(column: LegendColumn): number {
  const body = Math.max(
    0,
    ...column.rows.map((row) =>
      LEGEND_SWATCH_W + (row.name ? 6 + textWidth(row.name, LEGEND_FONT) : 0),
    ),
  );
  return Math.max(legendTitleWidth(column.title), body);
}

export function legendLinkItemWidth(label: string): number {
  return LEGEND_LINK_SAMPLE + LEGEND_LINK_GAP + textWidth(label, LEGEND_FONT);
}

function legendLinkSpan(lines: readonly LegendLinkSample[][]): number {
  let span = 0;
  for (const line of lines) {
    let used = 0;
    line.forEach((item, index) => {
      used += (index > 0 ? LEGEND_GAP : 0) + legendLinkItemWidth(item.label);
    });
    span = Math.max(span, used);
  }
  return span;
}

function wrapLegendLinks(rows: readonly LegendLinkSample[], inner: number): LegendLinkSample[][] {
  const lines: LegendLinkSample[][] = [];
  let line: LegendLinkSample[] = [];
  let used = 0;
  for (const row of rows) {
    const item = legendLinkItemWidth(row.label);
    const gap = line.length > 0 ? LEGEND_GAP : 0;
    if (line.length > 0 && used + gap + item > inner) {
      lines.push(line);
      line = [row];
      used = item;
      continue;
    }
    line.push(row);
    used += gap + item;
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

/** Собрать коробку легенды; null, если выключена. */
export function measureScoreLegend(doc: PowerMapDoc): ScoreLegendBox | null {
  if (!doc.legend.on) return null;

  const locale = doc.meta.locale;
  const columns: LegendColumn[] = [
    { title: legendTitle(locale, "roles", "Роли"), rows: scoreRows(ROLE_CODES, locale, "role") },
    { title: legendTitle(locale, "influence", "Влияние"), rows: scoreRows(INFLUENCE_CODES, locale, "influence") },
    { title: legendTitle(locale, "action", "Действие"), rows: scoreRows(ACTION_CODES, locale, "action") },
    { title: legendTitle(locale, "attitude", "Отношение"), rows: scoreRows(ATTITUDE_CODES, locale, "attitude") },
  ];
  if (doc.strip?.counterpart !== false) {
    columns.push({
      title: legendTitle(locale, "counterpart", "Визави"),
      rows: [{ code: "", name: legendTitle(locale, "otherCompany", "Другая компания"), color: COUNTERPART_COLOR }],
    });
  }

  let columnsWidth = LEGEND_PAD;
  let rowCount = 1;
  for (const column of columns) {
    columnsWidth += legendColumnWidth(column) + LEGEND_GAP;
    rowCount = Math.max(rowCount, column.rows.length);
  }

  const linkRows: LegendLinkSample[] = doc.linkStyles.map((link) => ({
    label: link.label?.trim() || link.name,
    color: link.color,
    style: link.style,
    width: link.width,
    dash: strokeDash(link.style),
  }));
  const linksTitle = legendTitle(locale, "links", "Связи");
  const inner = Math.max(columnsWidth - LEGEND_PAD * 2, legendTitleWidth(linksTitle));
  let linkLines = wrapLegendLinks(linkRows, inner);
  let linkSpan = legendLinkSpan(linkLines);
  const width = Math.max(columnsWidth, linkSpan + LEGEND_PAD * 2);
  if (width > columnsWidth + 0.5) {
    linkLines = wrapLegendLinks(linkRows, width - LEGEND_PAD * 2);
    linkSpan = legendLinkSpan(linkLines);
  }
  const scalesH = LEGEND_ROW_Y + rowCount * LEGEND_ROW + 8;
  const linksH = linkLines.length > 0 ? 16 + linkLines.length * LEGEND_ROW : 0;
  return {
    width: Math.max(width, linkSpan + LEGEND_PAD * 2),
    height: scalesH + linksH + LEGEND_PAD,
    columns,
    linksTitle,
    linkLines,
    scalesHeight: scalesH,
  };
}

export function legendPosition(doc: PowerMapDoc, layout: LayoutResult): Point {
  if (typeof doc.legend.x === "number" && typeof doc.legend.y === "number") {
    return { x: doc.legend.x, y: doc.legend.y };
  }
  const origin = layout.origin ?? { x: 0, y: 0 };
  return { x: origin.x, y: origin.y + layout.height + LEGEND_MAP_GAP };
}

export function commsPosition(
  doc: PowerMapDoc,
  layout: LayoutResult,
  legend: ScoreLegendBox | null,
): Point {
  if (doc.commsAt) return { x: doc.commsAt.x, y: doc.commsAt.y };
  const origin = layout.origin ?? { x: 0, y: 0 };
  const legendPinned = typeof doc.legend.x === "number" && typeof doc.legend.y === "number";
  // Под легендой только пока обе позиции «по умолчанию»; иначе таблица не едет за легендой.
  if (legend && !legendPinned) {
    const at = legendPosition(doc, layout);
    return { x: origin.x, y: at.y + legend.height + LEGEND_MAP_GAP };
  }
  return { x: origin.x, y: origin.y + layout.height + LEGEND_MAP_GAP };
}

/** SVG-фрагмент легенды для экспорта (те же размеры, что на холсте). */
export function renderScoreLegendSvg(
  box: ScoreLegendBox,
  x: number,
  y: number,
  ink: string,
  surface: string,
): string {
  const n = (v: number): string => (Number.isInteger(v) ? String(v) : v.toFixed(2));
  const parts: string[] = [
    `<g class="legend" data-legend="powermap" aria-label="Легенда">`,
    `<rect x="${n(x)}" y="${n(y)}" width="${n(box.width)}" height="${n(box.height)}" rx="8" fill="${surface}" stroke="${CHIP_STROKE}" stroke-width="1"/>`,
  ];
  let cursor = x + LEGEND_PAD;
  for (const column of box.columns) {
    parts.push(
      `<text x="${n(cursor)}" y="${n(y + LEGEND_TITLE_Y)}" font-size="${LEGEND_TITLE}" font-weight="700" fill="${ink}" text-anchor="start">${escapeXml(column.title)}</text>`,
    );
    column.rows.forEach((row, index) => {
      const rowY = y + LEGEND_ROW_Y + index * LEGEND_ROW;
      parts.push(
        `<rect x="${n(cursor)}" y="${n(rowY)}" width="${LEGEND_SWATCH_W}" height="${LEGEND_SWATCH_H}" rx="4" fill="${escapeXml(row.color)}" stroke="${CHIP_STROKE}"/>`,
      );
      if (row.code) {
        parts.push(
          `<text class="chip-ink" x="${n(cursor + LEGEND_SWATCH_W / 2)}" y="${n(rowY + 11)}" font-size="8" font-weight="700" fill="${contrastInk(row.color)}" style="fill:${contrastInk(row.color)}" text-anchor="middle">${escapeXml(row.code)}</text>`,
        );
      }
      if (row.name) {
        parts.push(
          `<text x="${n(cursor + LEGEND_SWATCH_W + 6)}" y="${n(rowY + 11)}" font-size="${LEGEND_FONT}" fill="${ink}" text-anchor="start">${escapeXml(row.name)}</text>`,
        );
      }
    });
    cursor += legendColumnWidth(column) + LEGEND_GAP;
  }
  if (box.linkLines.length > 0) {
    const linksTop = y + box.scalesHeight;
    parts.push(
      `<line x1="${n(x + LEGEND_PAD)}" y1="${n(linksTop - 4)}" x2="${n(x + box.width - LEGEND_PAD)}" y2="${n(linksTop - 4)}" stroke="${CHIP_STROKE}" stroke-width="1"/>`,
    );
    parts.push(
      `<text x="${n(x + LEGEND_PAD)}" y="${n(linksTop + 12)}" font-size="${LEGEND_TITLE}" font-weight="700" fill="${ink}" text-anchor="start">${escapeXml(box.linksTitle)}</text>`,
    );
    box.linkLines.forEach((line, lineIndex) => {
      const rowY = linksTop + 18 + lineIndex * LEGEND_ROW;
      let lx = x + LEGEND_PAD;
      line.forEach((link, index) => {
        const dash = link.dash ? ` stroke-dasharray="${link.dash}"` : "";
        parts.push(
          `<line x1="${n(lx)}" y1="${n(rowY)}" x2="${n(lx + LEGEND_LINK_SAMPLE)}" y2="${n(rowY)}" stroke="${escapeXml(link.color)}" stroke-width="${Math.max(1.6, link.width)}" stroke-linecap="round"${dash}/>`,
        );
        parts.push(
          `<text x="${n(lx + LEGEND_LINK_SAMPLE + LEGEND_LINK_GAP)}" y="${n(rowY + 3)}" font-size="${LEGEND_FONT}" fill="${ink}" text-anchor="start">${escapeXml(link.label)}</text>`,
        );
        lx += legendLinkItemWidth(link.label);
        if (index < line.length - 1) lx += LEGEND_GAP;
      });
    });
  }
  parts.push("</g>");
  return parts.join("");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
