/**
 * Рендер карты в SVG-строку без DOM: экспорт, печать и golden-тесты слоёв.
 *
 * Источник геометрии — `core/layout`, цвета — `core/theme`. Никаких CSS-переменных:
 * все значения подставляются атрибутами, поэтому строка самодостаточна (можно
 * сохранить в файл и открыть в браузере отдельно от приложения).
 */

import { frameLabelBaseline, type LayoutResult, type PlacedCard } from "@/core/layout/layout";
import { DEFAULT_STRIP, type Strip } from "@/core/model/strip";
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
  NAME_FONT,
  TITLE_FONT,
  avatarSize,
  contrastInk,
  counterpartLines,
  fullBaseHeight,
  chipBoxes,
  counterpartOn,
  measureCard,
  type CardView,
} from "@/core/layout/card";
import { monoGray } from "@/core/theme";
import { clipIdFor, photoHref, renderAvatarSvg } from "./avatar";
import { escapeXml } from "./escape";

import type { PowerMapDoc } from "@/core/model/doc";
import { emptySelection, type Selection } from "@/core/selection";
import { THEMES, type Theme } from "@/core/theme";
import { buildComms, COMMS_FONT, COMMS_LINE, COMMS_PAD_Y, type CommsBlock } from "@/core/render/comms";
import {
  commsPosition,
  legendPosition,
  measureScoreLegend,
  renderScoreLegendSvg,
  type ScoreLegendBox,
} from "@/core/render/legend";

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
  /** Легенда оценок (как в code2graph); в экспорте включена, в тестах по умолчанию нет. */
  legend?: boolean;
}

export interface SvgParts {
  defs: string;
  style: string;
  background: string;
  frames: string;
  edges: string;
  cards: string;
  /** Подписи связей поверх карточек (BL-194). */
  edgeLabels: string;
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

function renderDefs(): string {
  return [
    '<defs>',
    '<marker id="pm-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">',
    '<path d="M 0 0 L 8 4 L 0 8 z" fill="context-stroke"/>',
    "</marker>",
    "</defs>",
  ].join("");
}

function renderStyle(theme: Theme): string {
  return [
    "<style>",
    // fill только не у подписей связей: правило `text { fill }` перебивает
    // атрибут fill, и «бюджет»/«релиз» становятся цветом текста, а не связи.
    `text{font-family:${FONT_STACK}}`,
    `text:not(.edge-label){fill:${theme.ink}}`,
    // Кегль привязан к виду: общий .name/.title перебивал атрибуты полной
    // карточки (12/10) компактными 14/12, и подпись вылезала за узкий кадр.
    `.card-compact .name{font-size:${NAME_FONT}px;font-weight:600}`,
    `.card-compact .title{font-size:${TITLE_FONT}px;fill:${theme.inkMuted}}`,
    `.card-full .name{font-size:${FULL_NAME_FONT}px;font-weight:700}`,
    `.card-full .title{font-size:${FULL_TITLE_FONT}px;fill:${theme.inkMuted}}`,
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
    const width = selected ? Math.max(link.width, 2.4) : link.width;
    const dash = link.dashed ? ' stroke-dasharray="6 4"' : "";
    const start = link.fromArrow === "arrow" ? ' marker-start="url(#pm-arrow)"' : "";
    const end = link.toArrow === "arrow" ? ' marker-end="url(#pm-arrow)"' : "";
    return [
      `<g class="link${selected ? " selected" : ""}" data-id="${escapeXml(link.id)}">`,
      `<path d="${link.d}" fill="none" stroke="${stroke}" stroke-width="${n(width)}"${dash}${start}${end}/>`,
      "</g>",
    ].join("");
  });
  return `<g class="edges">${edges.join("")}</g>`;
}

