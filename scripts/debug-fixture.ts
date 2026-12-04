import { readFileSync } from "node:fs";
import { parseMermaid } from "../src/core/parse/adapter";

const doc = parseMermaid(readFileSync("tests/fixtures/04-influence.powermap", "utf8")).doc!;
console.log("people", doc.people.length);
console.log(doc.people.map((p) => `${p.id} = ${p.name}`).join(" | "));
console.log("relations", doc.relations.length);
console.log(
  doc.relations
    .filter((r) => r.kind === "influence")
    .map((r) => `${r.from}>${r.to}:${r.label ?? ""}`)
    .join(" | "),
);
