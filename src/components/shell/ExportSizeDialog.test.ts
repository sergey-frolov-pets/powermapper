// @vitest-environment jsdom

import { createApp, h } from "vue";
import { describe, expect, it } from "vitest";
import ExportSizeDialog from "@/components/shell/ExportSizeDialog.vue";
import { useAppLocale } from "@/composables/useAppLocale";

describe("ExportSizeDialog", () => {
  it("показывает прозрачность и закрывается", () => {
    useAppLocale().setLocale("ru");
    const host = document.createElement("div");
    document.body.appendChild(host);
    const events: string[] = [];
    const app = createApp({
      render() {
        return h(ExportSizeDialog, {
          open: true,
          activeSize: { width: 800, height: 600 },
          isCustom: false,
          lock: true,
          transparent: false,
          onClose: () => events.push("close"),
          onSetTransparent: (value: boolean) => events.push(value ? "on" : "off"),
        });
      },
    });
    app.config.warnHandler = () => {};
    app.mount(host);
    const dialog = document.body.querySelector("[data-testid='export-size-dialog']");
    expect(dialog?.textContent).toContain("Размер и прозрачность");
    expect(dialog?.textContent).toContain("Прозрачный фон");
    const box = dialog?.querySelector("[data-testid='export-transparent']") as HTMLInputElement | null;
    expect(box?.checked).toBe(false);
    if (box) box.checked = true;
    box?.dispatchEvent(new Event("change", { bubbles: true }));
    dialog?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect(events).toContain("on");
    expect(events).toContain("close");
    app.unmount();
    host.remove();
  });
});
