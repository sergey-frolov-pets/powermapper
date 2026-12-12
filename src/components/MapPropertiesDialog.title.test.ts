// @vitest-environment jsdom
/**
 * Пока название правят, пустая строка не уходит в документ:
 * автосохранение превращает её в «Карта» и возвращает в поле.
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

function mount(onApply: (props: MapProps) => void): HTMLInputElement {
  host = document.createElement("div");
  document.body.appendChild(host);
  const doc = newDoc("Новая карта");
  app = createApp({
    render: () => h(MapPropertiesDialog, { open: true, doc, onApply }),
  });
  app.mount(host);
  const input = host.querySelector("input:not([type=file])");
  if (!(input instanceof HTMLInputElement)) throw new Error("нет поля названия");
  return input;
}

describe("название в свойствах карты", () => {
  it("не отдаёт пустое имя, пока поле в фокусе", async () => {
    const applied: MapProps[] = [];
    const input = mount((props) => applied.push(props));
    input.focus();
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 300));
    await nextTick();
    expect(applied.some((props) => props.meta?.title !== undefined)).toBe(false);
    expect(input.value).toBe("");
  });

  it("отдаёт введённое имя при уходе из поля", async () => {
    const applied: MapProps[] = [];
    const input = mount((props) => applied.push(props));
    input.focus();
    input.value = "Альфа";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("blur", { bubbles: true }));
    await nextTick();
    expect(applied.at(-1)?.meta?.title).toBe("Альфа");
  });
});
