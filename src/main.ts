import { createApp } from "vue";
import { registerSW } from "virtual:pwa-register";
import "./styles/tokens.css";
import "./styles/shell.css";
import "./styles/canvas.css";
import "./styles/inspector.css";
import App from "./App.vue";
import { ensureLibavoid } from "@/core/layout/libavoid-route";

registerSW({ immediate: true });

// Монтируем приложение сразу: UI не должен зависеть от загрузки WASM
// (в проде CSP может заблокировать libavoid — см. BL-134). Роутер связей
// доезжает параллельно; до этого computeLayout использует fallback-путь.
void ensureLibavoid();

createApp(App).mount("#app");
