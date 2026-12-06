import { describe, expect, it } from "vitest";
import { newDoc } from "@/core/model/doc";
import { parsePowermapJson, serializePowermapJson } from "@/core/files/powermap-json";

describe("powermap-json", () => {
  it("round-trip через serialize/parse", () => {
    const doc = newDoc("JSON");
    doc.people = [{ id: "a", name: "Аня" }];
    const again = parsePowermapJson(serializePowermapJson(doc));
    expect(again.meta.title).toBe("JSON");
    expect(again.people[0]?.name).toBe("Аня");
  });

  it("отклоняет мусор", () => {
    expect(() => parsePowermapJson("not-json")).toThrow(/JSON/);
  });
});
