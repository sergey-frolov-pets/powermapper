/** Импорт таблиц Excel/CSV (M3 / BL-102). */
export { parseCsv, parseCsvLine } from "./csv";
export {
  colLettersToIndex,
  formatA1Range,
  indexToColLetters,
  parseA1Range,
  sliceGrid,
} from "./range";
export {
  buildSheetPreview,
  getSheetRows,
  listSheetInfo,
  loadCsvWorkbook,
  loadWorkbook,
  normalizeSheetRows,
  workbookFromSheets,
  type SpreadsheetInput,
} from "./spreadsheet";
export {
  PREVIEW_MAX_ROWS,
  type CellText,
  type SheetGrid,
  type SheetInfo,
  type SheetPreview,
  type SheetRange,
  type WorkbookData,
} from "./types";
