import { describe, expect, it } from "vitest";
import type { Person } from "@/core/model/doc";
import type { PhotoIndex } from "./index-files";
import { applyManualMatches, suggestPhotoMatches } from "./match";

function person(partial: Partial<Person> & { id: string; name: string }): Person {
  return { ...partial };
}

function index(names: string[]): PhotoIndex {
  return {
    source: "folder",
    label: "photos",
    entries: names.map((path) => {
      const fileName = path.split("/").pop() || path;
      const stem = fileName.replace(/\.[^.]+$/, "").toLowerCase();
      return {
        path,
        fileName,
        stem,
        nameKey: fileName.toLowerCase(),
        blob: new Blob([path], { type: "image/jpeg" }),
        mime: "image/jpeg",
      };
    }),
  };
}

describe("suggestPhotoMatches", () => {
  it("сначала колонка photo", () => {
    const people = [
      person({ id: "p1", name: "Иванов", fields: { photo: "custom.jpg" } }),
      person({ id: "p2", name: "Петрова" }),
    ];
    const plan = suggestPhotoMatches(people, index(["custom.jpg", "p2.png", "other.webp"]));
    expect(plan.rows[0]).toMatchObject({
      personId: "p1",
      photoPath: "custom.jpg",
      reason: "photo-column",
    });
    expect(plan.rows[1]).toMatchObject({ personId: "p2", photoPath: "p2.png", reason: "id" });
    expect(plan.unused).toEqual(["other.webp"]);
    expect(plan.matched).toBe(2);
  });

  it("матчит по транслиту имени", () => {
    const people = [person({ id: "x1", name: "Иван Петров" })];
    const plan = suggestPhotoMatches(people, index(["ivan-petrov.jpg"]));
    expect(plan.rows[0]?.photoPath).toBe("ivan-petrov.jpg");
    expect(plan.rows[0]?.reason).toBe("name");
  });

  it("не отдаёт один файл двум карточкам", () => {
    const people = [
      person({ id: "a", name: "Ann", fields: { photo: "shared.jpg" } }),
      person({ id: "shared", name: "Shared" }),
    ];
    const plan = suggestPhotoMatches(people, index(["shared.jpg"]));
    expect(plan.matched).toBe(1);
    expect(plan.rows.filter((r) => r.photoPath === "shared.jpg")).toHaveLength(1);
  });
});

describe("applyManualMatches", () => {
  it("ставит и снимает вручную", () => {
    const idx = index(["a.jpg", "b.jpg"]);
    const people = [person({ id: "p1", name: "A" }), person({ id: "p2", name: "B" })];
    const auto = suggestPhotoMatches(people, idx);
    const next = applyManualMatches(auto, idx, { p1: "b.jpg", p2: null });
    expect(next.rows.find((r) => r.personId === "p1")).toMatchObject({
      photoPath: "b.jpg",
      reason: "manual",
    });
    expect(next.rows.find((r) => r.personId === "p2")?.photoPath).toBeNull();
    expect(next.unused).toContain("a.jpg");
  });
});
