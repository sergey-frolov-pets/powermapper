/**
 * A1-диапазоны и срез таблицы (BL-102).
 * Поддерживает: `A1`, `A1:D10`, `B:D` (колонки), `2:5` (строки), пустая строка = весь лист.
 */
import type { SheetGrid, SheetRange } from "./types";

const COL_RE = /^[A-Za-z]+$/;
const CELL_RE = /^([A-Za-z]+)(\d+)$/;
const ROW_RE = /^\d+$/;

/** A → 0, Z → 25, AA → 26. */
export function colLettersToIndex(letters: string): number {
  const s = letters.toUpperCase();
  let n = 0;
  for (let i = 0; i < s.length; i += 1) {
    const code = s.charCodeAt(i);
    if (code < 65 || code > 90) throw new Error(`Неверная колонка «${letters}»`);
    n = n * 26 + (code - 64);
  }
  return n - 1;
}

/** 0 → A, 25 → Z, 26 → AA. */
export function indexToColLetters(index: number): string {
  if (!Number.isFinite(index) || index < 0) throw new Error("Индекс колонки < 0");
  let n = Math.floor(index) + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function gridBounds(rows: SheetGrid): { rowCount: number; colCount: number } {
  const rowCount = rows.length;
  let colCount = 0;
  for (const row of rows) colCount = Math.max(colCount, row.length);
  return { rowCount, colCount };
}

function parseCorner(
  token: string,
): { col?: number; row?: number } {
  const t = token.trim();
  if (!t) throw new Error("Пустой угол диапазона");
  const cell = CELL_RE.exec(t);
  if (cell) {
    return { col: colLettersToIndex(cell[1]), row: Number(cell[2]) - 1 };
  }
  if (COL_RE.test(t)) return { col: colLettersToIndex(t) };
  if (ROW_RE.test(t)) {
    const row = Number(t) - 1;
    if (row < 0) throw new Error(`Строка «${t}» вне диапазона`);
    return { row };
  }
  throw new Error(`Неверный фрагмент диапазона «${token}»`);
}

/**
 * Разбор A1-диапазона относительно размеров листа.
 * Пустой `text` → весь лист (или пустой диапазон, если лист пуст).
 */
export function parseA1Range(text: string, rows: SheetGrid): SheetRange {
  const { rowCount, colCount } = gridBounds(rows);
  const empty: SheetRange = {
    startRow: 0,
    endRow: Math.max(0, rowCount - 1),
    startCol: 0,
    endCol: Math.max(0, colCount - 1),
  };
  if (rowCount === 0 || colCount === 0) {
    return { startRow: 0, endRow: -1, startCol: 0, endCol: -1 };
  }
  const raw = text.trim();
  if (!raw) return empty;

  const parts = raw.split(":");
  if (parts.length > 2) throw new Error(`Слишком много «:» в «${text}»`);

  const a = parseCorner(parts[0]);
  const b = parts.length === 2 ? parseCorner(parts[1]) : { ...a };

  const startRow = a.row ?? 0;
  const endRow = b.row ?? rowCount - 1;
  const startCol = a.col ?? 0;
  const endCol = b.col ?? colCount - 1;

  const range: SheetRange = {
    startRow: Math.min(startRow, endRow),
    endRow: Math.max(startRow, endRow),
    startCol: Math.min(startCol, endCol),
    endCol: Math.max(startCol, endCol),
  };

  if (range.startRow >= rowCount || range.startCol >= colCount) {
    throw new Error(`Диапазон «${text}» вне листа (${rowCount}×${colCount})`);
  }
  range.endRow = Math.min(range.endRow, rowCount - 1);
  range.endCol = Math.min(range.endCol, colCount - 1);
  return range;
}

/** Вырезать прямоугольник; недостающие ячейки → "". */
export function sliceGrid(rows: SheetGrid, range: SheetRange): SheetGrid {
  if (range.endRow < range.startRow || range.endCol < range.startCol) return [];
  const out: SheetGrid = [];
  for (let r = range.startRow; r <= range.endRow; r += 1) {
    const src = rows[r] ?? [];
    const line: string[] = [];
    for (let c = range.startCol; c <= range.endCol; c += 1) {
      line.push(src[c] ?? "");
    }
    out.push(line);
  }
  return out;
}

export function formatA1Range(range: SheetRange): string {
  if (range.endRow < range.startRow || range.endCol < range.startCol) return "";
  const a = `${indexToColLetters(range.startCol)}${range.startRow + 1}`;
  const b = `${indexToColLetters(range.endCol)}${range.endRow + 1}`;
  return a === b ? a : `${a}:${b}`;
}
