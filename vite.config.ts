import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath, URL } from "node:url";
import { renderGuidePage, type GuideSource } from "./src/core/docs/guide-html";
import { resolveBuildVersion, type BuildVersion } from "./scripts/version";

const version = resolveBuildVersion(fileURLToPath(new URL(".", import.meta.url)));

/**
 * Печатает версию в лог сборки, кладёт её в `<meta name="app-version">` и в
 * `dist/version.json` — чтобы после заливки можно было проверить одной командой:
 * `curl -s https://powermap.code2graph.ru/version.json`.
 */
/** CSP только в production-сборке (BL-134); в dev не ломаем HMR/ws. */
const PROD_CSP =
  "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; " +
  "script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
  "font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; manifest-src 'self'";

const GUIDE_LOCALES: { lang: string; file: string; dir: "ltr" | "rtl"; title: string }[] = [
  { lang: "en", file: "docs/guides/en.md", dir: "ltr", title: "PowerMap Studio — guide" },
  { lang: "ru", file: "docs/guide.md", dir: "ltr", title: "PowerMap Studio — руководство" },
  { lang: "es", file: "docs/guides/es.md", dir: "ltr", title: "PowerMap Studio — guía" },
  { lang: "zh", file: "docs/guides/zh.md", dir: "ltr", title: "PowerMap Studio — 指南" },
  { lang: "ja", file: "docs/guides/ja.md", dir: "ltr", title: "PowerMap Studio — ガイド" },
  { lang: "hi", file: "docs/guides/hi.md", dir: "ltr", title: "PowerMap Studio — गाइड" },
  { lang: "pt", file: "docs/guides/pt.md", dir: "ltr", title: "PowerMap Studio — guia" },
  { lang: "de", file: "docs/guides/de.md", dir: "ltr", title: "PowerMap Studio — Anleitung" },
  { lang: "ar", file: "docs/guides/ar.md", dir: "rtl", title: "PowerMap Studio — الدليل" },
];

function loadGuides(root: string): GuideSource[] {
  const pages = GUIDE_LOCALES.flatMap((item) => {
    const path = resolve(root, item.file);
    if (!existsSync(path)) return [];
    return [{ lang: item.lang, dir: item.dir, title: item.title, markdown: readFileSync(path, "utf8") }];
  });
  if (pages.length > 0) return pages;
  return [{
    lang: "ru",
    dir: "ltr",
    title: "PowerMap Studio — руководство",
    markdown: readFileSync(resolve(root, "docs/guide.md"), "utf8"),
  }];
}

function guidePagePlugin(root: string): Plugin {
  const source = () => loadGuides(root);
  const send = (res: { setHeader: (k: string, v: string) => void; end: (b: string) => void }): void => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(renderGuidePage(source()));
  };
  return {
    name: "powermap-guide-page",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0];
        if (path !== "/guide.html") {
          next();
          return;
        }
        send(res);
      });
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "guide.html",
        source: renderGuidePage(source()),
      });
    },
  };
}

function buildVersionPlugin(v: BuildVersion): Plugin {
  return {
    name: "powermap-build-version",
    transformIndexHtml(_, ctx) {
      const tags: { tag: string; attrs: Record<string, string>; injectTo: "head" }[] = [
        {
          tag: "meta",
          attrs: { name: "app-version", content: v.full },
          injectTo: "head",
        },
      ];
      if (ctx.server) return tags;
      tags.push({
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: PROD_CSP },
        injectTo: "head",
      });
      return tags;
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
    guidePagePlugin(fileURLToPath(new URL(".", import.meta.url))),
    buildVersionPlugin(version),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png"],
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
          { src: "icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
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
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,woff2,json,wasm}"],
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
