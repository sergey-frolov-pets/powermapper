import { onBeforeUnmount, onMounted, ref, type Ref } from "vue";

/** Fullscreen для контейнера сцены презентации (BL-111). */
export function usePresentationFullscreen(target: Ref<HTMLElement | null | undefined>) {
  const active = ref(false);

  function sync(): void {
    const el = target.value;
    active.value = Boolean(el && document.fullscreenElement === el);
  }

  async function enter(): Promise<void> {
    const el = target.value;
    if (!el || document.fullscreenElement === el) return;
    try {
      await el.requestFullscreen();
    } catch {
      /* браузер отказал — остаёмся в окне */
    }
  }

  async function exit(): Promise<void> {
    if (!document.fullscreenElement) return;
    try {
      await document.exitFullscreen();
    } catch {
      /* ignore */
    }
  }

  async function toggle(): Promise<void> {
    if (active.value) await exit();
    else await enter();
  }

  onMounted(() => {
    document.addEventListener("fullscreenchange", sync);
    sync();
  });
  onBeforeUnmount(() => {
    document.removeEventListener("fullscreenchange", sync);
    if (active.value) void exit();
  });

  return { active, enter, exit, toggle };
}
