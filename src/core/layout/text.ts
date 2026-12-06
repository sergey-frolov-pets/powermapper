/**
 * Оценка ширины строки без canvas: кириллица ~0.56em, латиница ~0.52em.
 * Общая для раскладки карточек и таблицы коммуникаций.
 */
export function textWidth(text: string, fontSize: number): number {
  let em = 0;
  for (const ch of text) em += /[а-яёА-ЯЁ]/.test(ch) ? 0.56 : 0.52;
  return Math.round(em * fontSize);
}
