// @vitest-environment jsdom

import { createApp, h, ref } from "vue";
import { describe, expect, it } from "vitest";
import AppSidebar from "@/components/shell/AppSidebar.vue";
import { useAppLocale } from "@/composables/useAppLocale";

function mountSidebar(on: Record<string, () => void>) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const docs = ref([
    { id: "d1", name: "Demo", title: "Demo", folder: null, folderId: null, updatedMs: 0, updatedAt: 0, hasPresentation: false },
  ]);
  const app = createApp({
    render() {
      return h(AppSidebar, {
        doc: {
          meta: { title: "Demo", locale: "ru" },
          people: [],
          relations: [],
          teams: [],
          legend: { on: true },
          linkStyles: [],
        } as never,
        docs: docs.value,
        libraryTree: [],
        libraryRootMaps: docs.value,
        libraryFolders: [],
        unlockedFolderIds: [],
        unlockFolder: async () => false,
        theme: "light",
        cardView: "full",
        activeSize: { width: 800, height: 600 },
        sizeCustom: false,
        sizeTransparent: true,
        saveState: "saved",
        canUndo: true,
        canRedo: false,
        undoLabel: null,
        redoLabel: null,
        undoTitle: "Отменить",
        redoTitle: "Повторить",
        pinnedNow: 0,
        presentOpen: false,
        hasPresentationTracks: false,
        shortcuts: [],
        appVersion: "v0",
        appVersionTitle: "",
        showInstall: false,
        iosTipOpen: false,
        onDownloadSvg: on.svg,
        onDownloadPng: on.png,
        onCopyPng: on.copy,
        onDownloadComms: on.comms,
        onOpenExportSize: on.size,
      });
    },
  });
  app.config.warnHandler = () => {};
  app.mount(host);
  return { host, app };
}

describe("быстрый экспорт рядом с undo/redo", () => {
  it("в ряду карты есть SVG, PNG, буфер, Excel коммуникаций и размер", () => {
    useAppLocale().setLocale("ru");
    const hits: string[] = [];
    const { host, app } = mountSidebar({
      svg: () => hits.push("svg"),
      png: () => hits.push("png"),
      copy: () => hits.push("copy"),
      comms: () => hits.push("comms"),
      size: () => hits.push("size"),
    });
    const undo = host.querySelector("[aria-label='Отменить']");
    const svg = host.querySelector("[data-testid='quick-svg']");
    const png = host.querySelector("[data-testid='quick-png']");
    const copy = host.querySelector("[data-testid='quick-copy']");
    const comms = host.querySelector("[data-testid='quick-comms']");
    const size = host.querySelector("[data-testid='quick-size']");
    expect(svg?.getAttribute("aria-label")).toBe("Скачать SVG");
    expect(png?.getAttribute("aria-label")).toBe("Скачать PNG");
    expect(copy?.getAttribute("aria-label")).toBe("Копировать PNG в буфер");
    expect(comms?.getAttribute("aria-label")).toBe("Скачать таблицу коммуникаций (Excel)");
    expect(size?.getAttribute("aria-label")).toBe("Размер и прозрачность");
    if (!undo || !svg || !png || !copy || !comms || !size) throw new Error("кнопки экспорта не найдены");
    expect(copy.compareDocumentPosition(comms) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(undo.compareDocumentPosition(svg) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const button of [svg, png, copy, comms, size]) {
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    }
    expect(hits).toEqual(["svg", "png", "copy", "comms", "size"]);
    app.unmount();
    host.remove();
  });
});
