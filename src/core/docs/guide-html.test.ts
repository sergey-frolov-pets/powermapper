import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { guideHref, renderGuideBody, renderGuidePage } from "./guide-html";

const guide = readFileSync(resolve(process.cwd(), "docs/guide.md"), "utf8");

describe("страница руководства", () => {
  it("ссылка шапки ведёт на /guide.html", () => {
    expect(guideHref()).toBe("/guide.html");
  });

  it("собирает заголовки, таблицу и не пропускает разметку наружу", () => {
    const html = renderGuideBody("# Заголовок\n\nТекст **жирный** и `код`.\n\n| A | B |\n|---|---|\n| 1 | <script> |\n");
    expect(html).toContain("<h1>Заголовок</h1>");
    expect(html).toContain("<strong>жирный</strong>");
    expect(html).toContain("<code>код</code>");
    expect(html).toContain("<table>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("текущее руководство покрывает шапку, библиотеку и презентацию", () => {
    const page = renderGuidePage(guide);
    expect(page).toContain("<h2>Шапка</h2>");
    expect(page).toContain("<h2>Библиотека</h2>");
    expect(page).toContain("<h2>Презентация</h2>");
    expect(page).toContain("<h2>Горячие клавиши</h2>");
    expect(page).toContain("lang=\"ru\"");
  });
});
