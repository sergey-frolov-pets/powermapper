import { describe, expect, it } from "vitest";
import { useEditorChrome } from "./useEditorChrome";

function targetWithClosest(matches: Record<string, boolean>): EventTarget {
  return {
    closest(selector: string) {
      return matches[selector] ? {} : null;
    },
  } as unknown as EventTarget;
}

describe("useEditorChrome drawer", () => {
  it("не закрывает drawer при действиях в библиотеке (data-keep-drawer)", () => {
    const chrome = useEditorChrome();
    chrome.drawerOpen.value = true;
    chrome.onSidebarAct({
      target: targetWithClosest({
        "[data-keep-drawer]": true,
        "[data-close-drawer]": false,
        "button:not(.drawer-close)": true,
      }),
    } as MouseEvent);
    expect(chrome.drawerOpen.value).toBe(true);
  });

  it("закрывает drawer при открытии карты (data-close-drawer)", () => {
    const chrome = useEditorChrome();
    chrome.drawerOpen.value = true;
    chrome.onSidebarAct({
      target: targetWithClosest({
        "[data-keep-drawer]": true,
        "[data-close-drawer]": true,
        "button:not(.drawer-close)": true,
      }),
    } as MouseEvent);
    expect(chrome.drawerOpen.value).toBe(false);
  });

  it("не закрывает drawer при удалении/действиях без data-close-drawer", () => {
    const chrome = useEditorChrome();
    chrome.drawerOpen.value = true;
    chrome.onSidebarAct({
      target: targetWithClosest({
        "[data-keep-drawer]": true,
        "[data-close-drawer]": false,
        "button:not(.drawer-close)": true,
      }),
    } as MouseEvent);
    expect(chrome.drawerOpen.value).toBe(true);
  });
});
