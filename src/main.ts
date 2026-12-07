import { createApp } from "vue";
import { registerSW } from "virtual:pwa-register";
import "./styles/tokens.css";
import "./styles/shell.css";
import "./styles/canvas.css";
import "./styles/inspector.css";
import App from "./App.vue";
import { ensureLibavoid } from "@/core/layout/libavoid-route";

registerSW({ immediate: true });

// WASM роутера связей до монтирования: иначе первый кадр без обхода карточек.
void ensureLibavoid().finally(() => {
  createApp(App).mount("#app");
});
