// @vitest-environment jsdom
/**
 * Windows/Chrome: нативная протяжка (изображение, выделение) перехватывала
 * pointer-жест и давала pointercancel — карточки и группы «не тянулись».
 * Здесь фиксируем два инварианта: pointerdown по карточке отменяет дефолт,
 * а dragstart на холсте не начинается вовсе.
 */
import { createApp, h, nextTick, type App } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import PowerCanvas from "@/components/PowerCanvas.vue";
import { computeLayout } from "@/core/layout/layout";
import { newDoc } from "@/core/model/doc";

// jsdom: нет ResizeObserver и pointer capture — без них холст не монтируется.
class NoopResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver ??= NoopResizeObserver as unknown as typeof ResizeObserver;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;

function makeDoc() {
  const doc = newDoc("drag guard");
  doc.people = [
    { id: "p1", name: "Иван" },
    { id: "p2", name: "Пётр" },
  ];
  return doc;
}

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
});

function pointerDown(el: Element): MouseEvent {
  const ev = new MouseEvent("pointerdown", {
    bubbles: true,
    cancelable: true,
    button: 0,
    clientX: 40,
    clientY: 40,
  });
  Object.defineProperty(ev, "pointerType", { value: "mouse" });
  Object.defineProperty(ev, "pointerId", { value: 1 });
  el.dispatchEvent(ev);
  return ev;
}

async function mountCanvas(): Promise<HTMLElement> {
  const doc = makeDoc();
  const layout = computeLayout(doc);
  host = document.createElement("div");
  document.body.appendChild(host);
  app = createApp({
    render: () => h(PowerCanvas, { doc, layout }),
  });
  app.mount(host);
  await nextTick();
  return host;
}

describe("PowerCanvas: нативный drag не перехватывает жест", () => {
  it("pointerdown по карточке отменяет дефолт (мышь)", async () => {
    const root = await mountCanvas();
    const card = root.querySelector("g.card");
    expect(card).toBeTruthy();
    const ev = pointerDown(card!);
    expect(ev.defaultPrevented).toBe(true);
  });

  it("dragstart на холсте отменяется", async () => {
    const root = await mountCanvas();
    const ev = new Event("dragstart", { bubbles: true, cancelable: true });
    root.querySelector("svg")!.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
  });
});
