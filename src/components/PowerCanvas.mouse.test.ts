// @vitest-environment jsdom
/**
 * Мышь: левая кнопка — перетаскивание, правая — панель действий.
 * Панель открывается прямо на pointerdown(button=2), не дожидаясь contextmenu:
 * в Windows/Linux (и на тачпаде) contextmenu приходит позже и иногда не приходит.
 */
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
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
});

function mouse(
  type: string,
  button: number,
  el: Element,
  at = { x: 40, y: 40 },
): MouseEvent {
  const ev = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button,
    buttons: button === 2 ? 2 : 1,
    clientX: at.x,
    clientY: at.y,
  });
  Object.defineProperty(ev, "pointerType", { value: "mouse" });
  Object.defineProperty(ev, "pointerId", { value: 1 });
  el.dispatchEvent(ev);
  return ev;
}

async function mountCanvas(onContext?: (target: unknown) => void): Promise<HTMLElement> {
  const doc = newDoc("ctx");
  doc.people = [
    { id: "p1", name: "Иван" },
    { id: "p2", name: "Пётр" },
  ];
  const layout = computeLayout(doc);
  host = document.createElement("div");
  document.body.appendChild(host);
  app = createApp({
    render: () => h(PowerCanvas, { doc, layout, onContext }),
  });
  app.mount(host);
  await nextTick();
  return host;
}

describe("мышь: правая кнопка — панель, левая — перетаскивание", () => {
  it("правая по карточке открывает панель сразу и не тянет карточку", async () => {
    const seen: unknown[] = [];
    const root = await mountCanvas((t) => seen.push(t));
    const card = root.querySelector("g.card")!;
    mouse("pointerdown", 2, card);
    await nextTick();
    expect(seen).toEqual([{ kind: "card", id: "p1" }]);
    mouse("pointermove", 2, root.querySelector("svg")!, { x: 120, y: 120 });
    await nextTick();
    expect(root.querySelector("g.card.dragging")).toBeNull();
  });

  it("правая по пустому месту открывает панель действий", async () => {
    const seen: unknown[] = [];
    const root = await mountCanvas((t) => seen.push(t));
    const svg = root.querySelector("svg")!;
    mouse("pointerdown", 2, svg, { x: 900, y: 700 });
    await nextTick();
    expect(seen.length).toBe(1);
    expect(seen[0]).toBeNull();
  });

  it("левая кнопка тащит карточку", async () => {
    const root = await mountCanvas();
    const card = root.querySelector("g.card")!;
    mouse("pointerdown", 0, card);
    await nextTick();
    mouse("pointermove", 0, root.querySelector("svg")!, { x: 140, y: 120 });
    await nextTick();
    expect(root.querySelector("g.card.dragging")).not.toBeNull();
  });
});
