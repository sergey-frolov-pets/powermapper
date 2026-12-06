/**
 * Рендер карты в SVG-строку без DOM: экспорт, печать и golden-тесты слоёв.
 *
 * Источник геометрии — `core/layout`, цвета — `core/theme`. Никаких CSS-переменных:
 * все значения подставляются атрибутами, поэтому строка самодостаточна (можно
 * сохранить в файл и открыть в браузере отдельно от приложения).
 */

import { frameLabelBaseline, type LayoutResult, type PlacedCard } from "@/core/layout/layout";
import { DEFAULT_STRIP, type Strip, type StripSection } from "@/core/model/strip";
import {
  CHIP_H,
  CHIP_STROKE,
  COUNTER_FILL,
  COUNTER_H,
  COUNTER_LINE,
  COUNTER_PAD,
  EMPTY_CHIP,
  FULL_CHIP_FONT,
  FULL_GAP,
  FULL_LINE,
  FULL_NAME_FONT,
  FULL_PAD_X,
  FULL_PAD_Y,
  FULL_TITLE_FONT,
  avatarSize,
  contrastInk,
  counterpartLines,
  fullBaseHeight,
  initials,
  chipBoxes,
  counterpartOn,
  personChips,
  measureCard,
  type CardView,
} from "@/core/layout/card";
import { monoGray } from "@/core/theme";
import { textWidth } from "@/core/layout/text";
import { clipIdFor, photoHref, renderAvatarSvg } from "./avatar";
import { escapeXml } from "./escape";

import type { PowerMapDoc } from "@/core/model/doc";
import { emptySelection, type Selection } from "@/core/selection";
import { THEMES, type Theme } from "@/core/theme";
import { buildComms, COMMS_FONT, COMMS_GAP, COMMS_HEADERS, COMMS_LINE, COMMS_PAD_Y, type CommsBlock } from "@/core/render/comms";

const LEGEND_FONT = 11;
const LEGEND_CODE_FONT = 10;
const LEGEND_PAD = 8;
const LEGEND_ROW = 15;
const LEGEND_LABEL_W = 66;
const LEGEND_SWATCH = 9;
const LEGEND_BAR_W = 88;
const LEGEND_GAP = 10;

/** Легенда есть, когда в полосе документа заполнен хотя бы один чип. */
function legendVisible(doc: PowerMapDoc): boolean {
  if (!doc.legend.on) return false;
  const strip = doc.strip ?? DEFAULT_STRIP;
  if (strip.sections.length > 0) {
    return doc.people.some((p) => personChips(p, strip).some(Boolean));
  }
  return doc.people.some((p) => Boolean(p.attitude));
}

interface LegendItem {
  text: string;
  label?: string;
  color?: string;
}

interface LegendRow {
  id: string;
  label: string;
  width: number;
  items?: LegendItem[];
  scale?: { min: number; max: number; stops: { at: number; color: string }[] };
}

function codesWidth(items: LegendItem[]): number {
  return items.reduce((sum, item) => {
    const label = item.label ? 5 + textWidth(item.label, LEGEND_FONT) : 0;
    return sum + LEGEND_SWATCH + 4 + textWidth(item.text, LEGEND_CODE_FONT) + label + 10;
  }, 0);
}

function sectionRows(section: StripSection): LegendRow[] {
  if (section.kind === "number") {
    const stops = [...section.stops].sort((a, b) => a.at - b.at);
    const text = section.min + "…" + section.max;
    return [
      {
        id: section.id,
        label: section.label || section.field,
        width: LEGEND_BAR_W + 6 + textWidth(text, LEGEND_CODE_FONT),
        scale: { min: section.min, max: section.max, stops },
      },
    ];
  }
  if (section.codes.length === 0) return [];
  const items: LegendItem[] = section.codes.map((c) => ({
    text: c.code,
    label: c.label,
    color: c.color,
  }));
  return [{ id: section.id, label: section.label || section.field, width: codesWidth(items), items }];
}

