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

  it("рисует только картинки из /guide и не берёт чужой адрес", () => {
    const html = renderGuideBody("![Новая карта](/guide/btn-new.png)\n\n![Схема](/guide/canvas.png)\n\n![чужое](https://evil.example/a.png)\n");
    expect(html).toContain('<img class="icon" src="/guide/btn-new.png" alt="Новая карта">');
    expect(html).toContain('<img src="/guide/canvas.png" alt="Схема">');
    expect(html).not.toContain('href="https://evil.example/a.png"');
    expect(html.match(/<img /g)).toHaveLength(2);
  });

  it("текущее руководство покрывает карту, библиотеку и презентацию", () => {
    const page = renderGuidePage(guide);
    expect(page).not.toContain("<h2>Шапка</h2>");
    expect(page).toContain("<h2>Карта</h2>");
    expect(page).toContain('src="/guide/sidebar.png"');
    expect(page).toContain("<h2>Библиотека</h2>");
    expect(page).toContain("<h2>Презентация</h2>");
    expect(page).toContain("<h2>Горячие клавиши</h2>");
    expect(page).toContain("lang=\"ru\"");
    expect(page).toContain("guide-warn");
    expect(page).toContain("Очистка данных сайта стирает библиотеку");
  });

  it("строка !! становится жирным предупреждением", () => {
    const html = renderGuideBody("!! Держите ZIP снаружи.\n");
    expect(html).toContain('class="guide-warn"');
    expect(html).toContain("Держите ZIP снаружи.");
    expect(html).toContain("guide-warn-icon");
  });
});
