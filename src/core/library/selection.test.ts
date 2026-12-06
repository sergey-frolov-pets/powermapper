import { describe, expect, it } from "vitest";
import { clearSelection, collectDocIds, isSelected, selectOnly, toggleId } from "@/core/library/selection";

describe("library selection", () => {
  it("toggle добавляет и снимает", () => {
    expect(toggleId([], "a")).toEqual(["a"]);
    expect(toggleId(["a"], "a")).toEqual([]);
    expect(toggleId(["a"], "b")).toEqual(["a", "b"]);
  });

  it("selectOnly / clear / isSelected", () => {
    expect(selectOnly("x")).toEqual(["x"]);
    expect(clearSelection()).toEqual([]);
    expect(isSelected(["a", "b"], "b")).toBe(true);
    expect(isSelected(["a"], "b")).toBe(false);
  });

  it("collectDocIds обходит дерево", () => {
    const ids = collectDocIds([{ id: "r1" }], [
      {
        docs: [{ id: "d1" }],
        children: [{ docs: [{ id: "d2" }], children: [] }],
      },
    ]);
    expect(ids).toEqual(["r1", "d1", "d2"]);
  });
});
