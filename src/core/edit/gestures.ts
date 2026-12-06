/**
 * Жесты холста: какое нажатие двигает холст, какое — элементы, какое рисует рамку.
 *
 * Замок держит карточки, рамки команд и изгибы связей на месте: пока он включён,
 * любое протягивание по диаграмме уходит в панораму, два пальца — в зум.
 * Правила вынесены из компонента, чтобы их можно было проверить тестом.
 */

export const LOCK_KEY = "powermap.locked";

export type GestureIntent = "pan" | "marquee" | "drag" | "none";

export interface BackgroundGesture {
  locked: boolean;
  button: number;
  pointerType: string;
  shiftKey: boolean;
  space: boolean;
}

/** Нажатие по пустому месту холста. */
export function backgroundIntent(g: BackgroundGesture): GestureIntent {
  if (g.button !== 0 && g.button !== 1) return "none";
  if (g.button === 1 || g.space || g.pointerType === "touch") return "pan";
  // Замок: мышь не рисует рамку, а переносит холст. Shift оставляем для выделения.
  if (g.locked) return g.shiftKey ? "marquee" : "pan";
  return "marquee";
}

export interface ElementGesture {
  locked: boolean;
  /** Режим «несколько»: тап добавляет/снимает выделение, протяжка — панорама. */
  multiSelect: boolean;
  button: number;
  space: boolean;
  additive: boolean;
}

/** Нажатие по карточке, рамке команды или связи. */
export function elementIntent(g: ElementGesture): GestureIntent {
  if (g.button !== 0) return "none";
  if (g.space) return "pan";
  // Режим «несколько»: карточки не ездят, жест уходит в панораму (как замок).
  if (g.multiSelect) return "pan";
  // Shift/Ctrl/Cmd — только выделение: элемент не двигается и холст не едет.
  if (g.additive) return "none";
  return g.locked ? "pan" : "drag";
}

/** Минимальный интерфейс хранилища: в браузере localStorage, в тестах — заглушка. */
export interface LockStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadLock(store: LockStore | null | undefined): boolean {
  try {
    return store?.getItem(LOCK_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveLock(store: LockStore | null | undefined, value: boolean): void {
  try {
    store?.setItem(LOCK_KEY, value ? "1" : "0");
  } catch {
    /* приватный режим: состояние просто не запомнится */
  }
}
