/**
 * Всплывающая панель действий у карточки и группы (BL-166).
 *
 * Список кнопок собирает App по выделению, рисует PowerCanvas поверх холста:
 * панель живёт в экранных координатах и не уезжает при панораме.
 */
import type { Point } from "@/core/layout/layout";

export type PanelIcon =
  | "boss"
  | "colleague"
  | "subordinate"
  | "link"
  | "duplicate"
  | "copy"
  | "trash"
  | "props"
  | "group"
  | "subgroup"
  | "plus"
  | "minus"
  | "text-move"
  | "import"
  | "levels";

export interface PanelAction {
  id: string;
  title: string;
  icon: PanelIcon;
  danger?: boolean;
  disabled?: boolean;
}

/** Группа из присланного .mmd — строка списка в диалоге импорта. */
export interface ImportGroupOption {
  id: string;
  label: string;
  count: number;
  parent?: string;
}

export interface PanelSpec {
  /** Мировая точка привязки: правый край карточки или рамки. */
  at: Point;
  actions: PanelAction[];
}
