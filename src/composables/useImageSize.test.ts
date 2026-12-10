import { describe, expect, it, vi, beforeEach } from "vitest";
import { nextTick } from "vue";

const storage = new Map<string, string>();

vi.stubGlobal("localStorage", {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => void storage.set(key, value),
  removeItem: (key: string) => void storage.delete(key),
});

import { useImageSize, STORAGE_KEY_IMAGE_SIZE } from "@/composables/useImageSize";

describe("useImageSize", () => {
  beforeEach(() => storage.clear());

  it("авто: override null, active = натуральный размер", () => {
    const s = useImageSize({ width: 1200, height: 800 });
    expect(s.override.value).toBeNull();
    expect(s.activeSize.value).toEqual({ width: 1200, height: 800 });
    expect(s.isCustom.value).toBe(false);
  });

  it("setWidth клампит в 64..4096 и при замке пересчитывает высоту по пропорции", () => {
    const s = useImageSize({ width: 1200, height: 800 });
    s.setLock(true);
    s.setWidth(6000);
    expect(s.activeSize.value.width).toBe(4096);
    expect(s.activeSize.value.height).toBe(Math.round(4096 * (800 / 1200)));
    s.setWidth(10);
    expect(s.activeSize.value.width).toBe(64);
  });

  it("при выключенном замке вторая сторона не меняется", () => {
    const s = useImageSize({ width: 1200, height: 800 });
    s.setLock(false);
    s.setWidth(600);
    expect(s.activeSize.value).toEqual({ width: 600, height: 800 });
    s.setHeight(400);
    expect(s.activeSize.value).toEqual({ width: 600, height: 400 });
  });

  it("resetSize возвращает авто и чистит storage", async () => {
    const s = useImageSize({ width: 1200, height: 800 });
    s.setSize(800, 600);
    await nextTick();
    expect(JSON.parse(storage.get(STORAGE_KEY_IMAGE_SIZE)!)).toEqual({ width: 800, height: 600 });
    s.resetSize();
    await nextTick();
    expect(s.override.value).toBeNull();
    expect(storage.has(STORAGE_KEY_IMAGE_SIZE)).toBe(false);
  });

  it("читает сохранённый размер из storage с клампом", () => {
    storage.set(STORAGE_KEY_IMAGE_SIZE, JSON.stringify({ width: 99999, height: 300 }));
    const s = useImageSize({ width: 1200, height: 800 });
    expect(s.override.value).toEqual({ width: 4096, height: 300 });
  });
});
