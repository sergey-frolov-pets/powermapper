/**
 * Уникальные имена карт в библиотеке: сравнение без регистра и хвостовых пробелов.
 */

export function normalizeTitle(title: string): string {
  return title.trim().replace(/\s+/g, " ");
}

export function titlesEqual(a: string, b: string): boolean {
  return normalizeTitle(a).toLocaleLowerCase("ru") === normalizeTitle(b).toLocaleLowerCase("ru");
}

export function isTitleTaken(
  title: string,
  existing: readonly { id: string; title: string }[],
  excludeId?: string,
): boolean {
  const needle = normalizeTitle(title);
  if (!needle) return true;
  return existing.some((item) => item.id !== excludeId && titlesEqual(item.title, needle));
}

/** Подбирает свободное имя: «Карта», «Карта (2)», … */
export function uniqueTitle(
  desired: string,
  existing: readonly { id: string; title: string }[],
  excludeId?: string,
): string {
  const base = normalizeTitle(desired) || "Карта";
  if (!isTitleTaken(base, existing, excludeId)) return base;
  for (let n = 2; n < 10_000; n += 1) {
    const candidate = `${base} (${n})`;
    if (!isTitleTaken(candidate, existing, excludeId)) return candidate;
  }
  return `${base} (${Date.now().toString(36)})`;
}
