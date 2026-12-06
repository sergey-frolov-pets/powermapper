import { describe, expect, it } from "vitest";
import { newDoc } from "@/core/model/doc";
import { exportMmd, hasManualPositions, mmdPositionWarning } from "@/core/files/mmd-profile";

describe("mmd-profile", () => {
  it("code2graph без координат, coords — с x/y", () => {
    const doc = newDoc("Тест");
    doc.people = [{ id: "p1", name: "Анна" }];
    doc.positions = { p1: { x: 10, y: 20, pinned: true } };
    expect(hasManualPositions(doc)).toBe(true);
    expect(exportMmd(doc, "code2graph")).not.toMatch(/\bx=/);
    expect(exportMmd(doc, "powermap+coords")).toMatch(/x=10/);
    expect(mmdPositionWarning(doc, "code2graph")).toMatch(/не сохранятся/);
    expect(mmdPositionWarning(doc, "powermap+coords")).toBeNull();
  });
});
