import { describe, expect, it } from "vitest";
import { RESERVED_COMBOS, ShortcutRegistry, comboOf, isTypingTarget, normalizeCombo } from "@/core/shortcuts";

// Окружение тестов — node, DOM нет: события и цели подделываем минимально.
interface KeyInit {
  key: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
  target?: unknown;
}

function key(init: KeyInit): KeyboardEvent {
  const e = {
    key: init.key,
    ctrlKey: init.ctrlKey ?? false,
    altKey: init.altKey ?? false,
    shiftKey: init.shiftKey ?? false,
    metaKey: init.metaKey ?? false,
    target: init.target ?? null,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
  return e as unknown as KeyboardEvent;
}

const el = (tagName: string): EventTarget => ({ tagName }) as unknown as EventTarget;

describe("normalizeCombo", () => {
  it("приводит запись к канону", () => {
    expect(normalizeCombo("ctrl + shift + z")).toBe("Ctrl+Shift+Z");
    expect(normalizeCombo("Shift+Ctrl+Z")).toBe("Ctrl+Shift+Z");
    expect(normalizeCombo("cmd+z")).toBe("Ctrl+Z");
    expect(normalizeCombo("meta+shift+Z")).toBe("Ctrl+Shift+Z");
    expect(normalizeCombo("Escape")).toBe("Escape");
  });
});

describe("comboOf", () => {
  it("собирает комбинацию из события", () => {
    expect(comboOf(key({ key: "z", ctrlKey: true }))).toBe("Ctrl+Z");
    expect(comboOf(key({ key: "Z", ctrlKey: true, shiftKey: true }))).toBe("Ctrl+Shift+Z");
    expect(comboOf(key({ key: "Escape" }))).toBe("Escape");
  });
});

describe("ShortcutRegistry", () => {
  it("выполняет зарегистрированную команду и гасит событие", () => {
    const reg = new ShortcutRegistry();
    let hits = 0;
    reg.register({ id: "undo", label: "Отменить", combo: "Ctrl+Z", run: () => (hits += 1) });
    const e = key({ key: "z", ctrlKey: true });
    expect(reg.handle(e)).toBe(true);
    expect(e.defaultPrevented).toBe(true);
    expect(hits).toBe(1);
  });

  it("не трогает чужие сочетания", () => {
    const reg = new ShortcutRegistry();
    reg.register({ id: "undo", label: "Отменить", combo: "Ctrl+Z", run: () => {} });
    expect(reg.handle(key({ key: "k", ctrlKey: true }))).toBe(false);
  });

  it("ловит дубль по id и по сочетанию", () => {
    const reg = new ShortcutRegistry();
    reg.register({ id: "undo", label: "Отменить", combo: "Ctrl+Z", run: () => {} });
    expect(() => reg.register({ id: "undo", label: "Ещё раз", combo: "Ctrl+U", run: () => {} })).toThrow(/уже зарегистрирована/);
    expect(() => reg.register({ id: "undo2", label: "Дубль", combo: "ctrl+z", run: () => {} })).toThrow(/уже занято/);
  });

  it("не даёт занять сочетания браузера", () => {
    const reg = new ShortcutRegistry();
    for (const combo of RESERVED_COMBOS) {
      expect(() => reg.register({ id: combo, label: combo, combo, run: () => {} })).toThrow(/браузером/);
    }
  });

  it("буква и Backspace в поле не запускают команду карты", () => {
    const reg = new ShortcutRegistry();
    let hits = 0;
    reg.register({ id: "relayout", label: "Выровнять", combo: "L", run: () => (hits += 1) });
    reg.register({ id: "delete-backspace", label: "Удалить", combo: "Backspace", run: () => (hits += 1) });
    const input = el("INPUT");
    expect(reg.handle(key({ key: "l", target: input }))).toBe(false);
    expect(reg.handle(key({ key: "Backspace", target: input }))).toBe(false);
    expect(hits).toBe(0);
  });

  it("в поле ввода работает только allowInInput", () => {
    const reg = new ShortcutRegistry();
    let plain = 0;
    let allowed = 0;
    reg.register({ id: "any", label: "Всегда", combo: "Ctrl+Shift+Z", allowInInput: true, run: () => (allowed += 1) });
    reg.register({ id: "plain", label: "Обычная", combo: "Ctrl+Z", run: () => (plain += 1) });
    const input = el("INPUT");

    const e1 = key({ key: "z", ctrlKey: true, shiftKey: true, target: input });
    expect(reg.handle(e1)).toBe(true);
    expect(allowed).toBe(1);

    const e2 = key({ key: "z", ctrlKey: true, target: input });
    expect(reg.handle(e2)).toBe(false);
    expect(plain).toBe(0);
  });

  it("список и подписи доступны для справки", () => {
    const reg = new ShortcutRegistry();
    reg.register({ id: "undo", label: "Отменить", combo: "ctrl+z", run: () => {} });
    expect(reg.list().map((s) => s.combo)).toEqual(["Ctrl+Z"]);
    expect(reg.comboLabel("undo")).toBe("Ctrl+Z");
    expect(reg.comboLabel("nope")).toBe("");
  });

  it("isTypingTarget ловит input/textarea/contenteditable", () => {
    expect(isTypingTarget(el("TEXTAREA"))).toBe(true);
    expect(isTypingTarget({ tagName: "DIV", isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(isTypingTarget(el("DIV"))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
    const nested = {
      tagName: "SPAN",
      closest: () => ({ tagName: "TEXTAREA" }),
    } as unknown as EventTarget;
    expect(isTypingTarget(nested)).toBe(true);
  });
});
