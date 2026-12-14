/**
 * Полоса свойств карточки (BL-167): состав секций настраивается на документ.
 *
 * Секция бывает двух видов:
 * - `codes` — код из своего списка (цвет + расшифровка в легенде), значение
 *   берётся из поля карточки (role/influence/… или произвольное `fields`);
 * - `number` — число с цветовой шкалой: границы min/max и стопы `at` → цвет.
 *
 * По умолчанию секции повторяют code2graph: роль, влияние, действие, отношение.
 * Палитры и порядок совпадают с движком, поэтому старые карты выглядят как раньше.
 */
import { z } from "zod";
import type { Person } from "./doc";

export const stripCodeSchema = z.object({
  code: z.string().min(1),
  label: z.string().default(""),
  color: z.string().default("#d0d7de"),
});

export const stripStopSchema = z.object({
  /** Значение, на котором включается цвет. */
  at: z.number(),
  color: z.string().min(1),
});

export const stripSectionSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["codes", "number"]),
  label: z.string().default(""),
  /** Поле карточки: role/influence/action/attitude/team/gender или ключ `fields`. */
  field: z.string().min(1),
  codes: z.array(stripCodeSchema).default([]),
  min: z.number().default(0),
  max: z.number().default(100),
  /** Стопы цветовой шкалы. Пусто — цвет берётся из `codes[0]`. */
  stops: z.array(stripStopSchema).default([]),
  /** Знаков после запятой у числа: пусто — как есть, целое печатается без «.0». */
  digits: z.number().int().min(0).max(3).optional(),
});

export type StripCode = z.infer<typeof stripCodeSchema>;
export type StripStop = z.infer<typeof stripStopSchema>;
export type StripSection = z.infer<typeof stripSectionSchema>;
export type Strip = { counterpart: boolean; sections: StripSection[] };

export const stripSchema = z.object({
  /** Полоса «визави» под чипами: выключена — карточка ниже и полосы нет. */
  counterpart: z.boolean().default(true),
  sections: z.array(stripSectionSchema).default(() => defaultStripSections()),
});

/** Палитры движка code2graph: те же коды и цвета, что были до конструктора. */
export const ROLE_CODES: StripCode[] = [
  { code: "E", label: "Endorser", color: "#e5534b" },
  { code: "D", label: "Decider", color: "#2da44e" },
  { code: "A", label: "Assessor", color: "#e7a0b4" },
  { code: "U", label: "User", color: "#5b8def" },
  { code: "C", label: "Coach", color: "#e3c34a" },
];

export const INFLUENCE_CODES: StripCode[] = [
  { code: "L", label: "Large", color: "#2da44e" },
  { code: "M", label: "Medium", color: "#e7a0b4" },
  { code: "S", label: "Small", color: "#9ec9e8" },
];

export const ACTION_CODES: StripCode[] = [
  { code: "U", label: "Urgent", color: "#2da44e" },
  { code: "S", label: "Significant", color: "#e7a0b4" },
  { code: "M", label: "Modest", color: "#9ec9e8" },
];

export const ATTITUDE_CODES: StripCode[] = [
  { code: "++", label: "Enthusiastic", color: "#1a7f37" },
  { code: "+", label: "Positive", color: "#8fd18a" },
  { code: "0", label: "Neutral", color: "#f6f8fa" },
  { code: "-", label: "Negative", color: "#e7a0b4" },
  { code: "--", label: "Hostile", color: "#e5534b" },
];

/** Шкала по умолчанию: три стопа, красный → жёлтый → зелёный. */
export const DEFAULT_STOPS: StripStop[] = [
  { at: 0, color: "#e5534b" },
  { at: 50, color: "#e3c34a" },
  { at: 100, color: "#2da44e" },
];

