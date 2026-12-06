import { describe, expect, it } from "vitest";
import { safeFileBase } from "@/core/files/fs-access";

describe("fs-access", () => {
  it("чистит имя файла", () => {
    expect(safeFileBase("Карта: А/Б", "map")).toBe("Карта А Б");
    expect(safeFileBase("   ", "map")).toBe("map");
  });
});