/** Подписи рёбер отдельным слоем — поверх карточек. */
export function renderEdgeLabels(layout: LayoutResult): string {
  const labels = layout.links
    .filter((link) => link.relation.label)
    .flatMap((link) => {
      const raw = link.relation.label!;
      const lines = raw
        .split(/\n|\\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      const lineHeight = 13;
      const baseY = link.mid.y - ((lines.length - 1) * lineHeight) / 2;
      return lines.map(
        (line, i) =>
          `<text class="edge-label" data-id="${escapeXml(link.id)}" x="${n(link.mid.x)}" y="${n(baseY + i * lineHeight)}" text-anchor="middle" fill="${link.color}">${escapeXml(line)}</text>`,
      );
    });
  return `<g class="edge-labels">${labels.join("")}</g>`;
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

/** Компактный вид — строка без кружка с инициалами: имя и должность. */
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
  const nameX = 14;
  if (photo) {
    const href = escapeXml(photo);
    parts.push(
      `<defs><clipPath id="${escapeXml(clip)}"><circle cx="24" cy="${n(card.height / 2)}" r="11"/></clipPath></defs>`,
      `<image href="${href}" xlink:href="${href}" x="13" y="${n((card.height - 22) / 2)}" width="22" height="22" preserveAspectRatio="xMidYMid slice" clip-path="url(#${escapeXml(clip)})"/>`,
    );
  }
  parts.push(`<text class="name" x="${photo ? 42 : nameX}" y="15">${escapeXml(card.person.name)}</text>`);
  if (card.person.title) {
    parts.push(`<text class="title" x="${photo ? 42 : nameX}" y="30">${escapeXml(card.person.title)}</text>`);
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
    `<text class="comms-title" x="0" y="14" font-size="14" font-weight="700" fill="${theme.ink}">${escapeXml(block.title)}</text>`,
  );
  let y = 24;
  for (const group of block.groups) {
    const { table } = group;
    out.push(
      `<text class="comms-caption" x="0" y="${n(y + 13)}" font-size="11" font-weight="650" fill="${theme.ink}">${escapeXml(group.caption)}</text>`,
    );
    y += 20;
    out.push(
      `<rect x="0" y="${n(y)}" width="${n(table.width)}" height="${n(table.height)}" rx="8" fill="${theme.cardFill}" stroke="${theme.cardStroke}" stroke-width="1"/>`,
    );
    out.push(
      `<rect x="1" y="${n(y + 1)}" width="${n(Math.max(0, table.width - 2))}" height="${n(table.headerHeight)}" rx="7" fill="${theme.commsHead}"/>`,
    );
    out.push(
      `<rect x="1" y="${n(y + table.headerHeight / 2)}" width="${n(Math.max(0, table.width - 2))}" height="${n(table.headerHeight / 2 + 1)}" fill="${theme.commsHead}"/>`,
    );
    let x = 0;
    table.headers.forEach((header, index) => {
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
      `<line x1="1" y1="${n(rowY)}" x2="${n(table.width - 1)}" y2="${n(rowY)}" stroke="${theme.selection}" stroke-width="1.5"/>`,
    );
    table.rows.forEach((row, rowIndex) => {
      if (rowIndex % 2 === 1) {
        out.push(
          `<rect x="1" y="${n(rowY)}" width="${n(Math.max(0, table.width - 2))}" height="${n(table.rowHeights[rowIndex])}" fill="${theme.ink}" fill-opacity="0.045"/>`,
        );
      }
      const cells = [[row.name], row.manager, row.contacts, row.links];
      let cellX = 0;
      cells.forEach((lines, index) => {
        lines.forEach((line, lineIndex) => {
          const weight = index === 0 ? ` font-weight="650"` : "";
          out.push(
            `<text x="${n(cellX + table.pads[index])}" y="${n(rowY + COMMS_PAD_Y + 11 + lineIndex * COMMS_LINE)}" font-size="${COMMS_FONT}" fill="${theme.ink}"${weight}>${escapeXml(line)}</text>`,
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

/** Границы карты с учётом легенды и таблицы в мировых координатах. */
function contentBounds(
  doc: PowerMapDoc,
  layout: LayoutResult,
  legend: ScoreLegendBox | null,
  comms: CommsBlock | null,
  padding: number,
): { x: number; y: number; width: number; height: number } {
  const origin = layout.origin ?? { x: 0, y: 0 };
  let minX = origin.x;
  let minY = origin.y;
  let maxX = origin.x + layout.width;
  let maxY = origin.y + layout.height;
  if (legend) {
    const at = legendPosition(doc, layout);
    minX = Math.min(minX, at.x);
    minY = Math.min(minY, at.y);
    maxX = Math.max(maxX, at.x + legend.width);
    maxY = Math.max(maxY, at.y + legend.height);
  }
  if (comms) {
    const at = commsPosition(doc, layout, legend);
    minX = Math.min(minX, at.x);
    minY = Math.min(minY, at.y);
    maxX = Math.max(maxX, at.x + comms.width);
    maxY = Math.max(maxY, at.y + comms.height);
  }
  return {
    x: minX - padding,
    y: minY - padding,
    width: maxX - minX + padding * 2,
    height: maxY - minY + padding * 2,
  };
}

/** Ширина и высота SVG-экспорта: те же числа, что попадут в атрибуты корневого svg. */
export function measureExportSize(
  doc: PowerMapDoc,
  layout: LayoutResult,
  options: RenderOptions = {},
): { width: number; height: number } {
  const padding = options.padding ?? 0;
  const legend = options.legend === true ? measureScoreLegend(doc) : null;
  const comms = buildComms(doc, layout);
  const bounds = contentBounds(doc, layout, legend, comms, padding);
  return { width: Number(n(bounds.width)), height: Number(n(bounds.height)) };
}

export function renderParts(
  doc: PowerMapDoc,
  layout: LayoutResult,
  options: RenderOptions = {},
): SvgParts {
  const theme = options.theme ?? THEMES.light;
  const selection = options.selection;
  const padding = options.padding ?? 0;
  const legend = options.legend === true ? measureScoreLegend(doc) : null;
  const comms = buildComms(doc, layout);
  const bounds = contentBounds(doc, layout, legend, comms, padding);
  return {
    defs: renderDefs(),
    style: renderStyle(theme),
    background:
      options.background === false
        ? ""
        : renderBackground(theme, bounds.x, bounds.y, bounds.width, bounds.height),
    frames: renderFrames(layout, theme, selection),
    edges: renderEdges(doc, layout, theme, selection),
    cards: renderCards(doc, layout, theme, selection, options.view ?? "full"),
    edgeLabels: renderEdgeLabels(layout),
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
  const legend = options.legend === true ? measureScoreLegend(doc) : null;
  const parts = renderParts(doc, layout, options);
  const comms = buildComms(doc, layout);
  const bounds = contentBounds(doc, layout, legend, comms, padding);
  const legendAt = legend ? legendPosition(doc, layout) : null;
  const tableAt = comms ? commsPosition(doc, layout, legend) : null;
  const table =
    parts.comms && tableAt
      ? `<g transform="translate(${n(tableAt.x)} ${n(tableAt.y)})">${parts.comms}</g>`
      : "";
  const legendSvg =
    legend && legendAt
      ? renderScoreLegendSvg(legend, legendAt.x, legendAt.y, theme.ink, theme.surface)
      : "";
  const content = [
    parts.frames,
    parts.edges,
    parts.cards,
    parts.edgeLabels,
    parts.frameLabels,
    table,
    legendSvg,
  ].join("");
  const viewBox = `${n(bounds.x)} ${n(bounds.y)} ${n(bounds.width)} ${n(bounds.height)}`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(bounds.width)}" height="${n(bounds.height)}" viewBox="${viewBox}" data-theme="${theme.name}">`,
    parts.defs,
    parts.style,
    parts.background,
    content,
    "</svg>",
  ].join("");
}

