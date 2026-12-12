import { describe, expect, it } from "vitest";
import { FULL_PAD_X, measureCard } from "./card";
import { textWidth } from "./text";

/**
 * Реальная ширина system-ui в Chromium (measureText), px.
 * Ниже этих чисел боковое поле FULL_PAD_X съедается глифами.
 */
const PAINTED: Array<{ text: string; size: number; weight: "regular" | "bold"; ink: number }> = [
  { text: "Операционный директор", size: 10, weight: "regular", ink: 126 },
  { text: "Финансовый директор", size: 10, weight: "regular", ink: 112 },
  { text: "Генеральный директор", size: 10, weight: "regular", ink: 115 },
  { text: "Руководитель разработки", size: 10, weight: "regular", ink: 128 },
  { text: "Пётр Сидоров", size: 12, weight: "bold", ink: 81 },
];

describe("ширина кириллицы", () => {
  it("таблица не уже system-ui, у должности остаются боковые поля", () => {
    for (const row of PAINTED) {
      expect(textWidth(row.text, row.size, row.weight), row.text).toBeGreaterThanOrEqual(row.ink);
    }
    const card = measureCard({
      id: "ops",
      name: "Пётр Сидоров",
      title: "Операционный директор",
    });
    expect(card.width).toBeGreaterThanOrEqual(126 + FULL_PAD_X * 2);
  });
});
