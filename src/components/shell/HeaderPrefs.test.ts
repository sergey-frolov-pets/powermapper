// @vitest-environment jsdom

import { createApp, h, nextTick } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LOCALE_LABELS, SUPPORTED_LOCALES } from "@/constants/i18n";

function installEmptyStorage(): void {
  const store = new Map<string, string>();
  const memory: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => (store.has(key) ? store.get(key)! : null),
    key: (index) => [...store.keys()][index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, "localStorage", {
    value: memory,
    configurable: true,
    writable: true,
  });
}

describe("HeaderPrefs", () => {
  beforeEach(() => {
    installEmptyStorage();
    vi.resetModules();
  });

  it("показывает языки code2graph и переключает локаль", async () => {
    const { default: HeaderPrefs } = await import("./HeaderPrefs.vue");
    const host = document.createElement("div");
    document.body.appendChild(host);
    const themes: string[] = [];
    const app = createApp({
      render() {
        return h(HeaderPrefs, {
          theme: "light",
          showInstall: true,
          "onUpdate:theme": (name: string) => themes.push(name),
          onInstall: () => themes.push("install"),
        });
      },
    });
    app.mount(host);
    const select = host.querySelector('[data-testid="sidebar-locale"]') as HTMLSelectElement;
    const options = [...select.options].map((option) => option.value);
    expect(options).toEqual([...SUPPORTED_LOCALES]);
    expect(select.options[1]?.textContent).toBe(LOCALE_LABELS.ru);
    select.value = "ar";
    select.dispatchEvent(new Event("change"));
    await nextTick();
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
    expect(select.getAttribute("aria-label")).toBe("اللغة");
    (host.querySelector('[data-testid="sidebar-theme-dark"]') as HTMLButtonElement).click();
    (host.querySelector('[data-testid="install-pwa"]') as HTMLButtonElement).click();
    expect(themes).toEqual(["dark", "install"]);
    expect(host.querySelector('[data-testid="install-pwa"]')?.getAttribute("aria-label")).toBe(
      "التثبيت على الجهاز",
    );
    app.unmount();
    host.remove();
  });
});
