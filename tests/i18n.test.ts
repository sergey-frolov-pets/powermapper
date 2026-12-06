import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_LOCALE,
  STORAGE_KEY_LOCALE,
  readStoredLocale,
  writeStoredLocale,
} from "@/constants/i18n";

const LEGACY = "code2graph-locale";

function installMemoryStorage(): Storage {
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
  return memory;
}

beforeEach(() => {
  installMemoryStorage();
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "localStorage");
});

describe("locale storage (R4 / BL-173)", () => {
  it("пишет новый ключ powermapper.locale", () => {
    writeStoredLocale("ru");
    expect(localStorage.getItem(STORAGE_KEY_LOCALE)).toBe("ru");
    expect(localStorage.getItem(LEGACY)).toBeNull();
  });

  it("мигрирует legacy code2graph-locale одним чтением", () => {
    localStorage.setItem(LEGACY, "de");
    expect(readStoredLocale()).toBe("de");
    expect(localStorage.getItem(STORAGE_KEY_LOCALE)).toBe("de");
    expect(localStorage.getItem(LEGACY)).toBeNull();
  });

  it("новый ключ важнее legacy", () => {
    localStorage.setItem(STORAGE_KEY_LOCALE, "es");
    localStorage.setItem(LEGACY, "ja");
    expect(readStoredLocale()).toBe("es");
  });

  it("без значения возвращает null (дефолт снаружи)", () => {
    expect(readStoredLocale()).toBeNull();
    expect(DEFAULT_LOCALE).toBe("en");
  });
});
