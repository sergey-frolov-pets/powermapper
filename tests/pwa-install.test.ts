import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";
import { usePwaInstall } from "@/composables/usePwaInstall";

type Listener = (event: Event) => void;

function installWindowMock(): {
  dispatch: (type: string, event: Event) => void;
} {
  const listeners = new Map<string, Set<Listener>>();
  const win = {
    matchMedia: vi.fn().mockReturnValue({ matches: false }),
    addEventListener: (type: string, fn: Listener) => {
      const set = listeners.get(type) ?? new Set();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener: (type: string, fn: Listener) => {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent: (event: Event) => {
      listeners.get(event.type)?.forEach((fn) => fn(event));
      return true;
    },
  };
  Object.defineProperty(globalThis, "window", { value: win, configurable: true, writable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: { userAgent: "vitest", platform: "Linux", maxTouchPoints: 0 },
    configurable: true,
    writable: true,
  });
  return {
    dispatch: (type, event) => {
      Object.defineProperty(event, "type", { value: type });
      win.dispatchEvent(event);
    },
  };
}

describe("usePwaInstall (BL-178)", () => {
  let scope: ReturnType<typeof effectScope>;
  let dispatch: (type: string, event: Event) => void;

  beforeEach(() => {
    ({ dispatch } = installWindowMock());
    scope = effectScope();
  });

  afterEach(() => {
    scope.stop();
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "navigator");
    vi.restoreAllMocks();
  });

  it("ловит beforeinstallprompt и показывает кнопку", () => {
    const api = scope.run(() => usePwaInstall())!;
    expect(api.showInstall.value).toBe(false);

    const prompt = vi.fn(async () => undefined);
    const event = {
      preventDefault: vi.fn(),
      prompt,
      userChoice: Promise.resolve({ outcome: "accepted" as const }),
    } as unknown as Event;
    dispatch("beforeinstallprompt", event);

    expect(api.canInstall.value).toBe(true);
    expect(api.showInstall.value).toBe(true);
  });

  it("после appinstalled скрывает кнопку", () => {
    const api = scope.run(() => usePwaInstall())!;
    const event = {
      preventDefault: vi.fn(),
      prompt: async () => undefined,
      userChoice: Promise.resolve({ outcome: "accepted" as const }),
    } as unknown as Event;
    dispatch("beforeinstallprompt", event);
    expect(api.showInstall.value).toBe(true);

    dispatch("appinstalled", new Event("appinstalled"));
    expect(api.installed.value).toBe(true);
    expect(api.showInstall.value).toBe(false);
  });
});
