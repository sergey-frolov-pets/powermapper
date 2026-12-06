import { describe, expect, it } from "vitest";
import {
  buildFolderTree,
  isFolderNameTaken,
  rootDocs,
  uniqueFolderName,
  wouldCreateCycle,
  type LibraryFolder,
} from "@/core/library/folders";

const folders: LibraryFolder[] = [
  { id: "root-a", name: "Клиенты", parentId: null, createdAt: 1 },
  { id: "child", name: "ACME", parentId: "root-a", createdAt: 2 },
  { id: "root-b", name: "Внутренние", parentId: null, createdAt: 3 },
];

describe("папки библиотеки", () => {
  it("уникальность имени среди соседей", () => {
    expect(isFolderNameTaken("Клиенты", folders, null)).toBe(true);
    expect(isFolderNameTaken("ACME", folders, "root-a")).toBe(true);
    expect(isFolderNameTaken("ACME", folders, null)).toBe(false);
    expect(uniqueFolderName("Клиенты", folders, null)).toBe("Клиенты (2)");
  });

  it("ловит цикл при переносе", () => {
    expect(wouldCreateCycle(folders, "root-a", "child")).toBe(true);
    expect(wouldCreateCycle(folders, "child", "root-b")).toBe(false);
    expect(wouldCreateCycle(folders, "child", null)).toBe(false);
  });

  it("строит дерево и корневые карты", () => {
    const docs = [
      { id: "d1", title: "A", folderId: "child", updatedAt: 1, hasPresentation: true },
      { id: "d2", title: "B", folderId: null, updatedAt: 2, hasPresentation: false },
    ];
    const tree = buildFolderTree(folders, docs);
    expect(tree.map((n) => n.folder.name)).toEqual(["Внутренние", "Клиенты"]);
    const clients = tree.find((n) => n.folder.id === "root-a");
    expect(clients?.children[0]?.folder.name).toBe("ACME");
    expect(clients?.children[0]?.docs.map((d) => d.title)).toEqual(["A"]);
    expect(rootDocs(docs).map((d) => d.title)).toEqual(["B"]);
  });
});
