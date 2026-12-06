/**
 * Установка PWA (BL-178): beforeinstallprompt + подсказка для iOS.
 */
import { computed, onScopeDispose, ref } from "vue";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const media = window.matchMedia?.("(display-mode: standalone)")?.matches;
  const ios = "standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return Boolean(media || ios);
}

function isIosSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const webkit = /WebKit/.test(ua);
  const chrome = /CriOS|Chrome|EdgiOS|FxiOS/.test(ua);
  return ios && webkit && !chrome;
}

export function usePwaInstall() {
  const deferred = ref<BeforeInstallPromptEvent | null>(null);
  const installed = ref(isStandalone());
  const iosTipOpen = ref(false);

  const canInstall = computed(() => Boolean(deferred.value) && !installed.value);
  const showIosInstall = computed(() => isIosSafari() && !installed.value);
  const showInstall = computed(() => canInstall.value || showIosInstall.value);

  function onBeforeInstall(event: Event): void {
    event.preventDefault();
    deferred.value = event as BeforeInstallPromptEvent;
  }

  function onInstalled(): void {
    installed.value = true;
    deferred.value = null;
    iosTipOpen.value = false;
  }

  if (typeof window !== "undefined") {
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
  }

  onScopeDispose(() => {
    if (typeof window === "undefined") return;
    window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    window.removeEventListener("appinstalled", onInstalled);
  });

  async function install(): Promise<void> {
    if (showIosInstall.value && !canInstall.value) {
      iosTipOpen.value = !iosTipOpen.value;
      return;
    }
    const promptEvent = deferred.value;
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") {
      installed.value = true;
      deferred.value = null;
    }
  }

  function dismissIosTip(): void {
    iosTipOpen.value = false;
  }

  return {
    canInstall,
    showIosInstall,
    showInstall,
    installed,
    iosTipOpen,
    install,
    dismissIosTip,
  };
}
