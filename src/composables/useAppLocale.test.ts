// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

function installEmptyStorage(): void {
  const store = new Map<string, string>();
  const memory: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => (store.has(key) ? store.get(key)! : null),
    key: (index) => [...store.keys()][index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, "localStorage", {
    value: memory,
    configurable: true,
    writable: true,
  });
}

describe("useAppLocale", () => {
  beforeEach(() => {
    installEmptyStorage();
    vi.resetModules();
  });

  it("без сохранённой локали оболочка на русском", async () => {
    const { useAppLocale } = await import("./useAppLocale");
    expect(useAppLocale().locale.value).toBe("ru");
  });

  it("сохранённая локаль важнее оболочки", async () => {
    localStorage.setItem("powermapper.locale", "de");
    const { useAppLocale } = await import("./useAppLocale");
    expect(useAppLocale().locale.value).toBe("de");
  });
});
