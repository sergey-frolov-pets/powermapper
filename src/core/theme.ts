/**
 * Темы холста: светлая, тёмная и mono. Один источник значений —
 * отсюда же их берут CSS-переменные (`applyTheme`) и SVG-атрибуты,
 * которые считает `core/layout` (цвета рамок и связей по умолчанию).
 */

export type ThemeName = "light" | "dark" | "mono";

export interface Theme {
  name: ThemeName;
  label: string;
  /** Фон холста и точки сетки. */
  surface: string;
  grid: string;
  /** Карточка. */
  cardFill: string;
  cardStroke: string;
  cardShadow: string;
  ink: string;
  inkMuted: string;
  avatarFill: string;
  /** Рёбра подчинения и запасной цвет связей. */
  edge: string;
  linkFallback: string;
  /** Рамки команд, если в документе не задан свой цвет. */
  frameFill: string;
  frameStroke: string;
  /** Подпись рамки команды: цвет рамки может быть слишком бледным. */
  frameLabel: string;
  /** Выделение, рамка-маркиза, обводка подписей. */
  selection: string;
  marquee: string;
  halo: string;
  /** Прозрачность заливки рамки команды: на тёмном фоне цвет из документа глушим. */
  frameOpacity: number;
  /** Шапка таблицы коммуникаций. */
  commsHead: string;
  /** Цвета связей по типу; в mono перекрывают даже цвет из документа. */
  linkColors: Record<string, string>;
  /** Отношение человека к проекту: ++ плюс, +, 0, −, −−. */
  attitude: Record<string, string>;
}

const ATTITUDE_LIGHT: Record<string, string> = {
  "++": "#1a7f37",
  "+": "#4ac26b",
  "0": "#8c959f",
  "-": "#f0883e",
  "--": "#cf222e",
};

export const THEMES: Record<ThemeName, Theme> = {
  light: {
    name: "light",
    label: "Светлая",
    surface: "#ffffff",
    grid: "#e5e8eb",
    cardFill: "#ffffff",
    cardStroke: "#d0d7de",
    cardShadow: "rgb(31 35 40 / 8%)",
    ink: "#1f2328",
    inkMuted: "#57606a",
    avatarFill: "#eaeef2",
    edge: "#8c959f",
    linkFallback: "#6e7781",
    frameFill: "#f6f8fa",
    frameStroke: "#d0d7de",
    frameLabel: "#3d444d",
    selection: "#0969da",
    marquee: "#1f883d",
    halo: "#ffffff",
    frameOpacity: 0.55,
    commsHead: "#f6f8fa",
    linkColors: {
      supporter: "#1a7f37",
      blocker: "#cf222e",
      mentor: "#0969da",
      partner: "#8250df",
      rival: "#bf3989",
    },
    attitude: ATTITUDE_LIGHT,
  },
  dark: {
    name: "dark",
    label: "Тёмная",
    surface: "#0d1117",
    grid: "#21262d",
    cardFill: "#161b22",
    cardStroke: "#30363d",
    cardShadow: "rgb(1 4 9 / 60%)",
    ink: "#e6edf3",
    inkMuted: "#8b949e",
    avatarFill: "#21262d",
    edge: "#484f58",
    linkFallback: "#8b949e",
    frameFill: "#12171e",
    frameStroke: "#30363d",
    frameLabel: "#c9d1d9",
    selection: "#2f81f7",
    marquee: "#3fb950",
    halo: "#0d1117",
    frameOpacity: 0.16,
    commsHead: "#2a3036",
    linkColors: {
      supporter: "#3fb950",
      blocker: "#f85149",
      mentor: "#58a6ff",
      partner: "#bc8cff",
      rival: "#f778ba",
    },
    attitude: {
      "++": "#3fb950",
      "+": "#56d364",
      "0": "#8b949e",
      "-": "#f0883e",
      "--": "#f85149",
    },
  },
  mono: {
    name: "mono",
    label: "Mono",
    surface: "#ffffff",
    grid: "#ececec",
    cardFill: "#ffffff",
    cardStroke: "#4b4b4b",
    cardShadow: "rgb(0 0 0 / 10%)",
    ink: "#111111",
    inkMuted: "#555555",
    avatarFill: "#eeeeee",
    edge: "#9a9a9a",
    linkFallback: "#7a7a7a",
    frameFill: "#f4f4f4",
    frameStroke: "#b5b5b5",
    frameLabel: "#333333",
    selection: "#000000",
    marquee: "#000000",
    halo: "#ffffff",
    frameOpacity: 0.5,
    commsHead: "#eeeeee",
    linkColors: {
      supporter: "#1f1f1f",
      blocker: "#5a5a5a",
      mentor: "#7a7a7a",
      partner: "#9a9a9a",
      rival: "#3d3d3d",
    },
    attitude: {
      "++": "#1a1a1a",
      "+": "#4d4d4d",
      "0": "#808080",
      "-": "#a6a6a6",
      "--": "#333333",
    },
  },
};

export const THEME_NAMES: ThemeName[] = ["light", "dark", "mono"];

export function resolveTheme(name: string | null | undefined): Theme {
  return THEMES[(name ?? "") as ThemeName] ?? THEMES.light;
}

/** Ключи темы → CSS-переменные `--pm-*` на корне документа. */
const VARS: Array<[keyof Theme, string]> = [
  ["surface", "surface"],
  ["grid", "grid"],
  ["cardFill", "card-fill"],
  ["cardStroke", "card-stroke"],
  ["cardShadow", "card-shadow"],
  ["ink", "ink"],
  ["inkMuted", "ink-muted"],
  ["avatarFill", "avatar-fill"],
  ["edge", "edge"],
  ["linkFallback", "link-fallback"],
  ["frameFill", "frame-fill"],
  ["frameStroke", "frame-stroke"],
  ["frameLabel", "frame-label"],
  ["selection", "selection"],
  ["marquee", "marquee"],
  ["halo", "halo"],
  ["frameOpacity", "frame-opacity"],
  ["commsHead", "comms-head"],
];

export function themeCssVars(theme: Theme): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, name] of VARS) out[`--pm-${name}`] = String(theme[key]);
  for (const [attitude, color] of Object.entries(theme.attitude)) {
    out[`--pm-attitude-${attitude.replaceAll("+", "plus").replaceAll("-", "minus")}`] = color;
  }
  return out;
}

export function applyTheme(theme: Theme, el: HTMLElement | null = null): void {
  const target = el ?? (typeof document === "undefined" ? null : document.documentElement);
  if (!target) return;
  for (const [name, value] of Object.entries(themeCssVars(theme))) {
    target.style.setProperty(name, value);
  }
  target.dataset.theme = theme.name;
}

/**
 * Серый из ряда `index` / `count` для темы mono (R4 / BL-173).
 * Обычный режим — от тёмного к светлому; `invert` — от светлого к тёмному.
 */
export function monoGray(index: number, count: number, invert = false): string {
  const slots = Math.max(count, 1);
  const t = slots === 1 ? 0.45 : index / (slots - 1);
  const light = invert ? 0.92 - t * 0.5 : 0.12 + t * 0.62;
  const v = Math.round(Math.min(1, Math.max(0, light)) * 255);
  const hex = v.toString(16).padStart(2, "0");
  return `#${hex}${hex}${hex}`;
}