/** Состав как в code2graph. */
export function defaultStripSections(): StripSection[] {
  const codes = (id: string, label: string, field: string, list: StripCode[]): StripSection => ({
    id,
    kind: "codes",
    label,
    field,
    codes: list.map((c) => ({ ...c })),
    min: 0,
    max: 100,
    stops: [],
  });
  return [
    codes("role", "Роль", "role", ROLE_CODES),
    codes("influence", "Влияние", "influence", INFLUENCE_CODES),
    codes("action", "Действие", "action", ACTION_CODES),
    codes("attitude", "Отношение", "attitude", ATTITUDE_CODES),
  ];
}

export const DEFAULT_STRIP: Strip = { counterpart: true, sections: defaultStripSections() };

export interface StripPreset {
  id: string;
  label: string;
  /** Коротко, что получится. */
  hint: string;
  build: () => Strip;
}

export const STRIP_PRESETS: StripPreset[] = [
  {
    id: "code2graph",
    label: "Как в code2graph",
    hint: "роль, влияние, действие, отношение",
    build: () => ({ counterpart: true, sections: defaultStripSections() }),
  },
  {
    id: "roles",
    label: "Только роли",
    hint: "E / D / A / U / C",
    build: () => ({
      counterpart: true,
      sections: defaultStripSections().filter((s) => s.id === "role"),
    }),
  },
  {
    id: "attitude",
    label: "Только отношение",
    hint: "++ / + / 0 / - / --",
    build: () => ({
      counterpart: true,
      sections: defaultStripSections().filter((s) => s.id === "attitude"),
    }),
  },
  {
    id: "influence-score",
    label: "Влияние числом",
    hint: "шкала 0–100, три стопа",
    build: () => ({
      counterpart: true,
      sections: [
        {
          id: "influence-number",
          kind: "number",
          label: "Влияние, 0–100",
          field: "influenceScore",
          codes: [],
          min: 0,
          max: 100,
          stops: DEFAULT_STOPS.map((s) => ({ ...s })),
        },
      ],
    }),
  },
  {
    id: "empty",
    label: "Пустая полоса",
    hint: "без чипов, только визави",
    build: () => ({ counterpart: true, sections: [] }),
  },
];

/** Значение поля карточки: типовые атрибуты, затем произвольные `fields`. */
export function personField(person: Person, field: string): string | undefined {
  const direct = (person as unknown as Record<string, unknown>)[field];
  if (typeof direct === "string" && direct !== "") return direct;
  const extra = person.fields?.[field];
  return extra !== undefined && extra !== "" ? extra : undefined;
}

/** Число из поля: «72», «72,5», «72.5» — иначе null. */
export function personNumber(person: Person, field: string): number | null {
  const raw = personField(person, field);
  if (raw === undefined) return null;
  const value = Number(raw.replace(",", ".").trim());
  return Number.isFinite(value) ? value : null;
}

export function formatNumber(value: number, digits?: number): string {
  if (digits !== undefined) return value.toFixed(digits);
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}

