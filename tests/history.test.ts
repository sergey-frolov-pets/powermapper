import { describe, expect, it } from "vitest";
import { DocHistory } from "@/core/history";

describe("DocHistory", () => {
  it("откатывает и возвращает шаги в исходном порядке", () => {
    const h = new DocHistory<string>(10);
    h.commit("v1", "a"); // сейчас v2
    h.commit("v2", "b"); // сейчас v3
    expect(h.depth).toBe(2);
    expect(h.undoLabel).toBe("b");
    expect(h.undo("v3")?.doc).toBe("v2");
    expect(h.undo("v2")?.doc).toBe("v1");
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(true);
    expect(h.redo("v1")?.doc).toBe("v2");
    expect(h.redo("v2")?.doc).toBe("v3");
  });

  it("пустая история ничего не откатывает", () => {
    const h = new DocHistory<string>();
    expect(h.undo("v1")).toBeNull();
    expect(h.redo("v1")).toBeNull();
  });

  it("новое действие после undo обрезает redo", () => {
    const h = new DocHistory<string>(10);
    h.commit("v1", "a");
    h.undo("v2");
    expect(h.canRedo).toBe(true);
    h.commit("v1", "c");
    expect(h.canRedo).toBe(false);
  });

  it("держит лимит: старые шаги вытесняются", () => {
    const h = new DocHistory<string>(3);
    for (const n of [1, 2, 3, 4, 5]) h.commit(`v${n}`, `шаг ${n}`);
    expect(h.depth).toBe(3);
    expect(h.undoLabel).toBe("шаг 5");
  });

  it("reset стирает обе ветки", () => {
    const h = new DocHistory<string>(10);
    h.commit("v1", "a");
    h.undo("v2");
    h.reset();
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
  });

  it("проверяет лимит", () => {
    expect(() => new DocHistory<string>(0)).toThrow();
    expect(() => new DocHistory<string>(1.5)).toThrow();
  });
});
