// @vitest-environment jsdom
/**
 * Долгое нажатие показывает тултип. На телефоне hover нет — только long-press.
 * Синтетический mouseenter после тапа не должен оставлять подсказку на экране.
 */
import { createApp, h, nextTick, type App } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import ActionPanelButton from "@/components/ActionPanelButton.vue";
import IconButton from "@/components/IconButton.vue";
import TooltipHost from "@/components/TooltipHost.vue";

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  vi.useRealTimers();
  if ("matchMedia" in window) {
    Reflect.deleteProperty(window, "matchMedia");
  }
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
});

function stubPhone(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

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

async function flush(): Promise<void> {
  await vi.runAllTicks();
  await nextTick();
  await nextTick();
}

function tipText(): string | null {
  return document.body.querySelector(".pm-icon-tip")?.textContent ?? null;
}

async function mount(options?: {
  open?: boolean;
  onAction?: (id: string) => void;
}): Promise<HTMLElement> {
  const onAction = options?.onAction ?? (() => {});
  host = document.createElement("div");
  document.body.appendChild(host);
  app = createApp({
    render: () =>
      h("div", [
        options?.open
          ? h(IconButton, { label: "Открыть" })
          : h(ActionPanelButton, {
              id: "delete",
              title: "Удалить",
              paths: ["M3 3h10"],
              onAction,
            }),
        h(TooltipHost),
      ]),
  });
  app.mount(host);
  await nextTick();
  return host;
}

describe("ActionPanelButton tooltip", () => {
  it("long-press (touch) показывает тултип с названием", async () => {
    vi.useFakeTimers();
    const root = await mount();
    const btn = root.querySelector("button.action") as HTMLElement;
    expect(btn).toBeTruthy();

    pointer("pointerdown", btn);
    vi.advanceTimersByTime(450);
    await flush();

    expect(tipText()).toBe("Удалить");
  });

  it("короткий тап и mouseenter после него не оставляют тултип", async () => {
    vi.useFakeTimers();
    const root = await mount();
    const btn = root.querySelector("button.action") as HTMLElement;

    pointer("pointerdown", btn);
    vi.advanceTimersByTime(100);
    pointer("pointerup", btn);
    btn.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flush();

    expect(tipText()).toBeNull();
  });

  it("долгий тап сам прячет тултип, mouseenter таймер не отменяет", async () => {
    vi.useFakeTimers();
    const root = await mount();
    const btn = root.querySelector("button.action") as HTMLElement;

    pointer("pointerdown", btn);
    vi.advanceTimersByTime(450);
    pointer("pointerup", btn);
    btn.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    await flush();
    expect(tipText()).toBe("Удалить");

    vi.advanceTimersByTime(2200);
    await flush();
    expect(tipText()).toBeNull();
  });

  it("повторный тап (открыть карту) сразу закрывает тултип", async () => {
    vi.useFakeTimers();
    const actions: string[] = [];
    const root = await mount({ onAction: (id) => actions.push(id) });
    const btn = root.querySelector("button.action") as HTMLElement;

    pointer("pointerdown", btn);
    vi.advanceTimersByTime(450);
    pointer("pointerup", btn);
    await flush();
    expect(tipText()).toBe("Удалить");

    pointer("pointerdown", btn);
    vi.advanceTimersByTime(80);
    pointer("pointerup", btn);
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flush();

    expect(tipText()).toBeNull();
    expect(actions).toEqual(["delete"]);
  });

  it("тап мимо кнопки закрывает тултип", async () => {
    vi.useFakeTimers();
    const root = await mount();
    const btn = root.querySelector("button.action") as HTMLElement;
    const outside = document.createElement("button");
    document.body.appendChild(outside);

    pointer("pointerdown", btn);
    vi.advanceTimersByTime(450);
    await flush();
    expect(tipText()).toBe("Удалить");

    pointer("pointerdown", outside);
    await flush();
    expect(tipText()).toBeNull();
    outside.remove();
  });

  it("мышь показывает тултип по hover и прячет по leave", async () => {
    const root = await mount();
    const btn = root.querySelector("button.action") as HTMLElement;

    btn.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    await nextTick();
    expect(tipText()).toBe("Удалить");

    btn.dispatchEvent(new MouseEvent("mouseleave", { bubbles: true }));
    await nextTick();
    expect(tipText()).toBeNull();
  });

  it("совместимый mouseenter от тача не показывает тултип", async () => {
    const root = await mount();
    const btn = root.querySelector("button.action") as HTMLElement;
    const ev = new MouseEvent("mouseenter", { bubbles: true });
    Object.defineProperty(ev, "sourceCapabilities", { value: { firesTouchEvents: true } });
    btn.dispatchEvent(ev);
    await nextTick();
    expect(tipText()).toBeNull();
  });

  it("на телефоне mouseenter без долгого нажатия не показывает «Открыть»", async () => {
    stubPhone();
    vi.useFakeTimers();
    const root = await mount({ open: true });
    const btn = root.querySelector("button.icon-btn") as HTMLElement;

    btn.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    pointer("pointerdown", btn);
    vi.advanceTimersByTime(80);
    pointer("pointerup", btn);
    btn.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flush();

    expect(tipText()).toBeNull();
    expect(btn.getAttribute("aria-label")).toBe("Открыть");
  });
});