function legendRows(strip: Strip, theme: Theme): LegendRow[] {
  const rows: LegendRow[] = [];
  for (const section of strip.sections) rows.push(...sectionRows(section));
  if (rows.length === 0 && strip.sections.length === 0) {
    const items: LegendItem[] = Object.entries(theme.attitude).map(([code, color]) => ({
      text: code,
      color,
    }));
    rows.push({ id: "attitude", label: "Отношение", width: codesWidth(items), items });
  }
  return rows;
}

function legendGradient(id: string, row: LegendRow): string {
  const stops = row.scale ? row.scale.stops : [];
  const min = stops.length > 0 ? stops[0].at : 0;
  const max = stops.length > 1 ? stops[stops.length - 1].at : min;
  const parts = stops.map((s) => {
    const pct = max === min ? 0 : ((s.at - min) / (max - min)) * 100;
    return '<stop offset="' + n(pct) + '%" stop-color="' + escapeXml(s.color) + '"/>';
  });
  return '<linearGradient id="' + escapeXml(id) + '" x1="0" x2="1" y1="0" y2="0">' + parts.join("") + "</linearGradient>";
}

interface Legend {
  width: number;
  height: number;
  svg: (x: number, y: number) => string;
}

/** Легенда в SVG: тот же состав, что на холсте, но нарисованный самим рендером. */
function buildLegend(doc: PowerMapDoc, theme: Theme): Legend | null {
  if (!legendVisible(doc)) return null;
  const rows = legendRows(doc.strip ?? DEFAULT_STRIP, theme);
  if (rows.length === 0) return null;
  // Полужирная подпись шире расчётной: textWidth считает обычное начертание.
  const labelW = Math.max(
    LEGEND_LABEL_W,
    ...rows.map((r) => Math.ceil(textWidth(r.label, LEGEND_FONT) * 1.14) + 12),
  );
  const width = Math.max(...rows.map((r) => r.width)) + labelW + LEGEND_PAD * 2;
  const height = rows.length * LEGEND_ROW + LEGEND_PAD * 2 - 3;

  const svg = (x: number, y: number): string => {
    const gradId = (id: string): string => "pm-legend-" + theme.name + "-" + id;
    const defs = rows.filter((r) => r.scale).map((r) => legendGradient(gradId(r.id), r)).join("");
    const body = rows
      .map((row, index) => {
        const top = y + LEGEND_PAD + index * LEGEND_ROW;
        const textY = n(top + LEGEND_FONT);
        const label =
          '<text x="' + n(x + LEGEND_PAD) + '" y="' + textY + '" font-size="' + LEGEND_FONT +
          '" font-weight="600" fill="' + theme.inkMuted + '">' + escapeXml(row.label) + "</text>";
        if (row.scale) {
          const barX = n(x + LEGEND_PAD + labelW);
          const barY = n(top + (LEGEND_ROW - 8) / 2);
          const scaleText = row.scale.min + "…" + row.scale.max;
          return (
            label +
            '<rect x="' + barX + '" y="' + barY + '" width="' + LEGEND_BAR_W + '" height="8" rx="4" fill="url(#' + gradId(row.id) + ')"/>' +
            '<rect x="' + barX + '" y="' + barY + '" width="' + LEGEND_BAR_W + '" height="8" rx="4" fill="none" stroke="' + theme.cardStroke + '" stroke-width="0.5"/>' +
            '<text x="' + n(x + LEGEND_PAD + labelW + LEGEND_BAR_W + 6) + '" y="' + textY + '" font-size="' + LEGEND_CODE_FONT + '">' +
            escapeXml(scaleText) + "</text>"
          );
        }
        let cursor = x + LEGEND_PAD + labelW;
        const chips = (row.items || [])
          .map((item) => {
            const swatch =
              '<rect x="' + n(cursor) + '" y="' + n(top + (LEGEND_ROW - LEGEND_SWATCH) / 2) + '" width="' + LEGEND_SWATCH +
              '" height="' + LEGEND_SWATCH + '" rx="2" fill="' + escapeXml(item.color || theme.inkMuted) + '"/>';
            const code =
              '<text x="' + n(cursor + LEGEND_SWATCH + 4) + '" y="' + textY + '" font-size="' + LEGEND_CODE_FONT + '">' +
              escapeXml(item.text) + "</text>";
            cursor += LEGEND_SWATCH + 4 + textWidth(item.text, LEGEND_CODE_FONT);
            const extra = item.label
              ? '<text x="' + n(cursor + 5) + '" y="' + textY + '" font-size="' + LEGEND_FONT + '" fill="' + theme.inkMuted + '">' +
                escapeXml(item.label) + "</text>"
              : "";
            cursor += (item.label ? 5 + textWidth(item.label, LEGEND_FONT) : 0) + 10;
            return swatch + code + extra;
          })
          .join("");
        return label + chips;
      })
      .join("");
    const box =
      '<rect x="' + n(x) + '" y="' + n(y) + '" width="' + n(width) + '" height="' + n(height) + '" rx="8" fill="' + theme.surface +
      '" stroke="' + theme.cardStroke + '" stroke-width="1"/>';
    return '<g class="legend" aria-label="Легенда полосы свойств"><defs>' + defs + "</defs>" + box + body + "</g>";
  };
  return { width, height, svg };
}

