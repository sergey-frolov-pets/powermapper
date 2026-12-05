/**
 * Реестр горячих клавиш (BL-132).
 *
 * До этого каждая клавиша обрабатывалась там, где понадобилась: Ctrl+Z в App.vue,
 * Escape в двух местах, пробел в канвасе. Конфликты ловились руками по памяти.
 * Теперь у клавиши одно место регистрации: id, комбинация, подпись для справки.
 * Реестр сам проверяет дубли и не даёт занять сочетания, которые браузер считает
 * своими (Ctrl+W, Ctrl+T, Ctrl+Shift+I и т.п.) — такие лучше не отбирать.
 */

export interface Shortcut {
  /** Стабильный идентификатор: по нему команду можно найти и заменить. */
  id: string;
  /** Человеческая подпись для справки в интерфейсе. */
  label: string;
  /** Комбинация в записи «Ctrl+Shift+Z» — она же показывается в справке. */
  combo: string;
  /** Срабатывать при фокусе в поле ввода. По умолчанию нет. */
  allowInInput?: boolean;
  run(): void;
}

/** Сочетания, которые браузер забирает себе: перехват ломает вкладки и DevTools. */
export const RESERVED_COMBOS = [
  "Ctrl+W",
  "Ctrl+T",
  "Ctrl+N",
  "Ctrl+Shift+T",
  "Ctrl+Shift+N",
  "Ctrl+Tab",
  "Ctrl+Shift+Tab",
  "Ctrl+Shift+I",
  "Ctrl+Shift+J",
  "Ctrl+Shift+C",
  "Ctrl+U",
  "Ctrl+P",
  "F5",
  "F11",
  "F12",
] as const;

/** Разложение клавиатурного события в каноническую запись комбинации. */
export function comboOf(e: KeyboardEvent): string {
  const mods: string[] = [];
  if (e.ctrlKey || e.metaKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  return [...mods, key].join("+");
}

export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}

export class ShortcutRegistry {
  private readonly byId = new Map<string, Shortcut>();

  register(shortcut: Shortcut): void {
    if (this.byId.has(shortcut.id)) {
      throw new Error(`горячая клавиша «${shortcut.id}» уже зарегистрирована`);
    }
    const combo = normalizeCombo(shortcut.combo);
    if ((RESERVED_COMBOS as readonly string[]).includes(combo)) {
      throw new Error(`сочетание ${combo} занято браузером — выберите другое`);
    }
    for (const other of this.byId.values()) {
      if (normalizeCombo(other.combo) === combo) {
        throw new Error(`сочетание ${combo} уже занято командой «${other.id}»`);
      }
    }
    this.byId.set(shortcut.id, { ...shortcut, combo });
  }

  /** Обработчик keydown: находит команду и выполняет её. true — событие занято. */
  handle(e: KeyboardEvent): boolean {
    if (isTypingTarget(e.target)) {
      const combo = comboOf(e);
      const typed = this.find(combo);
      if (!typed?.allowInInput) return false;
      e.preventDefault();
      typed.run();
      return true;
    }
    const shortcut = this.find(comboOf(e));
    if (!shortcut) return false;
    e.preventDefault();
    shortcut.run();
    return true;
  }

  find(combo: string): Shortcut | undefined {
    const target = normalizeCombo(combo);
    for (const shortcut of this.byId.values()) {
      if (shortcut.combo === target) return shortcut;
    }
    return undefined;
  }

  /** Список для справки: в порядке регистрации. */
  list(): Shortcut[] {
    return [...this.byId.values()];
  }

  /** Подписи для кнопок: «Отменить» → «Ctrl+Z». Нет команды — пустая строка. */
  comboLabel(id: string): string {
    return this.byId.get(id)?.combo ?? "";
  }
}

/** «ctrl + shift + z» и «Ctrl+Shift+Z» — одно и то же. */
export function normalizeCombo(combo: string): string {
  const parts = combo
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean);
  const key = parts.pop() ?? "";
  const mods = new Set<string>();
  for (const p of parts) {
    const low = p.toLowerCase();
    if (low === "ctrl" || low === "cmd" || low === "meta" || low === "command") mods.add("Ctrl");
    if (low === "alt" || low === "option") mods.add("Alt");
    if (low === "shift") mods.add("Shift");
  }
  const ordered = ["Ctrl", "Alt", "Shift"].filter((m) => mods.has(m));
  const normKey = key.length === 1 ? key.toUpperCase() : key;
  return [...ordered, normKey].join("+");
}
