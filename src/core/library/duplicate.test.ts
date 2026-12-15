import { describe, expect, it } from "vitest";
import { newDoc } from "@/core/model/doc";
import type { LibraryFolder } from "@/core/library/folders";
import { cloneMapDoc, planFolderDuplicate, type LibraryDocName } from "@/core/library/duplicate";

function folder(id: string, name: string, parentId: string | null, hash?: string): LibraryFolder {
  return {
    id,
    name,
    parentId,
    createdAt: 1,
    passwordSalt: hash ? "salt" : null,
    passwordHash: hash ?? null,
  };
}

describe("cloneMapDoc", () => {
  it("меняет id и имя и не трогает исходную карту", () => {
    const source = newDoc("Совет");
    source.people = [{ id: "p1", name: "Анна" } as never];
    const copy = cloneMapDoc(source, "new-id", "Совет (2)");
    expect(copy.meta.id).toBe("new-id");
    expect(copy.meta.title).toBe("Совет (2)");
    expect(copy.people).toEqual(source.people);
    expect(source.meta.id).not.toBe("new-id");
    copy.people[0]!.name = "Борис";
    expect(source.people[0]!.name).toBe("Анна");
  });
});

describe("planFolderDuplicate", () => {
  const folders = [
    folder("root", "Клиенты", null, "hash"),
    folder("child", "Архив", "root"),
    folder("other", "Клиенты", "elsewhere"),
  ];
  const docs: LibraryDocName[] = [
    { id: "m1", title: "Совет", folderId: "root" },
    { id: "m2", title: "Совет", folderId: "child" },
    { id: "m3", title: "Чужая", folderId: null },
  ];

  it("кладёт копию рядом, сохраняет дерево и пароль", () => {
    let n = 0;
    const plan = planFolderDuplicate(folders, docs, "root", () => `n${++n}`, 50);
    expect(plan).not.toBeNull();
    expect(plan!.folders.map((item) => item.name)).toEqual(["Клиенты (2)", "Архив"]);
    expect(plan!.folders[0]).toMatchObject({
      id: "n1",
      parentId: null,
      createdAt: 50,
      passwordHash: "hash",
      passwordSalt: "salt",
    });
    expect(plan!.folders[1]).toMatchObject({ id: "n2", parentId: "n1" });
    expect(plan!.docs).toEqual([
      { sourceId: "m1", folderId: "n1", title: "Совет (2)" },
      { sourceId: "m2", folderId: "n2", title: "Совет (3)" },
    ]);
  });

  it("неизвестная папка не даёт план", () => {
    expect(planFolderDuplicate(folders, docs, "missing", () => "x")).toBeNull();
  });
});
