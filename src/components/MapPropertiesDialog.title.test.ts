// @vitest-environment jsdom
/**
 * Название остаётся в черновике, пока не нажато «Сохранить».
 * Пустое имя в документ не уходит.
 */
import { createApp, h, nextTick, type App } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import MapPropertiesDialog from "@/components/MapPropertiesDialog.vue";
import { newDoc } from "@/core/model/doc";
import type { MapProps } from "@/core/model/mapProps";

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
});

function mount(onApply: (props: MapProps) => void): { input: HTMLInputElement; save: HTMLButtonElement } {
  host = document.createElement("div");
  document.body.appendChild(host);
  const doc = newDoc("Новая карта");
  app = createApp({
    render: () => h(MapPropertiesDialog, { open: true, doc, onApply }),
  });
  app.mount(host);
  const input = host.querySelector("input:not([type=file])");
  const save = host.querySelector("[data-testid=map-props-save]");
  if (!(input instanceof HTMLInputElement) || !(save instanceof HTMLButtonElement)) {
    throw new Error("нет поля названия или кнопки сохранения");
  }
  return { input, save };
}

describe("название в свойствах карты", () => {
  it("держит пустое имя в черновике и не пишет его в документ", async () => {
    const applied: MapProps[] = [];
    const { input, save } = mount((props) => applied.push(props));
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(input.value).toBe("");
    save.click();
    await nextTick();
    expect(applied.some((props) => props.meta?.title !== undefined)).toBe(false);
  });

  it("отдаёт введённое имя по кнопке «Сохранить»", async () => {
    const applied: MapProps[] = [];
    const { input, save } = mount((props) => applied.push(props));
    input.value = "Альфа";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(applied).toHaveLength(0);
    save.click();
    await nextTick();
    expect(applied.at(-1)?.meta?.title).toBe("Альфа");
  });

  it("новый тип связи остаётся в черновике до сохранения", async () => {
    const applied: MapProps[] = [];
    const { save } = mount((props) => applied.push(props));
    const add = host?.querySelector("[data-testid=link-style-add]");
    if (!(add instanceof HTMLButtonElement)) throw new Error("нет кнопки типа связи");
    expect(save.disabled).toBe(true);
    add.click();
    await nextTick();
    expect(save.disabled).toBe(false);
    expect(applied).toHaveLength(0);
    save.click();
    await nextTick();
    expect(applied.at(-1)?.linkStyles?.some((style) => style.name === "link")).toBe(true);
  });

  it("перед закрытием спрашивает, если черновик изменён", async () => {
    const { input } = mount(() => undefined);
    input.value = "Бета";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const close = host?.querySelector("[aria-label=Закрыть]");
    if (!(close instanceof HTMLButtonElement)) throw new Error("нет закрытия");
    close.click();
    await nextTick();
    expect(host?.textContent).toContain("Сохранить изменения?");
  });
});
