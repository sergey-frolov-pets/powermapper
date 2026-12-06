// @vitest-environment jsdom

import { createApp, defineComponent, nextTick, ref } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import { usePresentationSession } from "@/composables/usePresentationSession";
import { createPresentation } from "@/core/present/model";
import type { CameraFrame, PresentationDocument } from "@/core/present/types";

const FRAME: CameraFrame = { anchorX: 0.2, anchorY: 0.3, scale: 1 };
const TRACK_NAME = "Обход";

function mountSession() {
  const presentation = ref<PresentationDocument | null>(null);
  const canEdit = ref(true);
  const host = document.createElement("div");
  document.body.appendChild(host);
  let session!: ReturnType<typeof usePresentationSession>;

  const app = createApp(
    defineComponent({
      setup() {
        session = usePresentationSession({
          canEdit,
          presentation,
          readFrame: () => FRAME,
          setFrame: () => undefined,
          setLocked: () => undefined,
          onPresentation: (next) => {
            presentation.value = next;
          },
          getGifContext: () => null,
        });
        return () => null;
      },
    }),
  );
  app.mount(host);

  return {
    session,
    presentation,
    cleanup: () => {
      app.unmount();
      host.remove();
    },
  };
}

describe("usePresentationSession playback", () => {
  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
  });

  it("создаёт трек и открывает первый кадр", async () => {
    const mounted = mountSession();
    cleanup = mounted.cleanup;
    const { session } = mounted;

    session.open.value = true;
    session.onCreateTrack(TRACK_NAME);
    await nextTick();
    session.onCapture();
    await nextTick();

    expect(session.currentTrack.value?.name).toBe(TRACK_NAME);
    expect(session.currentTrack.value?.viewpoints.length).toBe(1);
    expect(session.playback.viewpointIndex.value).toBe(0);
  });

  it("не падает без документа при play", async () => {
    const mounted = mountSession();
    cleanup = mounted.cleanup;
    mounted.session.playback.togglePlay();
    await nextTick();
    expect(mounted.session.playback.playing.value).toBe(false);
  });

  it("читает готовый документ презентации", async () => {
    const mounted = mountSession();
    cleanup = mounted.cleanup;
    const doc = createPresentation(TRACK_NAME);
    mounted.presentation.value = doc;
    await nextTick();
    expect(mounted.session.document.value?.tracks[0]?.name).toBe(TRACK_NAME);
  });
});
