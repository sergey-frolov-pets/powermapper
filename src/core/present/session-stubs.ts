/** Заглушки формата диаграммы: в PowerMapper презентация живёт в JSON, не в .mmd. */
export type DiagramFormat = "powermap";

export function readPresentation(_source: string): null {
  return null;
}

export function writePresentation(source: string, _format: DiagramFormat, _doc: unknown): string {
  return source;
}
