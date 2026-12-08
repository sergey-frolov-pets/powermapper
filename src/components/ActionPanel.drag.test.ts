// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file -- в тесте несколько инлайновых рендер-компонентов */
/**
 * Панель действий: грип-шапка тащит панель, смещение живёт до смены объекта
 * (panelKey), кнопки после драга работают как обычно (BL-227).
 */
import { createApp, h, nextTick, ref, type App } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import ActionPanel from "@/components/ActionPanel.vue";
import type { PanelAction } from "@/core/edit/panel";

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
});

const ACTIONS: PanelAction[] = [
  { id: "props", title: "Свойства", icon: "props" },
  { id: "delete", title: "Удалить", icon: "trash", danger: true },
];

function pointer(type: string, el: Element, at: { x: number; y: number }): PointerEvent {
  const ev = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    buttons: 1,
    clientX: at.x,
    clientY: at.y,
  });
  Object.defineProperty(ev, "pointerId", { value: 1 });
  el.dispatchEvent(ev);
  return ev;
}

async function mount(panelKey = "card:p1", onAction = (_id: string): void => {}): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.appendChild(host);
  app = createApp({
    render: () => h(ActionPanel, { left: 10, top: 20, actions: ACTIONS, panelKey, onAction }),
  });
  app.mount(host);
  await nextTick();
  return host;
}

function panelEl(root: HTMLElement): HTMLElement {
  return root.querySelector<HTMLElement>(".action-panel")!;
}

describe("ActionPanel: драг за грип", () => {
  it("тащит панель за шапку и не двигает её без грипа", async () => {
    const root = await mount();
    const grip = root.querySelector<HTMLElement>(".grip")!;
    pointer("pointerdown", grip, { x: 100, y: 100 });
    pointer("pointermove", grip, { x: 160, y: 130 });
    await nextTick();
    expect(panelEl(root).style.left).toBe("70px");
    expect(panelEl(root).style.top).toBe("50px");
  });

  it("смена panelKey возвращает панель к объекту", async () => {
    host = document.createElement("div");
    document.body.appendChild(host);
    const key = ref("card:p1");
    app = createApp({
      render: () => h(ActionPanel, { left: 10, top: 20, actions: ACTIONS, panelKey: key.value }),
    });
    app.mount(host);
    await nextTick();
    const grip = host.querySelector<HTMLElement>(".grip")!;
    pointer("pointerdown", grip, { x: 0, y: 0 });
    pointer("pointermove", grip, { x: 30, y: 40 });
    await nextTick();
    expect(panelEl(host).style.left).toBe("40px");

    key.value = "card:p2";
    await nextTick();
    expect(panelEl(host).style.left).toBe("10px");
    expect(panelEl(host).style.top).toBe("20px");
  });

  it("после драга кнопка панели срабатывает", async () => {
    const picked: string[] = [];
    const root = await mount("card:p1", (id) => picked.push(id));
    const grip = root.querySelector<HTMLElement>(".grip")!;
    pointer("pointerdown", grip, { x: 0, y: 0 });
    pointer("pointermove", grip, { x: 25, y: 25 });
    pointer("pointerup", grip, { x: 25, y: 25 });
    await nextTick();
    const btn = root.querySelector<HTMLElement>(".action-panel button")!;
    btn.click();
    expect(picked).toEqual(["props"]);
  });
});
