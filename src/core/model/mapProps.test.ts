import { describe, expect, it } from "vitest";
import { newDoc } from "./doc";
import { applyMapProps, exportMapProps, parseMapProps } from "./mapProps";
import { DEFAULT_STRIP } from "./strip";

describe("свойства карты", () => {
  it("экспорт и импорт переносят мета и полосу, людей не трогают", () => {
    const source = newDoc("Альфа");
    source.meta.company = "Ромашка";
    source.meta.author = "Анна";
    source.strip = { counterpart: false, sections: [] };
    source.comms = true;
    source.legend = { on: false };
    source.linkStyles = [
      { name: "mentor", color: "#0969da", style: "dash", label: "ментор", width: 1.5 },
    ];

    const other = newDoc("Бета");
    other.meta.id = "keep-me";
    other.people = [{ id: "a", name: "Аня" }];

    const parsed = parseMapProps(JSON.parse(JSON.stringify(exportMapProps(source))));
    expect(parsed).not.toBeNull();
    const next = applyMapProps(other, parsed!);
    expect(next.meta.id).toBe("keep-me");
    expect(next.meta.title).toBe("Альфа");
    expect(next.meta.company).toBe("Ромашка");
    expect(next.meta.author).toBe("Анна");
    expect(next.strip.counterpart).toBe(false);
    expect(next.strip.sections).toEqual([]);
    expect(next.comms).toBe(true);
    expect(next.legend.on).toBe(false);
    expect(next.linkStyles).toEqual(source.linkStyles);
    expect(next.people).toEqual([{ id: "a", name: "Аня" }]);
  });

  it("из полного документа забирает полосу и название", () => {
    const doc = newDoc("Гамма");
    doc.strip = { ...DEFAULT_STRIP, counterpart: false };
    const parsed = parseMapProps(doc);
    expect(parsed?.strip?.counterpart).toBe(false);
    expect(parsed?.meta?.title).toBe("Гамма");
  });

  it("отклоняет мусор", () => {
    expect(parseMapProps(null)).toBeNull();
    expect(parseMapProps("strip")).toBeNull();
    expect(parseMapProps({ kind: "other" })).toBeNull();
  });
});
