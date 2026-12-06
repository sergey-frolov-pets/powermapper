/**
 * Разбор CSV в таблицу (BL-102).
 * Поддерживает кавычки, удвоенные кавычки внутри поля, CRLF/LF, разделитель `,` или `;`
 * (авто по первой строке).
 */
import type { SheetGrid } from "./types";

function detectDelimiter(headerLine: string): "," | ";" {
  let inQuotes = false;
  let commas = 0;
  let semis = 0;
  for (let i = 0; i < headerLine.length; i += 1) {
    const ch = headerLine[i];
    if (ch === '"') {
      if (inQuotes && headerLine[i + 1] === '"') {
        i += 1;
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) continue;
    if (ch === ",") commas += 1;
    else if (ch === ";") semis += 1;
  }
  return semis > commas ? ";" : ",";
}

/** Разбор одной строки CSV с учётом кавычек. */
export function parseCsvLine(line: string, delimiter: "," | ";" = ","): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && ch === delimiter) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

/** Текст → таблица; пустые хвостовые строки отбрасываются. */
export function parseCsv(text: string): SheetGrid {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!normalized.trim()) return [];
  const rawLines = normalized.split("\n");
  // Убираем только хвостовые пустые строки; пустые в середине оставляем.
  while (rawLines.length && rawLines[rawLines.length - 1].trim() === "") rawLines.pop();
  if (!rawLines.length) return [];
  const delimiter = detectDelimiter(rawLines[0]);
  return rawLines.map((line) => parseCsvLine(line, delimiter));
}
