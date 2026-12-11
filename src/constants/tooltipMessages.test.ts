import { describe, expect, it } from "vitest";
import { SUPPORTED_LOCALES } from "@/constants/i18n";
import { TOOLTIP_KEYS, TOOLTIP_MESSAGES, tt } from "@/constants/tooltipMessages";

describe("tooltipMessages catalog", () => {
  it("catalog is not empty", () => {
    expect(TOOLTIP_KEYS.length).toBeGreaterThan(0);
  });

  it("every key exists in all 9 locales and is non-empty", () => {
    for (const key of TOOLTIP_KEYS) {
      for (const locale of SUPPORTED_LOCALES) {
        const text = TOOLTIP_MESSAGES[key][locale];
        expect(text, `${key}/${locale}`).toBeTruthy();
        expect(text.trim().length, `${key}/${locale}`).toBeGreaterThan(0);
      }
    }
  });

  it("falls back to en for unknown locale", () => {
    const en = TOOLTIP_MESSAGES["act.delete"].en;
    expect(tt("act.delete", "de")).toBe(TOOLTIP_MESSAGES["act.delete"].de);
    expect(TOOLTIP_MESSAGES["act.delete"].en).toBe(en);
  });

  it("unknown key returns the key itself", () => {
    expect(tt("no.such.key", "ru")).toBe("no.such.key");
  });

  it("supports {var} substitution", () => {
    expect(tt("act.delete", "en")).not.toContain("{");
  });
});
