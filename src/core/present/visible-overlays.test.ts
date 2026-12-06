import { describe, expect, it } from "vitest";
import { createPresentation, createPresentationId } from "@/core/present/model";
import { noteTextOf, visibleOverlays } from "@/core/present/visible-overlays";
import type { PresentationOverlay, Viewpoint } from "@/core/present/types";

function textOverlay(ownerId: string, text: string): PresentationOverlay {
  return {
    id: createPresentationId("ov"),
    owner: { kind: "viewpoint", id: ownerId },
    shape: "text",
    x: 0.3,
    y: 0.1,
    width: 0.2,
    height: 0.1,
    text,
    backing: "bubble",
    bubbleShape: "rectangle",
    cornerRadius: 0.3,
    tailX: 0.1,
    tailY: 1.1,
    arrowKind: "straight",
    arrowForm: "line",
    arrowDirection: "down",
    rotation: 0,
    mark: "warning",
    arrowHead: "end",
    stroke: "",
    fill: "",
    textColor: "",
    font: "sans",
    line: "solid",
  };
}

function vp(): Viewpoint {
  return {
    id: createPresentationId("vp"),
    anchor: { x: 0.5, y: 0.5 },
    scale: 1,
    dwellMs: 1000,
    effects: [],
  };
}

describe("visibleOverlays", () => {
  it("показывает заметки текущего viewpoint в dwell", () => {
    const doc = createPresentation("t");
    const track = doc.tracks[0]!;
    const a = vp();
    const b = vp();
    track.viewpoints = [a, b];
    track.overlays = [textOverlay(a.id, "Обзор"), textOverlay(b.id, "Команда")];
    expect(noteTextOf(visibleOverlays(track, 0, "dwell", 0))).toBe("Обзор");
    expect(noteTextOf(visibleOverlays(track, 1, "dwell", 0))).toBe("Команда");
    expect(visibleOverlays(track, 0, "travel", 0)).toEqual([]);
  });
});
