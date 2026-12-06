import { describe, expect, it } from "vitest";
import { nudgeCardMoves, nudgeDelta, NUDGE_STEP, NUDGE_STEP_LARGE } from "@/core/a11y/nudge";
import type { PlacedCard } from "@/core/layout";

function card(id: string, x: number, y: number): PlacedCard {
  return {
    id,
    x,
    y,
    width: 10,
    height: 10,
    depth: 0,
    pinned: false,
    person: { id, name: id },
  };
}

describe("nudge", () => {
  it("шаг и Shift", () => {
    expect(nudgeDelta("ArrowLeft")).toEqual({ dx: -NUDGE_STEP, dy: 0 });
    expect(nudgeDelta("ArrowUp", true)).toEqual({ dx: 0, dy: -NUDGE_STEP_LARGE });
  });

  it("сдвигает только выбранные", () => {
    const moves = nudgeCardMoves(
      [card("a", 10, 20), card("b", 30, 40)],
      ["b"],
      8,
      -8,
    );
    expect(moves).toEqual([{ id: "b", x: 38, y: 32 }]);
  });
});
