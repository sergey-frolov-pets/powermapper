/**
 * Минимальная книга xlsx (один лист, inline-строки, store-ZIP).
 * CRC обязателен: Excel не открывает архив с нулевой контрольной суммой.
 */

/** Ячейка с заливкой и выравниванием. Строка без оформления остаётся `string`. */
export interface XlsxCell {
  text: string;
  /** Заливка `#rrggbb`. */
  fill?: string;
  /** Цвет текста `#rrggbb`. Пусто — цвет темы Excel. */
  color?: string;
  bold?: boolean;
  /** Кегль. Пусто — 11. */
  size?: number;
  align?: "left" | "center";
  valign?: "top" | "center";
  /** Рамка. Пусто — с рамкой, как у обычной ячейки таблицы. */
  border?: boolean;
}

export type XlsxValue = string | XlsxCell;

export interface XlsxSheet {
  name: string;
  rows: XlsxValue[][];
  /** Номера строк (с 1), которые рисуются жирным. */
  boldRows?: number[];
  /** Объединения вида `A1:G1`. */
  merges?: string[];
  /** Высота строки в пунктах, номер с 1. */
  rowHeights?: Record<number, number>;
  /** Строки (с 1), чей текст растянут и не должен раздувать колонки. */
  spanRows?: number[];
  /** Минимальная ширина колонки (в символах Excel), индекс с 0. */
  colMin?: Record<number, number>;
}

