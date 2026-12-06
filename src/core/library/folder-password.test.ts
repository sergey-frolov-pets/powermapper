import { describe, expect, it } from "vitest";
import {
  folderHasPassword,
  sealFolderPassword,
  verifyFolderPassword,
} from "@/core/library/folder-password";

describe("пароль папки", () => {
  it("seal/verify", async () => {
    const seal = await sealFolderPassword("секрет");
    expect(seal.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(seal.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await verifyFolderPassword("секрет", seal)).toBe(true);
    expect(await verifyFolderPassword("не то", seal)).toBe(false);
    expect(folderHasPassword({ passwordHash: seal.hash, passwordSalt: seal.salt })).toBe(true);
    expect(folderHasPassword({})).toBe(false);
  });

  it("пустой пароль нельзя запечатать", async () => {
    await expect(sealFolderPassword("   ")).rejects.toThrow(/пустой/i);
  });
});
