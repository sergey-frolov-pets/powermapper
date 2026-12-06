import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveBuildVersion } from "../scripts/version";

const ENV_KEYS = ["APP_BUILD", "GITHUB_RUN_NUMBER", "GITHUB_SHA"] as const;
const saved = new Map<string, string | undefined>();

beforeEach(() => {
  for (const key of ENV_KEYS) {
    saved.set(key, process.env[key]);
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = saved.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function fakeRepo(pkg: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), "powermap-version-"));
  writeFileSync(join(dir, "package.json"), JSON.stringify(pkg));
  return dir;
}

describe("resolveBuildVersion", () => {
  it("метка — semver X.Y.Z из package.json, без суффикса сборки", () => {
    const v = resolveBuildVersion(fakeRepo({ version: "1.2.3" }));
    expect(v.base).toBe("v1.2.3");
    expect(v.label).toBe("v1.2.3");
    expect(v.build).toBe("0");
    expect(v.sha).toBe("local");
  });

  it("номер сборки CI меняет полную версию, но не короткую метку", () => {
    const dir = fakeRepo({ version: "0.2.1" });
    process.env.APP_BUILD = "41";
    const first = resolveBuildVersion(dir);
    process.env.APP_BUILD = "42";
    const second = resolveBuildVersion(dir);
    expect(first.label).toBe("v0.2.1");
    expect(second.label).toBe("v0.2.1");
    expect(first.full).toBe("v0.2.1+41.local");
    expect(second.full).toBe("v0.2.1+42.local");
    expect(first.full).not.toBe(second.full);
  });

  it("падает обратно на GITHUB_RUN_NUMBER, если APP_BUILD не задан", () => {
    process.env.GITHUB_RUN_NUMBER = "512";
    const v = resolveBuildVersion(fakeRepo({ version: "0.2.1" }));
    expect(v.build).toBe("512");
    expect(v.label).toBe("v0.2.1");
    expect(v.full).toBe("v0.2.1+512.local");
  });

  it("собирает полную версию и подсказку из сборки, коммита и даты", () => {
    process.env.APP_BUILD = "77";
    process.env.GITHUB_SHA = "0deef1c9a8b7c6d5e4f3";
    const v = resolveBuildVersion(fakeRepo({ version: "0.2.1" }));
    expect(v.sha).toBe("0deef1c");
    expect(v.label).toBe("v0.2.1");
    expect(v.full).toBe("v0.2.1+77.0deef1c");
    expect(v.title).toContain("сборка 77");
    expect(v.title).toContain("коммит 0deef1c");
    expect(v.date).toMatch(/^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}$/);
  });

  it("не падает без git, без package.json.version и без окружения", () => {
    const v = resolveBuildVersion(fakeRepo({}));
    expect(v.base).toBe("v0.0.0");
    expect(v.label).toBe("v0.0.0");
    expect(v.sha).toBe("local");
    expect(v.build).toBe("0");
  });
});
