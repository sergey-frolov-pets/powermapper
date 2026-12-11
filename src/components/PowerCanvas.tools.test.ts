// @vitest-environment jsdom
/** Панель с замком: кнопки-тумблеры без подписей, но с подсказками. */
import { createApp, h, nextTick, type App } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import PowerCanvas from "@/components/PowerCanvas.vue";
import { computeLayout } from "@/core/layout/layout";
import { newDoc } from "@/core/model/doc";
import { useAppLocale } from "@/composables/useAppLocale";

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

async function mountCanvas(): Promise<HTMLElement> {
  useAppLocale().setLocale("ru");
  const doc = newDoc("tools");
  host = document.createElement("div");
  document.body.appendChild(host);
  app = createApp({ render: () => h(PowerCanvas, { doc, layout: computeLayout(doc) }) });
  app.mount(host);
  await nextTick();
  return host;
}

function toggles(root: HTMLElement): HTMLButtonElement[] {
  return Array.from(root.querySelectorAll("button.tool-toggle")) as HTMLButtonElement[];
}

describe("панель с замком: компактные кнопки", () => {
  it("два тумблера, оба без видимой подписи", async () => {
    const root = await mountCanvas();
    const buttons = toggles(root);
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button.textContent?.trim()).toBe("");
      expect(button.querySelector("svg")).not.toBeNull();
    }
  });

  it("смысл кнопки остаётся в title и aria-label", async () => {
    const root = await mountCanvas();
    const [lock, multi] = toggles(root);
    expect(lock.getAttribute("title")).toBeTruthy();
    expect(lock.getAttribute("aria-label")).toMatch(/Замок|замок/);
    expect(multi.getAttribute("title")).toMatch(/несколько|Несколько/i);
    expect(multi.getAttribute("aria-label")).toBeTruthy();
  });
});
