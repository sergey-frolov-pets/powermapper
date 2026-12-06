import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parsePowermap } from "@/vendor/code2graph/engines/powermap";
import { parseMermaid } from "@/core/parse/adapter";
import { exportMmd, type MmdProfile } from "@/core/files/mmd-profile";
import {
  fingerprintDoc,
  fingerprintWithoutPositions,
} from "@/core/files/mmd-contract";
import type { PowerMapDoc } from "@/core/model/doc";

const FIXTURE = "tests/fixtures/03-teams.powermap";
const GOLDEN: Record<MmdProfile, string> = {
  code2graph: "tests/fixtures/mmd/contract-teams.code2graph.mmd",
  "powermap+coords": "tests/fixtures/mmd/contract-teams.coords.mmd",
};

const CONTRACT_POSITIONS: PowerMapDoc["positions"] = {
  ceo: { x: 120, y: 40 },
  sales: { x: 280, y: 40, pinned: false },
  cfo: { x: 120, y: 200 },
  ops: { x: 280, y: 200 },
  dev: { x: 440, y: 200 },
};

function loadContractDoc(): PowerMapDoc {
  const src = readFileSync(FIXTURE, "utf8");
  const res = parseMermaid(src);
  if (!res.ok || !res.doc) throw new Error("не разобрали фикстуру команд");
  const doc = structuredClone(res.doc);
  doc.positions = { ...CONTRACT_POSITIONS };
  return doc;
}

describe("контракт .mmd (BL-146)", () => {
  it("golden обоих профилей совпадает с экспортом", () => {
    const doc = loadContractDoc();
    for (const profile of ["code2graph", "powermap+coords"] as const) {
      const got = exportMmd(doc, profile);
      const want = readFileSync(GOLDEN[profile], "utf8");
      expect(got).toBe(want);
    }
  });

  it("vendor parsePowermap: 0 ошибок на обоих профилях", () => {
    const doc = loadContractDoc();
    for (const profile of ["code2graph", "powermap+coords"] as const) {
      const text = exportMmd(doc, profile);
      const res = parsePowermap(text);
      expect(res.ok, `${profile}: ${res.errors.map((e) => e.message).join("; ")}`).toBe(true);
      expect(res.errors).toHaveLength(0);
      expect(res.value?.people.length).toBe(doc.people.length);
      expect(res.value?.teams.length).toBe(doc.teams.length);
    }
  });

  it("round-trip code2graph: люди/связи/команды без потерь (позиции не пишутся)", () => {
    const doc = loadContractDoc();
    const text = exportMmd(doc, "code2graph");
    expect(text).not.toMatch(/\bx=\d/);
    const back = parseMermaid(text);
    expect(back.ok).toBe(true);
    expect(fingerprintWithoutPositions(back.doc!)).toEqual(fingerprintWithoutPositions(doc));
    expect(Object.keys(back.doc!.positions)).toHaveLength(0);
  });

  it("round-trip powermap+coords: люди/связи/команды и позиции", () => {
    const doc = loadContractDoc();
    const text = exportMmd(doc, "powermap+coords");
    expect(text).toMatch(/\bx=120\b/);
    expect(text).toMatch(/\bpin=0\b/);
    const vendor = parsePowermap(text);
    expect(vendor.ok).toBe(true);
    expect(Object.keys(vendor.value?.positions ?? {})).toHaveLength(5);

    const back = parseMermaid(text);
    expect(back.ok).toBe(true);
    expect(fingerprintDoc(back.doc!)).toEqual(fingerprintDoc(doc));
  });
});