function hexToRgb(color: string): [number, number, number] {
  const hex = color.replace("#", "").trim();
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((c) => c + c)
          .join("")
      : hex.padEnd(6, "0").slice(0, 6);
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

/** Цвет значения по шкале: между стопами — линейная смесь, вне — крайние цвета. */
export function scaleColor(stops: StripStop[], value: number, fallback = "#d0d7de"): string {
  const sorted = [...stops].sort((a, b) => a.at - b.at);
  if (sorted.length === 0) return fallback;
  if (value <= sorted[0]!.at) return sorted[0]!.color;
  const last = sorted[sorted.length - 1]!;
  if (value >= last.at) return last.color;
  for (let index = 1; index < sorted.length; index += 1) {
    const hi = sorted[index]!;
    const lo = sorted[index - 1]!;
    if (value > hi.at) continue;
    const t = (value - lo.at) / (hi.at - lo.at || 1);
    const a = hexToRgb(lo.color);
    const b = hexToRgb(hi.color);
    return rgbToHex([
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ]);
  }
  return last.color;
}

export interface StripChipView {
  /** Текст в чипе: код или число. */
  code: string;
  /** Расшифровка: подпись кода или подпись секции. */
  label: string;
  color: string;
  /** Числовая секция: значение для легенды (шкала). */
  value?: number;
}

/** Что нарисовать в секции для этой карточки; null — пустой чип. */
export function stripChip(person: Person, section: StripSection): StripChipView | null {
  if (section.kind === "number") {
    const value = personNumber(person, section.field);
    if (value === null) return null;
    const clamped = Math.min(section.max, Math.max(section.min, value));
    return {
      code: formatNumber(value, section.digits),
      label: section.label || section.field,
      color: scaleColor(section.stops, clamped),
      value,
    };
  }
  const raw = personField(person, section.field);
  if (!raw) return null;
  const hit = section.codes.find((c) => c.code === raw);
  if (!hit) return null;
  return { code: hit.code, label: hit.label || section.label || hit.code, color: hit.color };
}

export interface StripLegendItem {
  text: string;
  label: string;
  color: string;
}

export interface StripLegendBlock {
  id: string;
  label: string;
  kind: StripSection["kind"];
  items: StripLegendItem[];
  /** Числовая секция: границы и стопы для полоски шкалы. */
  scale?: { min: number; max: number; stops: StripStop[] };
}

/** Легенда полосы: коды с расшифровкой и шкалы числовых секций. */
export function stripLegend(sections: StripSection[]): StripLegendBlock[] {
  return sections.map((section) => {
    if (section.kind === "number") {
      return {
        id: section.id,
        label: section.label || section.field,
        kind: section.kind,
        items: [],
        scale: { min: section.min, max: section.max, stops: section.stops },
      };
    }
    return {
      id: section.id,
      label: section.label || section.field,
      kind: section.kind,
      items: section.codes.map((c) => ({
        text: c.code,
        label: c.label,
        color: c.color,
      })),
    };
  });
}

/** Стабильный id новой секции: `section`, `section-2`, … */
export function nextSectionId(sections: StripSection[], base = "section"): string {
  const taken = new Set(sections.map((s) => s.id));
  if (!taken.has(base)) return base;
  let index = 2;
  while (taken.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

/** Пустая секция для конструктора. */
export function blankSection(sections: StripSection[]): StripSection {
  const id = nextSectionId(sections);
  return {
    id,
    kind: "codes",
    label: "Свойство",
    field: id,
    codes: [{ code: "A", label: "", color: "#5b8def" }],
    min: 0,
    max: 100,
    stops: DEFAULT_STOPS.map((s) => ({ ...s })),
  };
}

const BUILTIN_FIELD_CODES: Record<string, StripCode[]> = {
  role: ROLE_CODES,
  influence: INFLUENCE_CODES,
  action: ACTION_CODES,
  attitude: ATTITUDE_CODES,
};

/** Коды поля так, как они стоят в полосе документа. Нет секции — палитра code2graph. */
export function codesForField(strip: Strip | undefined, field: string): StripCode[] {
  const section = strip?.sections.find((item) => item.kind === "codes" && item.field === field && item.codes.length > 0);
  if (section) return section.codes;
  return BUILTIN_FIELD_CODES[field] ?? [];
}

/** Импорт полосы из другого документа: принимает полный документ или сам Strip. */
export function stripFromUnknown(input: unknown): Strip | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const candidate =
    raw.strip && typeof raw.strip === "object"
      ? raw.strip
      : raw.sections !== undefined
        ? raw
        : null;
  if (!candidate) return null;
  const parsed = stripSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/** Полоса совпадает с составом code2graph — в .mmd её можно не писать. */
export function stripIsDefault(strip: Strip): boolean {
  if (!strip || strip.counterpart !== true) return false;
  try {
    return JSON.stringify(strip.sections) === JSON.stringify(defaultStripSections());
  } catch {
    return false;
  }
}
