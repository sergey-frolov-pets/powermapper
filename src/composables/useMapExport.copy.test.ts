// @vitest-environment jsdom

import { ref } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/core/render/svg", () => ({
  renderSvg: vi.fn(() => "<svg width=\"10\" height=\"10\"></svg>"),
}));

vi.mock("@/core/export/raster", () => ({
  rasterizeSvgToPng: vi.fn(async () => new Blob(["png"], { type: "image/png" })),
  resizeSvgExport: (svg: string) => svg,
  scaleSvgExport: (svg: string) => svg,
}));

import { rasterizeSvgToPng } from "@/core/export/raster";
import { useMapExport } from "./useMapExport";

function harness(say: (msg: string) => void) {
  return useMapExport({
    doc: ref({ meta: { title: "Демо" } } as never),
    layout: ref({ width: 10, height: 10 } as never),
    themeTokens: ref({} as never),
    cardView: ref("full"),
    say,
  });
}

describe("useMapExport.copyPng", () => {
  beforeEach(() => {
    vi.mocked(rasterizeSvgToPng).mockClear();
  });

  it("кладёт PNG карты в буфер обмена", async () => {
    const write = vi.fn(async (_items: unknown) => {});
    vi.stubGlobal(
      "ClipboardItem",
      class ClipboardItem {
        constructor(public data: Record<string, Promise<Blob> | Blob>) {}
      },
    );
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { write },
    });
    const say = vi.fn();
    await harness(say).copyPng({ scale: 2, transparent: true, size: null });
    expect(rasterizeSvgToPng).toHaveBeenCalledWith("<svg width=\"10\" height=\"10\"></svg>", { scale: 2 });
    expect(write).toHaveBeenCalledOnce();
    const payload = write.mock.calls[0]?.[0] as { data: Record<string, Promise<Blob>> }[] | undefined;
    const png = payload?.[0]?.data["image/png"];
    await expect(png).resolves.toBeInstanceOf(Blob);
    expect(say).toHaveBeenLastCalledWith("PNG скопирован в буфер");
  });

  it("сообщает, если буфер недоступен", async () => {
    vi.stubGlobal("ClipboardItem", undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
    const say = vi.fn();
    await harness(say).copyPng();
    expect(say).toHaveBeenCalledWith("Буфер обмена недоступен");
    expect(rasterizeSvgToPng).not.toHaveBeenCalled();
  });
});
