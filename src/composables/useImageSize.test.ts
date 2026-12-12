import { describe, expect, it, vi, beforeEach } from "vitest";
import { nextTick, ref } from "vue";

const storage = new Map<string, string>();

vi.stubGlobal("localStorage", {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => void storage.set(key, value),
  removeItem: (key: string) => void storage.delete(key),
});

import { useImageSize, STORAGE_KEY_IMAGE_SIZE, EXPORT_PIXEL_SCALE } from "@/composables/useImageSize";

describe("useImageSize", () => {
  beforeEach(() => storage.clear());

  it("авто: override null, active = натуральный размер", () => {
    const s = useImageSize({ width: 1200, height: 800 });
    expect(s.override.value).toBeNull();
    expect(s.activeSize.value).toEqual({ width: 1200, height: 800 });
    expect(s.isCustom.value).toBe(false);
  });

  it("масштаб 2 даёт удвоенный кадр, не 1×", () => {
    const s = useImageSize({ width: 400, height: 800 }, EXPORT_PIXEL_SCALE);
    expect(s.activeSize.value).toEqual({ width: 800, height: 1600 });
  });

  it("ширина пересчитывает высоту по пропорции кадра и держит её у потолка", () => {
    const s = useImageSize({ width: 1200, height: 800 });
    s.setWidth(6000);
    expect(s.activeSize.value.width).toBe(4096);
    expect(s.activeSize.value.height).toBe(Math.round(4096 * (800 / 1200)));
    s.setWidth(10);
    expect(s.activeSize.value).toEqual({ width: 96, height: 64 });
  });

  it("заданная сторона не схлопывает отношение 2 в 1", () => {
    const s = useImageSize({ width: 400, height: 800 });
    s.setWidth(3000);
    expect(s.activeSize.value).toEqual({ width: 2048, height: 4096 });
    s.setHeight(3000);
    expect(s.activeSize.value).toEqual({ width: 1500, height: 3000 });
  });

  it("смена кадра пересчитывает вторую сторону, первая остаётся", () => {
    const diagram = ref({ width: 400, height: 800 });
    const s = useImageSize(diagram);
    s.setWidth(200);
    expect(s.activeSize.value).toEqual({ width: 200, height: 400 });
    diagram.value = { width: 400, height: 200 };
    expect(s.activeSize.value).toEqual({ width: 200, height: 100 });
  });

  it("resetSize возвращает авто и чистит storage", async () => {
    const s = useImageSize({ width: 1200, height: 800 });
    s.setWidth(800);
    await nextTick();
    expect(JSON.parse(storage.get(STORAGE_KEY_IMAGE_SIZE)!)).toEqual({ axis: "width", value: 800 });
    s.resetSize();
    await nextTick();
    expect(s.override.value).toBeNull();
    expect(storage.has(STORAGE_KEY_IMAGE_SIZE)).toBe(false);
  });

  it("старый размер из storage берёт ширину и пересчитывает высоту", () => {
    storage.set(STORAGE_KEY_IMAGE_SIZE, JSON.stringify({ width: 99999, height: 300 }));
    const s = useImageSize({ width: 1200, height: 800 });
    expect(s.isCustom.value).toBe(true);
    expect(s.activeSize.value).toEqual({
      width: 4096,
      height: Math.round(4096 * (800 / 1200)),
    });
  });
});
