import { defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  // Cast: vite vs vitest's nested vite types disagree on PluginOption.
  plugins: [vue() as never],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Node-сборка WASM: browser-entry падает в Vitest («web environment…»).
      "libavoid-js": fileURLToPath(
        new URL("./node_modules/libavoid-js/dist/index-node.mjs", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    setupFiles: ["tests/setup-libavoid.ts"],
  },
});
