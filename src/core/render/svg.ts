/**
 * Рендер карты в SVG-строку без DOM: экспорт, печать и golden-тесты слоёв.
 *
 * Источник геометрии — `core/layout`, цвета — `core/theme`. Никаких CSS-переменных:
 * все значения подставляются атрибутами, поэтому строка самодостаточна (можно
 * сохранить в файл и открыть в браузере отдельно от приложения).
 */

import { reportEdges, type LayoutResult, type PlacedCard } from "@/core/layout/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import { emptySelection, type Selection } from "@/core/selection";
import { THEMES, type Theme } from "@/core/theme";
import { buildComms, COMMS_FONT, COMMS_GAP, COMMS_HEADERS, COMMS_LINE, COMMS_PAD_Y, type CommsBlock } from "@/core/render/comms";

export interface RenderOptions {
  theme?: Theme;
  selection?: Selection;
  /** Отступ вокруг карты, px. */
  padding?: number;
  /** Рисовать фон холста (для печати и скриншотов). */
  background?: boolean;
  /** Показывать рёбра-«невидимки» попадания — только для отладки. */
  includeHitAreas?: boolean;
}

export interface SvgParts {
  defs: string;
  style: string;
  background: string;
  frames: string;
  edges: string;
  cards: string;
  /** Таблица коммуникаций; пустая строка, если `comms` выключен. */
  comms: string;
}

const FONT_STACK = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";

/** Округление до одного знака: строки стабильны между прогонами и машинами. */
function n(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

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
      `<text class="frame-label" x="${n(f.x + 12)}" y="${n(f.y - 6)}" fill="${f.stroke}">${escapeXml(f.label)}</text>`,
      "</g>",
    ].join("");
  });
  return `<g class="frames">${parts.join("")}</g>`;
}

export function renderEdges(
  doc: PowerMapDoc,
  layout: LayoutResult,
  theme: Theme,
  selection?: Selection,
): string {
  const chosen = selection ?? emptySelection();
  const reports = reportEdges(doc, layout).map((e) => {
    const selected = chosen.edges.includes(e.id);
    const stroke = selected ? theme.selection : theme.edge;
    const width = selected ? 2.4 : 1.3;
    return `<path class="report${selected ? " selected" : ""}" data-id="${escapeXml(e.id)}" d="${e.d}" fill="none" stroke="${stroke}" stroke-width="${n(width)}" marker-end="url(#pm-arrow)"/>`;
  });
  const influences = layout.influences.map((p) => {
    const selected = chosen.edges.includes(p.id);
    const stroke = selected ? theme.selection : p.color;
    const width = selected ? 2.4 : 1.4;
    const dash = p.dashed ? ' stroke-dasharray="6 4"' : "";
    const label = p.relation.label
      ? `<text class="edge-label" x="${n(p.mid.x)}" y="${n(p.mid.y)}" text-anchor="middle" fill="${p.color}">${escapeXml(p.relation.label)}</text>`
      : "";
    return [
      `<g class="influence${selected ? " selected" : ""}" data-id="${escapeXml(p.id)}">`,
      `<path d="${p.d}" fill="none" stroke="${stroke}" stroke-width="${n(width)}"${dash} marker-end="url(#pm-arrow)"/>`,
      label,
      "</g>",
    ].join("");
  });
  return `<g class="edges">${reports.join("")}${influences.join("")}</g>`;
}

export function renderCard(card: PlacedCard, theme: Theme, selected = false): string {
  const accent = card.person.attitude ? theme.attitude[card.person.attitude] : undefined;
  const stroke = selected ? theme.selection : accent ?? theme.cardStroke;
  const strokeWidth = selected ? 2 : 1.2;
  const parts = [
    `<g class="card${selected ? " selected" : ""}" data-id="${escapeXml(card.id)}" transform="translate(${n(card.x)} ${n(card.y)})">`,
    `<rect class="body" width="${n(card.width)}" height="${n(card.height)}" rx="10" fill="${theme.cardFill}" stroke="${stroke}" stroke-width="${n(strokeWidth)}"/>`,
  ];
  if (accent) {
    parts.push(
      `<rect x="0" y="6" width="3" height="${n(card.height - 12)}" rx="1.5" fill="${accent}"/>`,
    );
  }
  parts.push(
    `<rect class="avatar" x="12" y="${n((card.height - 28) / 2)}" width="28" height="28" rx="14" fill="${theme.avatarFill}"/>`,
    `<text class="initials" x="26" y="${n(card.height / 2 + 4)}" text-anchor="middle">${escapeXml(initials(card.person.name))}</text>`,
    `<text class="name" x="50" y="23">${escapeXml(card.person.name)}</text>`,
  );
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

export function renderCards(layout: LayoutResult, theme: Theme, selection?: Selection): string {
  const chosen = selection ?? emptySelection();
  const cards = layout.cards.map((c) => renderCard(c, theme, chosen.cards.includes(c.id)));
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
    cards: renderCards(layout, theme, selection),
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
  const width = Math.max(layout.width, comms?.width ?? 0) + padding * 2;
  const height = layout.height + (comms ? COMMS_GAP + comms.height : 0) + padding * 2;
  const table = parts.comms
    ? `<g transform="translate(0 ${n(origin.y + layout.height + COMMS_GAP)})">${parts.comms}</g>`
    : "";
  const content = [parts.frames, parts.edges, parts.cards, table].join("");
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

