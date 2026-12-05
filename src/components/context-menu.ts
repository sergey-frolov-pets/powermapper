/** Пункт контекстного меню: общий тип для App и ContextMenu. */
export interface MenuItem {
  id: string;
  label: string;
  disabled?: boolean;
  /** Разделитель перед пунктом. */
  before?: boolean;
}
