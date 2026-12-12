/**
 * Геометрия карточки в двух видах.
 *
 * `full` — вид движка code2graph: аватар сверху, имя, должность, ряд чипов
 * role/influence/action/attitude и полоса counterpart. `compact` — прежняя
 * компактная строка powermapper. Числа `full` совпадают с движком, чтобы
 * карта выглядела как в code2graph.
 */
import type { Person } from "@/core/model/doc";
import { DEFAULT_STRIP, stripChip, type Strip, type StripChipView } from "@/core/model/strip";
import { textWidth } from "./text";

export type CardView = "full" | "compact";

export const CARD_VIEWS: readonly CardView[] = ["full", "compact"];
export const CARD_VIEW_LABELS: Record<CardView, string> = {
  full: "Полная",
  compact: "Компактная",
};

/* ── compact (прежний вид) ─────────────────────────────────────────────── */

export const CARD_MIN_W = 184;
export const CARD_MAX_W = 340;
export const CARD_PAD_X = 14;
export const CARD_PAD_Y = 10;
export const NAME_FONT = 14;
export const TITLE_FONT = 12;
export const AVATAR = 40;

/* ── full (как в code2graph) ───────────────────────────────────────────── */

export const AVATAR_SIZE = 48;
/** Ниже этого размера аватар не рисуется (avatar=off). */
export const AVATAR_MIN_SIZE = 24;
export const FULL_NAME_FONT = 12;
export const FULL_TITLE_FONT = 10;
export const FULL_CHIP_FONT = 10;
export const FULL_LINE = 16;
export const FULL_PAD_X = 10;
export const FULL_PAD_Y = 8;
export const FULL_GAP = 8;
export const CHIP_H = 16;
export const COUNTER_H = 16;
/** Шаг строк в поле counterpart. */
export const COUNTER_LINE = 12;
export const COUNTER_PAD = 4;
export const FULL_MIN_W = 120;
export const EMPTY_CHIP = "#f6f8fa";
export const CHIP_STROKE = "#d0d7de";
export const COUNTER_FILL = "#ddd6fe";
/** Минимальная ширина одного чипа. */
const CHIP_MIN = 22;

export interface CardChip {
  code: string;
  label: string;
  color: string;
}

/** Чипы карточки по секциям полосы: по умолчанию роль, влияние, действие, отношение. */
export function personChips(person: Person, strip: Strip = DEFAULT_STRIP): Array<StripChipView | null> {
  return strip.sections.map((section) => stripChip(person, section));
}

/** Минимальная ширина чипа по тексту кода/числа: ряд не сжимается меньше. */
export function chipMinWidths(person: Person, strip: Strip = DEFAULT_STRIP): number[] {
  return strip.sections.map((section) => {
    const chip = stripChip(person, section);
    const code = chip?.code ?? "";
    // Короткие коды живут в прежних 22 px: вид code2graph не должен поехать.
    if (code.length <= 2) return CHIP_MIN;
    return Math.max(CHIP_MIN, Math.round(textWidth(code, FULL_CHIP_FONT)) + 12);
  });
}

export interface ChipBox {
  x: number;
  w: number;
  chip: StripChipView | null;
}

/**
 * Раскладка чипов в ряду: минимальные ширины плюс поровну свободное место.
 * Одна функция на SVG-экспорт и экран, иначе они расходятся на пиксель.
 */
export function chipBoxes(person: Person, strip: Strip = DEFAULT_STRIP, inner = 0): ChipBox[] {
  const widths = chipMinWidths(person, strip);
  if (widths.length === 0) return [];
  const total = widths.reduce((sum, w) => sum + w, 0);
  const extra = Math.max(0, inner - total) / widths.length;
  let x = 0;
  return widths.map((w, index) => {
    const width = w + extra;
    const box: ChipBox = { x, w: width, chip: stripChip(person, strip.sections[index]!) };
    x += width;
    return box;
  });
}

/** Полоса визави включена в документе. */
export function counterpartOn(strip: Strip = DEFAULT_STRIP): boolean {
  return strip.counterpart !== false;
}

/** Аватар включён: `avatar` не задан или true. */
export function avatarVisible(person: Person): boolean {
  return person.avatar !== false;
}

