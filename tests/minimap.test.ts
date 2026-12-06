import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  centerOn,
  loadMinimapCollapsed,
  minimapBox,
  saveMinimapCollapsed,
} from "@/core/render/minimap";

const base = {
  layoutWidth: 600,
  layoutHeight: 300,
  width: 180,
  viewWidth: 1200,
  viewHeight: 800,
};

function installMemoryStorage(): void {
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

describe("миникарта", () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "localStorage");
  });

  it("масштаб и высота пропорциональны карте", () => {
    const box = minimapBox({ ...base, scale: 1, tx: 0, ty: 0 });
    expect(box.k).toBeCloseTo(0.3);
    expect(box.height).toBeCloseTo(90);
  });

  it("рамка видимой области обрезается по границам карты", () => {
    const box = minimapBox({ ...base, scale: 1, tx: 0, ty: 0 });
    // вид 1200×800 при масштабе 1 больше карты 600×300 → рамка во всю карту
    expect(box.view).toEqual({ x: 0, y: 0, w: 180, h: 90 });
  });

  it("при зуме 2 вид занимает половину карты и сдвигается вместе с панорамой", () => {
    const box = minimapBox({ ...base, scale: 2, tx: -60, ty: -30 });
    // left = 30, top = 15; правый край 600 → ширина вида 570 ед. = 171 px
    expect(box.view.x).toBeCloseTo(9);
    expect(box.view.y).toBeCloseTo(4.5);
    expect(box.view.w).toBeCloseTo(171);
    expect(box.view.h).toBeCloseTo(85.5);
  });

  it("чем больше зум, тем меньше рамка", () => {
    const wide = minimapBox({ ...base, scale: 1, tx: 0, ty: 0 });
    const tight = minimapBox({ ...base, scale: 4, tx: 0, ty: 0 });
    expect(tight.view.w).toBeLessThan(wide.view.w);
    expect(tight.view.h).toBeLessThan(wide.view.h);
  });

  it("минимальный размер рамки — 6 px даже на предельном зуме", () => {
    const box = minimapBox({ ...base, scale: 50, tx: -10000, ty: -10000 });
    expect(box.view.w).toBeGreaterThanOrEqual(6);
    expect(box.view.h).toBeGreaterThanOrEqual(6);
  });

  it("centerOn ставит точку карты в центр вида", () => {
    const { tx, ty } = centerOn(300, 150, 2, 1200, 800);
    const back = { x: (600 - tx) / 2, y: (400 - ty) / 2 };
    expect(back.x).toBeCloseTo(300);
    expect(back.y).toBeCloseTo(150);
  });

  it("по умолчанию миникарта развёрнута", () => {
    expect(loadMinimapCollapsed()).toBe(false);
  });

  it("запоминает свёрнутое состояние", () => {
    saveMinimapCollapsed(true);
    expect(loadMinimapCollapsed()).toBe(true);
    saveMinimapCollapsed(false);
    expect(loadMinimapCollapsed()).toBe(false);
  });
});
