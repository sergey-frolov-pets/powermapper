import { describe, expect, it } from "vitest";
import { shouldStopAfterDwell } from "@/composables/usePresentationPlayback";

describe("shouldStopAfterDwell", () => {
  it("останавливает на последнем кадре без repeat", () => {
    expect(shouldStopAfterDwell(false, 2, 3)).toBe(true);
    expect(shouldStopAfterDwell(false, 1, 3)).toBe(false);
    expect(shouldStopAfterDwell(true, 2, 3)).toBe(false);
  });
});