export interface RenderOptions {
  theme?: Theme;
  selection?: Selection;
  /** Отступ вокруг карты, px. */
  padding?: number;
  /** Рисовать фон холста (для печати и скриншотов). */
  background?: boolean;
  /** Показывать рёбра-«невидимки» попадания — только для отладки. */
  includeHitAreas?: boolean;
  /** Вид карточки; должен совпадать с видом раскладки. */
  view?: CardView;
  /** Легенда полосы свойств; в экспорте включена, в тестах по умолчанию нет. */
  legend?: boolean;
}

export interface SvgParts {
  defs: string;
  style: string;
  background: string;
  frames: string;
  edges: string;
  cards: string;
  /** Подписи рамок поверх карточек (BL-151). */
  frameLabels: string;
  /** Таблица коммуникаций; пустая строка, если `comms` выключен. */
  comms: string;
}

const FONT_STACK = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";

/** Округление до одного знака: строки стабильны между прогонами и машинами. */
function n(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

export { escapeXml } from "./escape";
export { initials } from "@/core/layout/card";

function renderDefs(): string {
  return [
    '<defs>',
    '<marker id="pm-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">',
    '<path d="M 0 0 L 8 4 L 0 8 z" fill="context-stroke"/>',
    "</marker>",
    "</defs>",
  ].join("");
}

function renderStyle(theme: Theme): string {
  return [
    "<style>",
    `text{font-family:${FONT_STACK};fill:${theme.ink}}`,
    ".name{font-size:14px;font-weight:600}",
    ".title{font-size:12px;fill:" + theme.inkMuted + "}",
    ".initials{font-size:11px;font-weight:600;fill:" + theme.ink + "}",
    ".frame-label{font-size:11px;font-weight:600;fill:" + theme.frameLabel + ";paint-order:stroke;stroke:" + theme.halo + ";stroke-width:3px;stroke-linejoin:round;text-transform:uppercase}",
    ".edge-label{font-size:11px;paint-order:stroke;stroke:" + theme.halo + ";stroke-width:3px;stroke-linejoin:round}",
    ".edge-hit{fill:none;stroke:transparent;stroke-width:14px}",
    "</style>",
  ].join("");
}

function renderBackground(theme: Theme, x: number, y: number, width: number, height: number): string {
  return `<rect class="background" x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" fill="${theme.surface}"/>`;
}

export function renderFrames(layout: LayoutResult, theme: Theme, selection?: Selection): string {
  const chosen = selection ?? emptySelection();
  const parts = layout.frames.map((f) => {
    const selected = chosen.teams.includes(f.id);
    const opacity = Math.min(1, theme.frameOpacity * (selected ? 1.8 : 1));
    const attrs = [
      `data-id="${escapeXml(f.id)}"`,
      `fill="${f.fill}"`,
      `fill-opacity="${n(opacity)}"`,
      `stroke="${selected ? theme.selection : f.stroke}"`,
      selected ? 'stroke-dasharray="none"' : 'stroke-dasharray="4 3"',
      selected ? 'stroke-width="2.4"' : 'stroke-width="1"',
    ].join(" ");
    return [
      `<g class="frame${selected ? " selected" : ""}">`,
      `<rect x="${n(f.x)}" y="${n(f.y)}" width="${n(f.width)}" height="${n(f.height)}" rx="14" ${attrs}/>`,
      "</g>",
    ].join("");
  });
  return `<g class="frames">${parts.join("")}</g>`;
}

/** Подписи рамок — отдельный слой поверх карточек (BL-151). */
export function renderFrameLabels(layout: LayoutResult, selection?: Selection): string {
  const chosen = selection ?? emptySelection();
  const parts = layout.frames.map((f) => {
    const selected = chosen.teams.includes(f.id);
    return `<text class="frame-label${selected ? " selected" : ""}" x="${n(f.x + 12)}" y="${n(frameLabelBaseline(f.y))}" fill="${f.stroke}">${escapeXml(f.label)}</text>`;
  });
  return `<g class="frame-labels">${parts.join("")}</g>`;
}

export function renderEdges(
  _doc: PowerMapDoc,
  layout: LayoutResult,
  theme: Theme,
  selection?: Selection,
): string {
  const chosen = selection ?? emptySelection();
  const edges = layout.links.map((link) => {
    const selected = chosen.edges.includes(link.id);
    const stroke = selected ? theme.selection : link.color;
    const width = selected ? 2.4 : 1.4;
    const dash = link.dashed ? ' stroke-dasharray="6 4"' : "";
    const both = link.both ? ' marker-start="url(#pm-arrow)"' : "";
    const label = link.relation.label
      ? `<text class="edge-label" x="${n(link.mid.x)}" y="${n(link.mid.y)}" text-anchor="middle" fill="${link.color}">${escapeXml(link.relation.label)}</text>`
      : "";
    return [
      `<g class="link${selected ? " selected" : ""}" data-id="${escapeXml(link.id)}">`,
      `<path d="${link.d}" fill="none" stroke="${stroke}" stroke-width="${n(width)}"${dash}${both} marker-end="url(#pm-arrow)"/>`,
      label,
      "</g>",
    ].join("");
  });
  return `<g class="edges">${edges.join("")}</g>`;
}

export interface CardRenderOptions {
  /** Вид карточки — должен совпадать с видом, по которому считалась раскладка. */
  view?: CardView;
  /** Полоса свойств документа: чипы и полоса визави (BL-167). */
  strip?: Strip;
  /** Готовая ссылка на фото карточки (photoUrl или dataUrl из doc.assets). */
  photo?: string | null;
}

/** Полный вид: аватар, имя, должность, ряд чипов и полоса counterpart (как в code2graph). */
function renderFullCard(
  card: PlacedCard,
  theme: Theme,
  selected: boolean,
  photo: string | null,
  strip: Strip = DEFAULT_STRIP,
): string {
  const person = card.person;
  const measured = measureCard(person, "full", 0, strip);
  const slot = avatarSize(person);
  const cx = card.width / 2;
  const stroke = selected ? theme.selection : theme.cardStroke;
  const parts = [
    `<g class="card card-full${selected ? " selected" : ""}" data-id="${escapeXml(card.id)}" data-view="full" transform="translate(${n(card.x)} ${n(card.y)})">`,
    `<rect class="body" width="${n(card.width)}" height="${n(card.height)}" rx="4" fill="${theme.cardFill}" stroke="${stroke}" stroke-width="${n(selected ? 2 : 1)}"/>`,
  ];

  let cursor = FULL_PAD_Y;
  if (slot > 0) {
    parts.push(renderAvatarSvg(cx - slot / 2, cursor, slot, person, photo));
    cursor += slot + FULL_GAP;
  }
  parts.push(
    `<text class="name" x="${n(cx)}" y="${n(cursor + 11)}" text-anchor="middle" font-size="${FULL_NAME_FONT}" font-weight="700" fill="${theme.ink}">${escapeXml(person.name)}</text>`,
  );
  cursor += FULL_LINE;
  for (const line of measured.titleLines) {
    parts.push(
      `<text class="title" x="${n(cx)}" y="${n(cursor + 10)}" text-anchor="middle" font-size="${FULL_TITLE_FONT}" fill="${theme.inkMuted}">${escapeXml(line)}</text>`,
    );
    cursor += FULL_LINE;
  }
  cursor += FULL_GAP;

  const inner = card.width - FULL_PAD_X * 2;
  const mono = theme.name === "mono";
  chipBoxes(person, strip, inner).forEach((box, index) => {
    // mono — режим печати: цветная палитра движка заменяется серой шкалой.
    const fill = mono ? monoGray(index, 6, false) : box.chip?.color ?? EMPTY_CHIP;
    const chipX = FULL_PAD_X + box.x;
    parts.push(
      `<rect class="chip" x="${n(chipX)}" y="${n(cursor)}" width="${n(box.w)}" height="${CHIP_H}" fill="${fill}" stroke="${CHIP_STROKE}"/>`,
    );
    if (box.chip) {
      parts.push(
        `<text class="chip-code" x="${n(chipX + box.w / 2)}" y="${n(cursor + 12)}" text-anchor="middle" font-size="${FULL_CHIP_FONT}" font-weight="700" fill="${contrastInk(fill)}">${escapeXml(box.chip.code)}</text>`,
      );
    }
  });

  if (!counterpartOn(strip)) {
    if (card.pinned) {
      parts.push(
        `<circle class="pin" cx="${n(card.width - 10)}" cy="10" r="3" fill="${theme.selection}"/>`,
      );
    }
    parts.push("</g>");
    return parts.join("");
  }

  const band = Math.max(COUNTER_H, card.height - fullBaseHeight(person, strip) - FULL_PAD_Y);
  const bandTop = card.height - FULL_PAD_Y - band;
  const counterFill = mono ? monoGray(4, 6, false) : COUNTER_FILL;
  parts.push(
    `<rect class="counterpart" x="${n(FULL_PAD_X)}" y="${n(bandTop)}" width="${n(inner)}" height="${n(band)}" fill="${counterFill}"/>`,
  );
  const lines = counterpartLines(person.counterpart, inner - COUNTER_PAD * 2);
  const first = bandTop + (band - (lines.length - 1) * COUNTER_LINE) / 2 + 4;
  lines.forEach((line, index) => {
    parts.push(
      `<text class="counterpart-text" x="${n(cx)}" y="${n(first + index * COUNTER_LINE)}" text-anchor="middle" font-size="${FULL_TITLE_FONT}" fill="${contrastInk(counterFill)}">${escapeXml(line)}</text>`,
    );
  });

  if (card.pinned) {
    parts.push(
      `<circle class="pin" cx="${n(card.width - 10)}" cy="10" r="3" fill="${theme.selection}"/>`,
    );
  }
  parts.push("</g>");
  return parts.join("");
}

/** Компактный вид — прежняя строка: кружок с инициалами, имя и должность справа. */
function renderCompactCard(
  card: PlacedCard,
  theme: Theme,
  selected: boolean,
  photo: string | null,
): string {
  const accent = card.person.attitude ? theme.attitude[card.person.attitude] : undefined;
  const stroke = selected ? theme.selection : accent ?? theme.cardStroke;
  const strokeWidth = selected ? 2 : 1.2;
  const clip = clipIdFor(card.id);
  const parts = [
    `<g class="card card-compact${selected ? " selected" : ""}" data-id="${escapeXml(card.id)}" data-view="compact" transform="translate(${n(card.x)} ${n(card.y)})">`,
    `<rect class="body" width="${n(card.width)}" height="${n(card.height)}" rx="10" fill="${theme.cardFill}" stroke="${stroke}" stroke-width="${n(strokeWidth)}"/>`,
  ];
  if (accent) {
    parts.push(
      `<rect x="0" y="6" width="3" height="${n(card.height - 12)}" rx="1.5" fill="${accent}"/>`,
    );
  }
  parts.push(
    `<rect class="avatar" x="12" y="${n((card.height - 28) / 2)}" width="28" height="28" rx="14" fill="${theme.avatarFill}"/>`,
  );
  if (photo) {
    const href = escapeXml(photo);
    parts.push(
      `<defs><clipPath id="${escapeXml(clip)}"><circle cx="26" cy="${n(card.height / 2)}" r="14"/></clipPath></defs>`,
      `<image href="${href}" xlink:href="${href}" x="12" y="${n((card.height - 28) / 2)}" width="28" height="28" preserveAspectRatio="xMidYMid slice" clip-path="url(#${escapeXml(clip)})"/>`,
    );
  } else {
    parts.push(
      `<text class="initials" x="26" y="${n(card.height / 2 + 4)}" text-anchor="middle">${escapeXml(initials(card.person.name))}</text>`,
    );
  }
  parts.push(`<text class="name" x="50" y="23">${escapeXml(card.person.name)}</text>`);
  if (card.person.title) {
    parts.push(`<text class="title" x="50" y="40">${escapeXml(card.person.title)}</text>`);
  }
  if (card.pinned) {
    parts.push(
      `<circle class="pin" cx="${n(card.width - 10)}" cy="10" r="3" fill="${theme.selection}"/>`,
    );
  }
  parts.push("</g>");
  return parts.join("");
}

export function renderCard(
  card: PlacedCard,
  theme: Theme,
  selected = false,
  options: CardRenderOptions = {},
): string {
  const view = options.view ?? "full";
  const photo = options.photo ?? null;
  return view === "compact"
    ? renderCompactCard(card, theme, selected, photo)
    : renderFullCard(card, theme, selected, photo, options.strip ?? DEFAULT_STRIP);
}

export function renderCards(
  doc: PowerMapDoc,
  layout: LayoutResult,
  theme: Theme,
  selection?: Selection,
  view: CardView = "full",
): string {
  const chosen = selection ?? emptySelection();
  const cards = layout.cards.map((c) =>
    renderCard(c, theme, chosen.cards.includes(c.id), {
      view,
      strip: doc.strip,
      photo: photoHref(doc, c.person),
    }),
  );
  return `<g class="cards">${cards.join("")}</g>`;
}

/** Слои по отдельности: удобно для golden-тестов и для отладки диффов. */
export function renderComms(block: CommsBlock | null, theme: Theme): string {
  if (!block) return "";
  const out: string[] = ['<g data-comms="powermap">'];
  out.push(
    `<text x="0" y="14" font-size="13" font-weight="700" fill="${theme.ink}">${escapeXml(block.title)}</text>`,
  );
  let y = 24;
  for (const group of block.groups) {
    const { table } = group;
    out.push(
      `<text x="0" y="${n(y + 13)}" font-size="11" font-weight="600" fill="${theme.inkMuted}">${escapeXml(group.caption)}</text>`,
    );
    y += 20;
    out.push(
      `<rect x="0" y="${n(y)}" width="${n(table.width)}" height="${n(table.height)}" rx="4" fill="${theme.cardFill}" stroke="${theme.cardStroke}" stroke-width="1"/>`,
    );
    out.push(
      `<rect x="1" y="${n(y + 1)}" width="${n(Math.max(0, table.width - 2))}" height="${n(table.headerHeight - 1)}" rx="3" fill="${theme.commsHead}"/>`,
    );
    let x = 0;
    COMMS_HEADERS.forEach((header, index) => {
      out.push(
        `<text x="${n(x + table.pads[index])}" y="${n(y + COMMS_PAD_Y + 11)}" font-size="${COMMS_FONT}" font-weight="700" fill="${theme.ink}">${escapeXml(header)}</text>`,
      );
      x += table.columns[index];
    });
    let ruleX = 0;
    for (let i = 0; i < table.columns.length - 1; i += 1) {
      ruleX += table.columns[i];
      out.push(
        `<line x1="${n(ruleX)}" y1="${n(y)}" x2="${n(ruleX)}" y2="${n(y + table.height)}" stroke="${theme.cardStroke}" stroke-width="1"/>`,
      );
    }
    let rowY = y + table.headerHeight;
    out.push(
      `<line x1="0" y1="${n(rowY)}" x2="${n(table.width)}" y2="${n(rowY)}" stroke="${theme.cardStroke}" stroke-width="1"/>`,
    );
    table.rows.forEach((row, rowIndex) => {
      const cells = [[row.name], row.manager, row.contacts, row.links];
      let cellX = 0;
      cells.forEach((lines, index) => {
        lines.forEach((line, lineIndex) => {
          out.push(
            `<text x="${n(cellX + table.pads[index])}" y="${n(rowY + COMMS_PAD_Y + 11 + lineIndex * COMMS_LINE)}" font-size="${COMMS_FONT}" fill="${theme.ink}">${escapeXml(line)}</text>`,
          );
        });
        cellX += table.columns[index];
      });
      rowY += table.rowHeights[rowIndex];
      if (rowIndex < table.rows.length - 1) {
        out.push(
          `<line x1="0" y1="${n(rowY)}" x2="${n(table.width)}" y2="${n(rowY)}" stroke="${theme.cardStroke}" stroke-width="1"/>`,
        );
      }
    });
    y += table.height + 26;
  }
  out.push("</g>");
  return out.join("");
}

export function renderParts(
  doc: PowerMapDoc,
  layout: LayoutResult,
  options: RenderOptions = {},
): SvgParts {
  const theme = options.theme ?? THEMES.light;
  const selection = options.selection;
  const padding = options.padding ?? 0;
  const comms = buildComms(doc, layout);
  const origin = layout.origin ?? { x: 0, y: 0 };
  const width = Math.max(layout.width, comms?.width ?? 0) + padding * 2;
  const height = layout.height + (comms ? COMMS_GAP + comms.height : 0) + padding * 2;
  return {
    defs: renderDefs(),
    style: renderStyle(theme),
    background:
      options.background === false
        ? ""
        : renderBackground(theme, origin.x - padding, origin.y - padding, width, height),
    frames: renderFrames(layout, theme, selection),
    edges: renderEdges(doc, layout, theme, selection),
    cards: renderCards(doc, layout, theme, selection, options.view ?? "full"),
    frameLabels: renderFrameLabels(layout, selection),
    comms: renderComms(comms, theme),
  };
}

export function renderSvg(
  doc: PowerMapDoc,
  layout: LayoutResult,
  options: RenderOptions = {},
): string {
  const theme = options.theme ?? THEMES.light;
  const padding = options.padding ?? 0;
  const parts = renderParts(doc, layout, options);
  const comms = buildComms(doc, layout);
  const origin = layout.origin ?? { x: 0, y: 0 };
  const legend = options.legend === true ? buildLegend(doc, theme) : null;
  const legendBand = legend ? LEGEND_GAP + legend.height : 0;
  const width =
    Math.max(layout.width, comms?.width ?? 0, legend ? legend.width + 24 : 0) + padding * 2;
  const height =
    layout.height + legendBand + (comms ? COMMS_GAP + comms.height : 0) + padding * 2;
  const table = parts.comms
    ? `<g transform="translate(0 ${n(origin.y + layout.height + legendBand + COMMS_GAP)})">${parts.comms}</g>`
    : "";
  const legendSvg = legend
    ? legend.svg(origin.x + 12, origin.y + layout.height + LEGEND_GAP)
    : "";
  const content = [parts.frames, parts.edges, parts.cards, parts.frameLabels, table, legendSvg].join("");
  const viewBox = `${n(origin.x - padding)} ${n(origin.y - padding)} ${n(width)} ${n(height)}`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="${viewBox}" data-theme="${theme.name}">`,
    parts.defs,
    parts.style,
    parts.background,
    content,
    "</svg>",
  ].join("");
}

