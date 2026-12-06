import { createApp } from "vue";
import { registerSW } from "virtual:pwa-register";
import "./styles/tokens.css";
import "./styles/shell.css";
import "./styles/canvas.css";
import "./styles/inspector.css";
import App from "./App.vue";

registerSW({ immediate: true });

createApp(App).mount("#app");
