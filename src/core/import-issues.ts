/** Чистая геометрия импорта: группировка ошибок по строкам и смещения в тексте (BL-133). */
import type { ExtParseError } from "@/vendor/code2graph/types";

/** Реэкспорт для UI: SFC не тянут vendor напрямую (R4 / BL-173). */
export type { ExtParseError };

/** Геометрия текстария: подсветка считается по этим числам, менять вместе с CSS. */
export const LINE_HEIGHT = 18;
export const PAD_TOP = 8;

export interface IssueBand {
  line: number;
  top: number;
  visible: boolean;
  message: string;
}

export function splitLines(text: string): string[] {
  return text.split("\n");
}

/** Строки с ошибками в порядке возрастания; сообщения одной строки склеены. */
export function groupByLine(issues: ExtParseError[]): { line: number; message: string }[] {
  const map = new Map<number, string[]>();
  for (const issue of issues) {
    const list = map.get(issue.line) ?? [];
    list.push(issue.message);
    map.set(issue.line, list);
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([line, messages]) => ({ line, message: messages.join("; ") }));
}

/** Начало и конец строки в плоском тексте; номера вне диапазона зажимаются. */
export function lineRange(text: string, line: number): { start: number; end: number } {
  const lines = splitLines(text);
  const target = Math.min(Math.max(1, Math.trunc(line) || 1), lines.length);
  let start = 0;
  for (let i = 1; i < target; i += 1) start += lines[i - 1].length + 1;
  return { start, end: start + lines[target - 1].length };
}

/** Позиция строки в поле: строки за пределами содержимого не подсвечиваем. */
export function issueBands(
  issues: ExtParseError[],
  totalLines: number,
  scrollTop: number,
): IssueBand[] {
  return groupByLine(issues).map(({ line, message }) => ({
    line,
    message,
    top: PAD_TOP + (line - 1) * LINE_HEIGHT - scrollTop,
    visible: line >= 1 && line <= totalLines,
  }));
}

/** Где прокрутить, чтобы строка оказалась в середине видимой части. */
export function scrollTopFor(line: number, viewportHeight: number, totalLines: number): number {
  const target = Math.min(Math.max(1, line), Math.max(1, totalLines));
  const want = (target - 1) * LINE_HEIGHT - viewportHeight / 2 + LINE_HEIGHT;
  return Math.max(0, Math.round(want));
}
