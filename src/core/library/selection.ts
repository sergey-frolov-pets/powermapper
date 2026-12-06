/**
 * Выделение элементов библиотеки (карты). Чистая логика без DOM.
 */

export function toggleId(selected: readonly string[], id: string): string[] {
  return selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
}

export function selectOnly(id: string): string[] {
  return [id];
}

export function clearSelection(): string[] {
  return [];
}

export function isSelected(selected: readonly string[], id: string): boolean {
  return selected.includes(id);
}

/** Все id карт в дереве + корне (для «выделить всё»). */
export function collectDocIds(
  rootMaps: readonly { id: string }[],
  tree: readonly { docs: readonly { id: string }[]; children: readonly unknown[] }[],
): string[] {
  const ids: string[] = rootMaps.map((d) => d.id);
  const walk = (nodes: readonly { docs: readonly { id: string }[]; children: readonly unknown[] }[]): void => {
    for (const node of nodes) {
      for (const d of node.docs) ids.push(d.id);
      walk(node.children as typeof nodes);
    }
  };
  walk(tree);
  return ids;
}
