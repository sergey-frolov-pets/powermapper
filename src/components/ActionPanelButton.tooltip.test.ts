// @vitest-environment jsdom
/**
 * Кнопка панели действий не рисует всплывающую панель подсказки.
 */
import { createApp, h, nextTick, type App } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import ActionPanelButton from "@/components/ActionPanelButton.vue";

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
});

function pointer(type: string, el: Element, opts: Partial<PointerEventInit> = {}): PointerEvent {
  const ev = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    pointerType: "touch",
    ...opts,
  });
  Object.defineProperty(ev, "pointerId", { value: 1 });
  el.dispatchEvent(ev);
  return ev;
}

async function mount(): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.appendChild(host);
  app = createApp({
    render: () =>
      h(ActionPanelButton, {
        id: "delete",
        title: "Удалить",
        paths: ["M3 3h10"],
        onAction: () => {},
      }),
  });
  app.mount(host);
  await nextTick();
  return host;
}

describe("ActionPanelButton tooltip", () => {
  it("long-press не рисует панель подсказки", async () => {
    vi.useFakeTimers();
    const root = await mount();
    const btn = root.querySelector("button.action") as HTMLElement;
    expect(btn).toBeTruthy();
    expect(btn.getAttribute("aria-label")).toBe("Удалить");

    pointer("pointerdown", btn);
    vi.advanceTimersByTime(450);
    await vi.runAllTicks();
    await nextTick();
    await nextTick();

    expect(document.body.querySelector(".pm-action-tip")).toBeNull();
    expect(document.body.querySelector(".pm-icon-tip")).toBeNull();
    vi.useRealTimers();
  });

  it("короткий тап не показывает тултип", async () => {
    vi.useFakeTimers();
    const root = await mount();
    const btn = root.querySelector("button.action") as HTMLElement;

    pointer("pointerdown", btn);
    vi.advanceTimersByTime(100);
    pointer("pointerup", btn);
    await vi.runAllTicks();
    await nextTick();

    expect(document.body.querySelector(".pm-action-tip")).toBeNull();
    vi.useRealTimers();
  });
});
