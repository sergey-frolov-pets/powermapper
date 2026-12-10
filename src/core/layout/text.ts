/**
 * Оценка ширины строки без canvas: таблица em-ширин по классам символов,
 * откалибрована по system-ui/Roboto (0.30 узкие i/l/пробел … 0.82 m/w/эм).
 * Общая для раскладки карточек и таблицы коммуникаций.
 */
const EM_WIDTHS: Array<[RegExp, number]> = [
  [/[iIl1|!.,:'’]/, 0.3],
  [/\s/, 0.3],
  [/[fjt()*;\[\]-]/, 0.36],
  [/[r"]/, 0.4],
  [/[А-ЯЁ]/, 0.68],
  [/[ДЖЖЩМЫШЮмжшщыю]/, 0.75],
  [/[mwMW]/, 0.82],
  [/[A-Z]/, 0.66],
  [/[abcdeghknopqsuvxyz0-9$%]/, 0.55],
  [/[а-яё]/, 0.55],
  [/[*_+=<>/\\~^]/, 0.5],
];

export function textWidth(text: string, fontSize: number): number {
  let em = 0;
  for (const ch of text) {
    let w = 0.56;
    for (const [re, width] of EM_WIDTHS) {
      if (re.test(ch)) {
        w = width;
        break;
      }
    }
    em += w;
  }
  return Math.round(em * fontSize);
}
