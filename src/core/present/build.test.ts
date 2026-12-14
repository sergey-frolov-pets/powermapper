import { describe, expect, it } from "vitest";
import { computeLayout } from "@/core/layout";
import { newDoc } from "@/core/model/doc";
import { buildPresentation } from "@/core/present/build";
import { worldToNorm } from "@/core/present/layout-camera";
import { activeTrack, sanitizePresentationDocument } from "@/core/present/model";
import { overlayTextFontSizeForBox } from "@/core/present/overlay-text";
import { THEMES } from "@/core/theme";

function sampleDoc() {
  const doc = newDoc("Демо");
  doc.meta.id = "map-1";
  doc.teams = [
    { id: "t1", label: "Штаб" },
    { id: "t2", label: "Поле" },
  ];
  doc.people = [
    { id: "p1", name: "Анна", title: "CEO", role: "E", influence: "L", team: "t1" },
    { id: "p2", name: "Борис", title: "CTO", role: "D", influence: "M", team: "t1" },
    { id: "p3", name: "Вера", title: "Lead", role: "A", influence: "S", team: "t2" },
  ];
  doc.relations = [
    { id: "r1", from: "p1", to: "p2", kind: "reports" },
    { id: "r2", from: "p2", to: "p3", kind: "influence", linkType: "mentor" },
  ];
  doc.linkStyles = [{ name: "mentor", color: "#0969da", style: "solid", label: "ментор", width: 1.5 }];
  return doc;
}

describe("buildPresentation", () => {
  it("строит обзор → команды → люди → связи", () => {
    const doc = sampleDoc();
    const layout = computeLayout(doc, THEMES.light);
    const presentation = buildPresentation(doc, layout, { maxPeople: 3 });
    const track = activeTrack(presentation);
    expect(track).not.toBeNull();
    expect(track!.viewpoints.length).toBeGreaterThanOrEqual(4);
    // syncTransitions держит кольцо: N переходов на N кадров (последний → первый).
    expect(track!.transitions.length).toBe(track!.viewpoints.length);
    expect(track!.overlays.length).toBe(track!.viewpoints.length);
    expect(sanitizePresentationDocument(presentation)).not.toBeNull();
  });

  it("ставит облачко рядом с человеком, а не в одной точке карты", () => {
    const doc = sampleDoc();
    const layout = computeLayout(doc, THEMES.light);
    const presentation = buildPresentation(doc, layout, { maxPeople: 3 });
    const track = activeTrack(presentation);
    const note = track?.overlays.find((item) => item.text.startsWith("Анна"));
    const card = layout.cards.find((item) => item.person.name === "Анна");
    expect(note).toBeTruthy();
    expect(card).toBeTruthy();
    const bounds = { width: layout.width, height: layout.height, origin: layout.origin };
    const center = worldToNorm(card!.x + card!.width / 2, card!.y + card!.height / 2, bounds);
    const noteCenter = { x: note!.x + note!.width / 2, y: note!.y + note!.height / 2 };
    const distance = Math.hypot(noteCenter.x - center.x, noteCenter.y - center.y);
    expect(distance).toBeGreaterThan(0.02);
    expect(distance).toBeLessThan(0.45);
    expect(note!.x).not.toBeCloseTo(0.36, 2);
  });

  it("на пустой карте оставляет один обзорный кадр", () => {
    const doc = newDoc("Пусто");
    const layout = computeLayout(doc, THEMES.light);
    const presentation = buildPresentation(doc, layout);
    const track = activeTrack(presentation);
    expect(track?.viewpoints).toHaveLength(1);
    expect(track?.transitions).toHaveLength(0);
  });
});
