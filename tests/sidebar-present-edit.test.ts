// @vitest-environment jsdom

import { createApp, h, ref } from "vue";
import { describe, expect, it } from "vitest";
import AppSidebar from "@/components/shell/AppSidebar.vue";
import { useAppLocale } from "@/composables/useAppLocale";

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

describe("AppSidebar: иконки и русские тултипы", () => {
  it("кнопки презентации — иконки с русским aria-label, без английского текста", () => {
    useAppLocale().setLocale("ru");
    const { host, app } = mountSidebar();
    const start = host.querySelector('[data-testid="open-present"]');
    const edit = host.querySelector('[data-testid="present-edit"]');
    expect(start?.getAttribute("aria-label")).toBe("Запустить презентацию");
    expect(edit?.getAttribute("aria-label")).toBe("Редактировать презентацию");
    expect(start?.querySelector("svg")).toBeTruthy();
    expect(edit?.querySelector("svg")).toBeTruthy();
    expect(start?.textContent?.trim()).toBe("");
    expect(edit?.textContent?.trim()).toBe("");
    expect(host.textContent).not.toContain("Align unpositioned");
    expect(host.textContent).not.toContain("Chips on cards");
    expect(host.querySelector('[data-testid="sidebar-align"]')?.getAttribute("aria-label")).toBe(
      "Выровнять неперемещённые (L)",
    );
    expect(host.querySelector('[data-testid="sidebar-theme-mono"]')?.getAttribute("aria-label")).toBe(
      "Монохромная тема",
    );
    expect(host.querySelector('[data-testid="sidebar-theme-mono"]')?.textContent?.trim()).toBe("");
    app.unmount();
  });

  it("клик эмитит presentEdit", () => {
    const { host, emitted, app } = mountSidebar();
    (host.querySelector('[data-testid="present-edit"]') as HTMLButtonElement).click();
    expect(emitted.presentEdit?.length).toBe(1);
    app.unmount();
  });
});
