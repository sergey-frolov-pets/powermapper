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
  it("берёт базу из package.json, без сборки и git даёт номер 0", () => {
    const v = resolveBuildVersion(fakeRepo({ version: "1.2.3" }));
    expect(v.base).toBe("v1.2.3");
    expect(v.label).toBe("v1.2.3·0");
    expect(v.build).toBe("0");
    expect(v.sha).toBe("local");
  });

  it("меняет метку при смене номера сборки CI", () => {
    const dir = fakeRepo({ version: "0.1.0" });
    process.env.APP_BUILD = "41";
    const first = resolveBuildVersion(dir);
    process.env.APP_BUILD = "42";
    const second = resolveBuildVersion(dir);
    expect(first.label).toBe("v0.1.0·41");
    expect(second.label).toBe("v0.1.0·42");
    expect(first.label).not.toBe(second.label);
  });

  it("падает обратно на GITHUB_RUN_NUMBER, если APP_BUILD не задан", () => {
    process.env.GITHUB_RUN_NUMBER = "512";
    const v = resolveBuildVersion(fakeRepo({ version: "0.1.0" }));
    expect(v.build).toBe("512");
    expect(v.label).toBe("v0.1.0·512");
  });

  it("собирает полную версию и подсказку из сборки, коммита и даты", () => {
    process.env.APP_BUILD = "77";
    process.env.GITHUB_SHA = "0deef1c9a8b7c6d5e4f3";
    const v = resolveBuildVersion(fakeRepo({ version: "0.1.0" }));
    expect(v.sha).toBe("0deef1c");
    expect(v.full).toBe("v0.1.0+77.0deef1c");
    expect(v.title).toContain("сборка 77");
    expect(v.title).toContain("коммит 0deef1c");
    expect(v.date).toMatch(/^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}$/);
  });

  it("не падает без git, без package.json.version и без окружения", () => {
    const v = resolveBuildVersion(fakeRepo({}));
    expect(v.base).toBe("v0.0.0");
    expect(v.sha).toBe("local");
    expect(v.build).toBe("0");
  });
});