export function avatarSize(person: Person): number {
  return avatarVisible(person) ? AVATAR_SIZE : 0;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

/** Тёмный или светлый текст поверх заливки — для чипов и полосы counterpart. */
export function contrastInk(fill: string): string {
  const hex = fill.replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? "#1f2328" : "#ffffff";
}

/** Явный перенос строки в подписи: `\n` из исходника или `<br>`. */
const TITLE_BREAK = /<br\s*\/?>|\\n|\r?\n/gi;

export function splitTitleLines(title: string | undefined): string[] {
  const src = String(title ?? "").trim();
  if (!src) return [];
  const parts = src.split(TITLE_BREAK).map((line) => line.trim()).filter(Boolean);
  return parts.length > 0 ? parts : [src];
}

/** Разделитель групп counterpart: явный перенос. */
const COUNTER_BREAK = /<br\s*\/?>|\\n|\r?\n/gi;

interface CounterChunk {
  text: string;
  sep: "," | ";" | "";
}

/**
 * Имена counterpart по строкам исходника: явные переносы делят текст на группы,
 * внутри группы имена разделены запятой или точкой с запятой.
 */
function counterpartGroups(raw: string | undefined): CounterChunk[][] {
  const src = String(raw ?? "").trim();
  if (!src || src === "-") return [];
  const groups: CounterChunk[][] = [];
  const seen = new Set<string>();
  for (const block of src.split(COUNTER_BREAK)) {
    const chunks: CounterChunk[] = [];
    const parts = block.split(/([,;])/);
    for (let index = 0; index < parts.length; index += 2) {
      const text = (parts[index] ?? "").trim();
      const sep = (parts[index + 1] ?? "").trim();
      if (!text) continue;
      const key = text.toLowerCase();
      if (key === "-" || key === "—" || seen.has(key)) continue;
      seen.add(key);
      chunks.push({ text, sep: sep === ";" ? ";" : sep === "," ? "," : "" });
    }
    if (chunks.length > 0) groups.push(chunks);
  }
  return groups;
}

export function counterpartNames(raw: string | undefined): string[] {
  return counterpartGroups(raw).flatMap((group) => group.map((chunk) => chunk.text));
}

/**
 * Строки поля counterpart. Явный перенос начинает новую строку, внутри группы
 * имена пакуются, пока влезают; иначе имя уезжает на следующую строку.
 */
export function counterpartLines(raw: string | undefined, maxWidth: number): string[] {
  const groups = counterpartGroups(raw);
  if (groups.length === 0) return ["-"];
  const limit = Math.max(24, maxWidth);
  const lines: string[] = [];
  for (const group of groups) {
    let line = "";
    for (let index = 0; index < group.length; index += 1) {
      const item = group[index];
      const sep = index > 0 ? group[index - 1].sep || "," : "";
      const piece = sep ? `${sep} ${item.text}` : item.text;
      const candidate = line + piece;
      if (!line || textWidth(candidate, FULL_TITLE_FONT) <= limit) {
        line = candidate;
        continue;
      }
      lines.push(line.replace(/[,;]\s*$/, ""));
      line = item.text;
    }
    if (line) lines.push(line.replace(/[,;]\s*$/, ""));
  }
  return lines.length > 0 ? lines : ["-"];
}

export interface CardMeasure {
  width: number;
  height: number;
  /** Строки текста карточки (имя и должность) — как в компактном виде. */
  lines: string[];
  titleLines: string[];
  /** Высота полосы counterpart у этой карточки. */
  band: number;
  /** Сторона аватара, 0 — скрыт. */
  slot: number;
}

/** Ширина верхней части карточки (без полосы counterpart). */
function fullBase(
  person: Person,
  slot: number,
  strip: Strip = DEFAULT_STRIP,
): Omit<CardMeasure, "band"> {
  const titleLines = splitTitleLines(person.title);
  const names = counterpartOn(strip) ? counterpartNames(person.counterpart) : [];
  const counterW =
    (names.length > 0
      ? names.reduce((max, name) => Math.max(max, textWidth(name, FULL_TITLE_FONT)), 0)
      : textWidth("-", FULL_TITLE_FONT)) +
    COUNTER_PAD * 2;
  const chipW = chipMinWidths(person, strip).reduce((sum, w) => sum + w, 0);
  const textW = Math.max(
    textWidth(person.name || person.id, FULL_NAME_FONT, "bold"),
    ...titleLines.map((line) => textWidth(line, FULL_TITLE_FONT)),
    chipW,
    ...(counterpartOn(strip) ? [counterW] : []),
  );
  const width = Math.max(FULL_MIN_W, textW + FULL_PAD_X * 2, slot + FULL_PAD_X * 2);
  let height = FULL_PAD_Y;
  if (slot > 0) height += slot + FULL_GAP;
  height += FULL_LINE;
  height += titleLines.length * FULL_LINE;
  if (strip.sections.length > 0) height += FULL_GAP + CHIP_H;
  return {
    width,
    height,
    lines: [person.name || person.id, ...titleLines],
    titleLines,
    slot,
  };
}

/**
 * Габариты карточки. `minBand` — выравнивание полосы counterpart по самому
 * высокому полю в ряду (второй проход раскладки, как в code2graph).
 */
export function measureCard(
  person: Person,
  view: CardView = "full",
  minBand = 0,
  strip: Strip = DEFAULT_STRIP,
): CardMeasure {
  if (view === "compact") {
    const name = person.name || person.id;
    const title = person.title ?? "";
    const lines = title ? [name, title] : [name];
    const textW = Math.max(textWidth(name, NAME_FONT, "bold"), textWidth(title, TITLE_FONT));
    const width = Math.min(CARD_MAX_W, Math.max(CARD_MIN_W, textW + CARD_PAD_X * 2));
    const height = CARD_PAD_Y + (title ? NAME_FONT + 2 + TITLE_FONT : NAME_FONT) + CARD_PAD_Y / 2;
    return { width, height, lines, titleLines: title ? [title] : [], band: 0, slot: 0 };
  }
  const base = fullBase(person, avatarSize(person), strip);
  if (!counterpartOn(strip)) return { ...base, band: 0, height: base.height + FULL_PAD_Y };
  const inner = base.width - FULL_PAD_X * 2 - COUNTER_PAD * 2;
  const own = COUNTER_H + Math.max(0, counterpartLines(person.counterpart, inner).length - 1) * COUNTER_LINE;
  const band = Math.max(own, minBand);
  return { ...base, band, height: base.height + band + FULL_PAD_Y };
}

/** Высота карточки без полосы counterpart — нужна рендеру, чтобы найти band. */
export function fullBaseHeight(person: Person, strip: Strip = DEFAULT_STRIP): number {
  return fullBase(person, avatarSize(person), strip).height;
}
