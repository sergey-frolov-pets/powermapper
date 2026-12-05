/**
 * История изменений документа: снапшоты вместо обратных операций.
 *
 * Документ неизменяемый (каждая правка — новый объект), поэтому снапшот стоит
 * одно присваивание ссылки, а «отменить» сводится к возврату ссылки. Командный
 * стек с обратными операциями здесь дороже и ошибочнее: правок много, и каждая
 * должна была бы уметь себя откатывать.
 *
 * Лимит по умолчанию — 100 шагов, как в BL-97. Новое действие после undo
 * обрезает ветку redo: перемотка «вперёд» к состоянию, которого уже нет,
 * запутала бы сильнее, чем помогла.
 */

export interface HistoryEntry<T> {
  doc: T;
  /** Что именно отменяется: подпись для кнопки и подсказки. */
  label: string;
}

export class DocHistory<T> {
  private past: HistoryEntry<T>[] = [];
  private future: HistoryEntry<T>[] = [];

  constructor(private readonly limit = 100) {
    if (!Number.isInteger(limit) || limit < 1) throw new Error("лимит истории должен быть ≥ 1");
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /** Сколько шагов назад можно откатить. */
  get depth(): number {
    return this.past.length;
  }

  /** Подпись следующего шага отмены — для кнопки «Отменить перемещение». */
  get undoLabel(): string | null {
    return this.past.at(-1)?.label ?? null;
  }

  get redoLabel(): string | null {
    return this.future.at(-1)?.label ?? null;
  }

  /** Записать шаг: состояние `before` — то, к чему вернёт undo. */
  commit(before: T, label: string): void {
    this.past.push({ doc: before, label });
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  /** Откатить: вернуть состояние до последнего шага (или null, если нечего). */
  undo(current: T): HistoryEntry<T> | null {
    const entry = this.past.pop();
    if (!entry) return null;
    this.future.push({ doc: current, label: entry.label });
    return entry;
  }

  redo(current: T): HistoryEntry<T> | null {
    const entry = this.future.pop();
    if (!entry) return null;
    this.past.push({ doc: current, label: entry.label });
    return entry;
  }

  /** Новая карта: старая история к ней не относится. */
  reset(): void {
    this.past = [];
    this.future = [];
  }
}
