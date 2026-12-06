import { describe, expect, it } from "vitest";
import { createPresentation } from "@/core/present/model";
import { presentationHtmlFileName, renderPresentationHtml } from "@/core/present/html-export";

describe("html-export", () => {
  it("собирает автономный HTML с треком и плеером", () => {
    const doc = createPresentation("Демо");
    const track = doc.tracks[0]!;
    track.viewpoints = [
      {
        id: "vp1",
        anchor: { x: 0.5, y: 0.5 },
        scale: 1,
        dwellMs: 1000,
        effects: [],
      },
    ];
    const html = renderPresentationHtml({
      title: "Карта",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="80"><rect width="100" height="80" fill="#fff"/></svg>',
      track,
      imageWidth: 100,
      imageHeight: 80,
      theme: { background: "#fff", text: "#111", accent: "#0969da", surface: "#f6f8fa" },
    });
    expect(html).toContain("pm-track");
    expect(html).toContain("contenteditable");
    expect(html).toContain("Play");
    expect(presentationHtmlFileName("Моя карта")).toBe("Моя карта.html");
  });
});
