/** Типы превью таблицы для импорта Excel/CSV (BL-102). */

/** Значение ячейки после нормализации: всегда строка (пустая = пустая ячейка). */
export type CellText = string;

/** Прямоугольная таблица: rows[r][c]. */
export type SheetGrid = CellText[][];

export interface SheetInfo {
  name: string;
  /** Число непустых строк (хвост обрезан). */
  rowCount: number;
  /** Ширина по самой широкой строке. */
  colCount: number;
}

export interface WorkbookData {
  /** Имя файла без пути. */
  fileName: string;
  /** Источник: xlsx или csv. */
  kind: "xlsx" | "csv";
  sheets: { name: string; rows: SheetGrid }[];
}

/** Диапазон в индексах 0-based, включительно. */
export interface SheetRange {
  startRow: number;
  endRow: number;
  startCol: number;
  endCol: number;
}

export interface SheetPreview {
  sheetName: string;
  /** Исходный A1-текст диапазона (пусто = весь лист). */
  rangeText: string;
  range: SheetRange;
  /** Срез для UI (может быть усечён по PREVIEW_MAX_ROWS). */
  rows: SheetGrid;
  /** Полное число строк в срезе до усечения превью. */
  totalRows: number;
  /** Полное число колонок в срезе. */
  totalCols: number;
  truncated: boolean;
}

export const PREVIEW_MAX_ROWS = 40;
