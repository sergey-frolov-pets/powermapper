// @vitest-environment jsdom

import { createApp, h, ref } from "vue";
import { describe, expect, it } from "vitest";
import AppSidebar from "@/components/shell/AppSidebar.vue";

function mountSidebar() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const emitted: Record<string, unknown[]> = {};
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
          presentation: undefined,
        } as never,
        docs: docs.value,
        libraryTree: [],
        libraryRootMaps: docs.value,
        libraryFolders: [],
        unlockedFolderIds: [],
        unlockFolder: async () => false,
        snapshots: [],
        theme: "light",
        cardView: "full",
        activeSize: { width: 800, height: 600 },
        sizeCustom: false,
        sizeLock: false,
        saveState: "saved",
        canUndo: false,
        canRedo: false,
        undoLabel: null,
        redoLabel: null,
        undoTitle: "",
        redoTitle: "",
        pinnedNow: 0,
        presentOpen: false,
        hasPresentationTracks: false,
        shortcuts: [],
        appVersion: "v0",
        appVersionTitle: "",
        showInstall: false,
        iosTipOpen: false,
        sizeTransparent: false,
        "onUpdate:theme": () => {},
        "onPresentEdit": () => { (emitted.presentEdit ??= []).push(true); },
      });
    },
  });
  app.config.warnHandler = () => {};
  app.mount(host);
  return { host, emitted, app };
}

describe("AppSidebar: Редактировать презентацию", () => {
  it("кнопка присутствует и вторая в разделе Презентация", () => {
    const { host, app } = mountSidebar();
    const section = Array.from(host.querySelectorAll(".panel")).find(
      (p) => p.querySelector(".panel-title")?.textContent === "Презентация",
    );
    expect(section).toBeTruthy();
    const buttons = Array.from(section!.querySelectorAll("button")).filter(
      (b) => !b.classList.contains("drawer-close"),
    );
    const labels = buttons.map((b) => b.textContent?.trim());
    expect(labels[0]).toBe("Запустить");
    expect(labels[1]).toBe("Редактировать презентацию");
    expect(host.querySelector('[data-testid="present-edit"]')).toBeTruthy();
    app.unmount();
  });

  it("клик эмитит presentEdit", () => {
    const { host, emitted, app } = mountSidebar();
    (host.querySelector('[data-testid="present-edit"]') as HTMLButtonElement).click();
    expect(emitted.presentEdit?.length).toBe(1);
    app.unmount();
  });
});
