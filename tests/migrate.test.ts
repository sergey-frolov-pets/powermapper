import { describe, expect, it } from "vitest";
import { DocError, migrateDoc, newDoc, SCHEMA_VERSION } from "@/core/model/doc";

describe("migrateDoc", () => {
  it("пропускает актуальный документ без миграции", () => {
    const doc = newDoc("Тест");
    const { doc: out, migratedFrom } = migrateDoc(doc);
    expect(migratedFrom).toBeNull();
    expect(out.meta.title).toBe("Тест");
  });

  it("поднимает документ без схемы (v0)", () => {
    const legacy = {
      people: [{ id: "a", name: "Анна" }],
      relations: [],
      title: "Старая карта",
    };
    const { doc, migratedFrom } = migrateDoc(legacy);
    expect(migratedFrom).toBe(0);
    expect(doc.schemaVersion).toBe(SCHEMA_VERSION);
    expect(doc.people).toHaveLength(1);
    expect(doc.positions).toEqual({});
  });

  it("отказывает документу из будущего", () => {
    expect(() => migrateDoc({ schemaVersion: SCHEMA_VERSION + 1 })).toThrow(DocError);
  });

  it("отказывает мусору", () => {
    expect(() => migrateDoc(null)).toThrow(DocError);
    expect(() => migrateDoc([1, 2])).toThrow(DocError);
    expect(() => migrateDoc({ schemaVersion: 1, people: "нет" })).toThrow(DocError);
  });
});
