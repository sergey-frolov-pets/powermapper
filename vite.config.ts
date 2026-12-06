import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath, URL } from "node:url";
import { resolveBuildVersion, type BuildVersion } from "./scripts/version";

const version = resolveBuildVersion(fileURLToPath(new URL(".", import.meta.url)));

/**
 * Печатает версию в лог сборки, кладёт её в `<meta name="app-version">` и в
 * `dist/version.json` — чтобы после заливки можно было проверить одной командой:
 * `curl -s https://powermap.code2graph.ru/version.json`.
 */
function buildVersionPlugin(v: BuildVersion): Plugin {
  return {
    name: "powermap-build-version",
    transformIndexHtml() {
      return [
        {
          tag: "meta",
          attrs: { name: "app-version", content: v.full },
          injectTo: "head" as const,
        },
      ];
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: JSON.stringify(
          { version: v.full, build: v.build, commit: v.sha, builtAt: v.date },
          null,
          2,
        ),
      });
      this.info(`версия сборки: ${v.full} (${v.title})`);
    },
  };
}

export default defineConfig({
  plugins: [
    vue(),
    buildVersionPlugin(version),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon-192.png", "icons/icon-512.png"],
      manifest: {
        name: "PowerMap Studio",
        short_name: "PowerMap",
        description: "Редактируемые карты влияния на синтаксисе Mermaid powermap",
        lang: "ru",
        display: "standalone",
        start_url: "/",
        scope: "/",
        background_color: "#f4f5f7",
        theme_color: "#2f6feb",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,woff2,json}"],
      },
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(version.label),
    __APP_VERSION_FULL__: JSON.stringify(version.full),
    __APP_BUILD__: JSON.stringify({
      build: version.build,
      sha: version.sha,
      date: version.date,
    }),
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