export function xlsxText(value: XlsxValue | undefined): string {
  if (!value) return "";
  return typeof value === "string" ? value : value.text;
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) c = CRC_TABLE[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function xmlText(value: string): string {
  let clean = "";
  for (const char of value) {
    const code = char.charCodeAt(0);
    const control = code < 32 && code !== 9 && code !== 10 && code !== 13;
    if (!control) clean += char;
  }
  return clean.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function colName(index: number): string {
  let n = index + 1;
  let name = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

interface CellStyle {
  bold: boolean;
  size: number;
  /** RRGGBB без альфы. Пусто — цвет по умолчанию. */
  fontRgb: string;
  fillRgb: string;
  align: "left" | "center";
  valign: "top" | "center";
  border: boolean;
}

const PLAIN: CellStyle = {
  bold: false,
  size: 11,
  fontRgb: "",
  fillRgb: "",
  align: "left",
  valign: "top",
  border: true,
};

const BOLD: CellStyle = { ...PLAIN, bold: true };

function rgbOf(hex: string | undefined): string {
  if (!hex) return "";
  const raw = hex.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(raw)) return raw.split("").map((c) => c + c).join("").toUpperCase();
  if (/^[0-9a-f]{6}$/i.test(raw)) return raw.toUpperCase();
  return "";
}

function styleKey(style: CellStyle): string {
  return [style.bold, style.size, style.fontRgb, style.fillRgb, style.align, style.valign, style.border].join("|");
}

function styleFromCell(cell: XlsxCell): CellStyle {
  return {
    bold: cell.bold === true,
    size: cell.size && cell.size > 0 ? cell.size : 11,
    fontRgb: rgbOf(cell.color),
    fillRgb: rgbOf(cell.fill),
    align: cell.align ?? "left",
    valign: cell.valign ?? (cell.fill ? "center" : "top"),
    border: cell.border !== false,
  };
}

function stylesOf(sheet: XlsxSheet): { styles: CellStyle[]; index: number[][] } {
  const styles: CellStyle[] = [PLAIN, BOLD];
  const known = new Map<string, number>(styles.map((style, index) => [styleKey(style), index]));
  const boldRows = new Set(sheet.boldRows ?? []);
  const index = sheet.rows.map((row, rowIndex) =>
    row.map((value) => {
      const style = typeof value === "string"
        ? (boldRows.has(rowIndex + 1) ? BOLD : PLAIN)
        : styleFromCell(value);
      const key = styleKey(style);
      const found = known.get(key);
      if (found !== undefined) return found;
      const next = styles.length;
      styles.push(style);
      known.set(key, next);
      return next;
    }),
  );
  return { styles, index };
}

function stylesXml(styles: CellStyle[]): string {
  const fonts: { bold: boolean; size: number; rgb: string }[] = [];
  const fontId = (style: CellStyle): number => {
    const hit = fonts.findIndex((font) => font.bold === style.bold && font.size === style.size && font.rgb === style.fontRgb);
    if (hit >= 0) return hit;
    fonts.push({ bold: style.bold, size: style.size, rgb: style.fontRgb });
    return fonts.length - 1;
  };
  const fills: string[] = [];
  const fillId = (rgb: string): number => {
    if (!rgb) return 0;
    const hit = fills.indexOf(rgb);
    if (hit >= 0) return hit + 2;
    fills.push(rgb);
    return fills.length + 1;
  };
  const xfs = styles.map((style) => {
    const font = fontId(style);
    const fill = fillId(style.fillRgb);
    const border = style.border ? 1 : 0;
    return `<xf numFmtId="0" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" horizontal="${style.align}" vertical="${style.valign}"/></xf>`;
  });
  const fontXml = fonts
    .map((font) => `<font>${font.bold ? "<b/>" : ""}<sz val="${font.size}"/>${font.rgb ? `<color rgb="FF${font.rgb}"/>` : ""}<name val="Calibri"/></font>`)
    .join("");
  const fillXml = fills
    .map((rgb) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/><bgColor rgb="FF${rgb}"/></patternFill></fill>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="${fonts.length}">${fontXml}</fonts>
<fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fillXml}</fills>
<borders count="2"><border/><border><left style="thin"><color rgb="FFD0D7DE"/></left><right style="thin"><color rgb="FFD0D7DE"/></right><top style="thin"><color rgb="FFD0D7DE"/></top><bottom style="thin"><color rgb="FFD0D7DE"/></bottom></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs>
</styleSheet>`;
}

function sheetXml(sheet: XlsxSheet): string {
  const span = new Set(sheet.spanRows ?? []);
  const { index } = stylesOf(sheet);
  const width = Math.max(1, ...sheet.rows.map((row) => row.length));
  const cols = Array.from({ length: width }, (_, col) => {
    let chars = Math.max(12, sheet.colMin?.[col] ?? 0);
    const cap = Math.max(48, sheet.colMin?.[col] ?? 0);
    sheet.rows.forEach((row, rowIndex) => {
      if (span.has(rowIndex + 1)) return;
      const longest = xlsxText(row[col]).split("\n").reduce((max, line) => Math.max(max, line.length), 0);
      chars = Math.max(chars, Math.min(cap, longest + 2));
    });
    return `<col min="${col + 1}" max="${col + 1}" width="${chars}" customWidth="1"/>`;
  }).join("");
  const rows = sheet.rows
    .map((row, rowIndex) => {
      const r = rowIndex + 1;
      const height = sheet.rowHeights?.[r];
      const cells = row
        .map((value, col) => {
          const text = xlsxText(value);
          const ref = `${colName(col)}${r}`;
          const preserve = text.includes("\n") || text.startsWith(" ") || text.endsWith(" ") ? ` xml:space="preserve"` : "";
          return `<c r="${ref}" t="inlineStr" s="${index[rowIndex]![col]}"><is><t${preserve}>${xmlText(text)}</t></is></c>`;
        })
        .join("");
      const ht = height ? ` ht="${height}" customHeight="1"` : "";
      return `<row r="${r}"${ht}>${cells}</row>`;
    })
    .join("");
  const merges = sheet.merges?.length
    ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map((ref) => `<mergeCell ref="${xmlText(ref)}"/>`).join("")}</mergeCells>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<cols>${cols}</cols>
<sheetData>${rows}</sheetData>
${merges}
</worksheet>`;
}

function workbookXml(name: string): string {
  const safe = xmlText(name).slice(0, 31) || "Sheet1";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${safe}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

function zipStore(entries: { path: string; data: Uint8Array }[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = utf8(entry.path);
    const data = entry.data;
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    local.set(data, 30 + name.length);
    localParts.push(local);

    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x800, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    centralParts.push(central);
    offset += local.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const total = offset + centralSize + eocd.length;
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of localParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  out.set(eocd, cursor);
  return out;
}

/** Книга .xlsx из одного листа. */
export function buildXlsx(sheet: XlsxSheet): Uint8Array {
  const files = [
    { path: "[Content_Types].xml", data: utf8(CONTENT_TYPES) },
    { path: "_rels/.rels", data: utf8(ROOT_RELS) },
    { path: "xl/workbook.xml", data: utf8(workbookXml(sheet.name)) },
    { path: "xl/_rels/workbook.xml.rels", data: utf8(WORKBOOK_RELS) },
    { path: "xl/styles.xml", data: utf8(stylesXml(stylesOf(sheet).styles)) },
    { path: "xl/worksheets/sheet1.xml", data: utf8(sheetXml(sheet)) },
  ];
  return zipStore(files);
}

/** Буква колонки Excel: 0 → A. */
export function xlsxCol(index: number): string {
  return colName(index);
}
