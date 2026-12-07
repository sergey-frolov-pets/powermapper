import { beforeAll } from "vitest";
import { ensureLibavoid } from "@/core/layout/libavoid-route";

beforeAll(async () => {
  // jsdom даёт window → node-сборка libavoid падает («web environment…»).
  // Layout-тесты идут в environment: node; UI/jsdom libavoid не нужен.
  if (typeof document !== "undefined") return;
  const ok = await ensureLibavoid();
  if (!ok) throw new Error("libavoid WASM не загрузился в тестах");
});
