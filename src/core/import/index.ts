/** Импорт таблиц Excel/CSV (M3 / BL-102…103). */
export { parseCsv, parseCsvLine } from "./csv";
export {
  FIELD_OPTIONS,
  TEMPLATE_FIELDS,
  normalizeHeader,
  parseAction,
  parseAttitude,
  parseGender,
  parseInfluence,
  parseRole,
  matchPropertyColumn,
  propertyFieldOptions,
  suggestField,
  suggestMapping,
  type FieldOption,
  type MappingTarget,
  type TemplateField,
} from "./fields";
export {
  buildDocFromMapping,
  importSheetToDoc,
  indexByField,
  mapSheetRows,
  type ApplyImportOptions,
  type ImportIssue,
  type MappedPersonRow,
  type MappingResult,
} from "./mapping";
export {
  SANITIZE_MAX_DEFAULT,
  SANITIZE_MAX_ID,
  SANITIZE_MAX_NAME,
  sanitizeId,
  sanitizeName,
  sanitizePlainText,
} from "./sanitize";
export {
  IMPORT_STRATEGIES,
  applyImportStrategy,
  normalizePersonName,
  previewImport,
  type ImportDiff,
  type ImportStrategy,
  type PersonDiff,
} from "./strategy";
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
