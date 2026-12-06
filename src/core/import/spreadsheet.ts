/**
 * Чтение книги Excel/CSV и превью листа с диапазоном (BL-102).
 * DOM не трогаем: на вход — File / ArrayBuffer / Uint8Array / текст.
 */
import readXlsxFile from "read-excel-file/universal";
import { parseCsv } from "./csv";
import { parseA1Range, sliceGrid } from "./range";
import {
  PREVIEW_MAX_ROWS,
  type SheetGrid,
  type SheetInfo,
  type SheetPreview,
  type WorkbookData,
} from "./types";

export type SpreadsheetInput = File | Blob | ArrayBuffer | Uint8Array;

function cellToText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (value instanceof Date) {
    // ISO-дата без времени, если полночь UTC; иначе локальная ISO.
    if (
      value.getUTCHours() === 0 &&
      value.getUTCMinutes() === 0 &&
      value.getUTCSeconds() === 0 &&
      value.getUTCMilliseconds() === 0
    ) {
      return value.toISOString().slice(0, 10);
    }
    return value.toISOString();
  }
  return String(value);
}

/** Сырые строки read-excel-file → SheetGrid. */
export function normalizeSheetRows(data: unknown[][]): SheetGrid {
  return data.map((row) => {
    const list = Array.isArray(row) ? row : [];
    return list.map((cell) => cellToText(cell));
  });
}

function fileNameOf(input: SpreadsheetInput, fallback: string): string {
  if (typeof File !== "undefined" && input instanceof File) return input.name;
  return fallback;
}

function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

function isCsvName(name: string): boolean {
  const ext = extOf(name);
  return ext === "csv" || ext === "tsv" || ext === "txt";
}

async function readAsText(input: SpreadsheetInput): Promise<string> {
  if (typeof input === "string") return input;
  if (typeof File !== "undefined" && input instanceof File) return input.text();
  if (typeof Blob !== "undefined" && input instanceof Blob) return input.text();
  const bytes =
    input instanceof ArrayBuffer
      ? new Uint8Array(input)
      : input instanceof Uint8Array
        ? input
        : null;
  if (!bytes) throw new Error("Не удалось прочитать файл как текст");
  return new TextDecoder("utf-8").decode(bytes);
}

async function readAsBuffer(input: SpreadsheetInput): Promise<ArrayBuffer | Uint8Array | File | Blob> {
  if (typeof File !== "undefined" && input instanceof File) return input;
  if (typeof Blob !== "undefined" && input instanceof Blob) return input;
  if (input instanceof ArrayBuffer || input instanceof Uint8Array) return input;
  throw new Error("Неверный вход для xlsx");
}

/** Собрать WorkbookData из уже разобранных листов (тесты / BL-103). */
export function workbookFromSheets(
  fileName: string,
  sheets: { name: string; rows: SheetGrid }[],
  kind: WorkbookData["kind"] = "xlsx",
): WorkbookData {
  return { fileName, kind, sheets };
}

export function listSheetInfo(book: WorkbookData): SheetInfo[] {
  return book.sheets.map((s) => {
    let colCount = 0;
    for (const row of s.rows) colCount = Math.max(colCount, row.length);
    return { name: s.name, rowCount: s.rows.length, colCount };
  });
}

export function getSheetRows(book: WorkbookData, sheetName: string): SheetGrid {
  const found = book.sheets.find((s) => s.name === sheetName);
  if (!found) throw new Error(`Лист «${sheetName}» не найден`);
  return found.rows;
}

/**
 * Превью выбранного листа и A1-диапазона.
 * `rangeText` пустой → весь лист; при ошибке диапазона бросает Error.
 */
export function buildSheetPreview(
  book: WorkbookData,
  sheetName: string,
  rangeText = "",
  maxRows = PREVIEW_MAX_ROWS,
): SheetPreview {
  const grid = getSheetRows(book, sheetName);
  const range = parseA1Range(rangeText, grid);
  const sliced = sliceGrid(grid, range);
  const totalRows = sliced.length;
  const totalCols = sliced.reduce((m, r) => Math.max(m, r.length), 0);
  const truncated = totalRows > maxRows;
  return {
    sheetName,
    rangeText: rangeText.trim(),
    range,
    rows: truncated ? sliced.slice(0, maxRows) : sliced,
    totalRows,
    totalCols,
    truncated,
  };
}

/** Прочитать CSV-текст как однолистовую книгу. */
export function loadCsvWorkbook(text: string, fileName = "data.csv"): WorkbookData {
  const rows = parseCsv(text);
  return workbookFromSheets(fileName, [{ name: "CSV", rows }], "csv");
}

/** Прочитать .xlsx / .csv / .tsv из File/Blob/буфера. */
export async function loadWorkbook(
  input: SpreadsheetInput,
  fileName = "book.xlsx",
): Promise<WorkbookData> {
  const name = fileNameOf(input, fileName);
  if (isCsvName(name)) {
    const text = await readAsText(input);
    return loadCsvWorkbook(text, name);
  }
  const source = await readAsBuffer(input);
  const sheets = await readXlsxFile(source);
  if (!sheets.length) throw new Error("В книге нет листов");
  return workbookFromSheets(
    name,
    sheets.map((s) => ({
      name: s.sheet || "Sheet1",
      rows: normalizeSheetRows(s.data as unknown[][]),
    })),
    "xlsx",
  );
}
