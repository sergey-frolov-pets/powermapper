import { describe, expect, it } from "vitest";
import {
  LOCK_KEY,
  backgroundIntent,
  elementIntent,
  loadLock,
  saveLock,
  type LockStore,
} from "@/core/edit/gestures";

const background = { locked: false, button: 0, pointerType: "mouse", shiftKey: false, space: false };
const element = { locked: false, multiSelect: false, button: 0, space: false, additive: false };

describe("backgroundIntent — нажатие по пустому месту", () => {
  it("левая кнопка без замка рисует рамку выделения", () => {
    expect(backgroundIntent(background)).toBe("marquee");
  });

  it("средняя кнопка и пробел — панорама", () => {
    expect(backgroundIntent({ ...background, button: 1 })).toBe("pan");
    expect(backgroundIntent({ ...background, space: true })).toBe("pan");
  });

  it("тач всегда панорама: тап разбирается отдельно", () => {
    expect(backgroundIntent({ ...background, pointerType: "touch" })).toBe("pan");
    expect(backgroundIntent({ ...background, pointerType: "touch", locked: true })).toBe("pan");
  });

  it("замок: левая кнопка переносит холст", () => {
    expect(backgroundIntent({ ...background, locked: true })).toBe("pan");
  });

  it("замок + Shift: рамка выделения остаётся", () => {
    expect(backgroundIntent({ ...background, locked: true, shiftKey: true })).toBe("marquee");
  });

  it("правая кнопка ничего не начинает — там контекстное меню", () => {
    expect(backgroundIntent({ ...background, button: 2 })).toBe("none");
    expect(backgroundIntent({ ...background, button: 2, locked: true })).toBe("none");
  });
});

describe("elementIntent — нажатие по карточке, рамке или связи", () => {
  it("без замка элемент тянется", () => {
    expect(elementIntent(element)).toBe("drag");
  });

  it("с замком элемент не двигается, жест уходит в панораму", () => {
    expect(elementIntent({ ...element, locked: true })).toBe("pan");
  });

  it("замок + Shift — только выделение, холст не едет", () => {
    expect(elementIntent({ ...element, locked: true, additive: true })).toBe("none");
  });

  it("режим «несколько»: карточка не едет, жест — панорама", () => {
    expect(elementIntent({ ...element, multiSelect: true })).toBe("pan");
    expect(elementIntent({ ...element, multiSelect: true, locked: true })).toBe("pan");
  });

  it("пробел — панорама даже без замка", () => {
    expect(elementIntent({ ...element, space: true })).toBe("pan");
  });

  it("средняя и правая кнопки элемент не двигают", () => {
    expect(elementIntent({ ...element, button: 1 })).toBe("none");
    expect(elementIntent({ ...element, button: 2 })).toBe("none");
  });
});

describe("замок в хранилище", () => {
  function fake(initial: Record<string, string> = {}): LockStore & { has(key: string): boolean } {
    const map = new Map(Object.entries(initial));
    return {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        map.set(key, value);
      },
      has: (key) => map.has(key),
    };
  }

  it("по умолчанию снят", () => {
    expect(loadLock(fake())).toBe(false);
    expect(loadLock(null)).toBe(false);
    expect(loadLock(undefined)).toBe(false);
  });

  it("включается и выключается", () => {
    const store = fake();
    saveLock(store, true);
    expect(store.getItem(LOCK_KEY)).toBe("1");
    expect(loadLock(store)).toBe(true);
    saveLock(store, false);
    expect(loadLock(store)).toBe(false);
  });

  it("испорченное хранилище не ломает запуск", () => {
    const broken: LockStore = {
      getItem() {
        throw new Error("denied");
      },
      setItem() {
        throw new Error("denied");
      },
    };
    expect(loadLock(broken)).toBe(false);
    expect(() => saveLock(broken, true)).not.toThrow();
  });
});
