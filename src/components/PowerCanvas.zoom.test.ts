// @vitest-environment jsdom
/** Кнопки зума «−»/«+» по краям поля процента. */
import { createApp, h, nextTick, type App } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import PowerCanvas from "@/components/PowerCanvas.vue";
import { computeLayout } from "@/core/layout/layout";
import { newDoc } from "@/core/model/doc";

class NoopResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver ??= NoopResizeObserver as unknown as typeof ResizeObserver;

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
});

import { useAppLocale } from "@/composables/useAppLocale";

async function mountCanvas(): Promise<HTMLElement> {
  useAppLocale().setLocale("ru");
  const doc = newDoc("zoom");
  host = document.createElement("div");
  document.body.appendChild(host);
  app = createApp({ render: () => h(PowerCanvas, { doc, layout: computeLayout(doc) }) });
  app.mount(host);
  await nextTick();
  return host;
}

function percentOf(root: HTMLElement): string {
  return (root.querySelector("input.zoom") as HTMLInputElement).value;
}

function stepButton(root: HTMLElement, dir: "Увеличить" | "Уменьшить"): HTMLButtonElement {
  return root.querySelector(`button[aria-label="${dir} масштаб"]`) as HTMLButtonElement;
}

describe("зум: стрелки по краям процента", () => {
  it("«+» справа увеличивает масштаб шагом 25%", async () => {
    const root = await mountCanvas();
    expect(percentOf(root)).toBe("100%");
    stepButton(root, "Увеличить").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();
    expect(percentOf(root)).toBe("125%");
  });

  it("«−» слева уменьшает масштаб", async () => {
    const root = await mountCanvas();
    stepButton(root, "Уменьшить").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();
    expect(percentOf(root)).toBe("80%");
  });

  it("шаг упирается в границы 25…250%", async () => {
    const root = await mountCanvas();
    const minus = stepButton(root, "Уменьшить");
    for (let i = 0; i < 20; i += 1) {
      minus.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await nextTick();
    }
    expect(percentOf(root)).toBe("25%");
  });
});
