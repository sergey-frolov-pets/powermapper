import { z } from "zod";
import { defaultStripSections, stripSchema } from "./strip";

export const SCHEMA_VERSION = 2;

export const strokeSchema = z.enum(["solid", "dash", "dot", "dashdot"]);

export const personSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    title: z.string().optional(),
    role: z.enum(["E", "D", "A", "U", "C"]).optional(),
    influence: z.enum(["L", "M", "S"]).optional(),
    action: z.enum(["U", "S", "M"]).optional(),
    attitude: z.enum(["++", "+", "0", "-", "--"]).optional(),
    counterpart: z.string().optional(),
    gender: z.enum(["m", "f", "?"]).optional(),
    team: z.string().optional(),
    color: z.string().optional(),
    notes: z.string().optional(),
    fields: z.record(z.string()).optional(),
    photoUrl: z.string().optional(),
    /** Аватар на карточке: false — показывать только текст (avatar=off). */
    avatar: z.boolean().optional(),
    photo: z
      .object({ assetId: z.string().min(1), mode: z.enum(["photo", "silhouette"]) })
      .optional(),
  })
  .passthrough();

export const relationSchema = z
  .object({
    id: z.string().min(1),
    from: z.string().min(1),
    to: z.string().min(1),
    kind: z.enum(["reports", "influence"]),
    /** Устарело со схемы 2: стиль линии переехал на тип связи / doc.reportsStyle. */
    style: strokeSchema.optional(),
    linkType: z.string().optional(),
    label: z.string().optional(),
    /** Устарело со схемы 2: толщина переехала на тип связи. */
    width: z.number().positive().optional(),
    /** Устарело: двусторонняя стрелка. Читается как fromArrow/toArrow = arrow. */
    both: z.boolean().optional(),
    /** Наконечник в начале (from). Пусто — нет (или оба arrow при both). */
    fromArrow: z.enum(["none", "arrow"]).optional(),
    /** Наконечник в конце (to). Пусто — стрелка (или оба arrow при both). */
    toArrow: z.enum(["none", "arrow"]).optional(),
    /** Стиль линии: прямая или ломаная. `curve` — устаревший алиас ломаной. Пусто — ломаная. */
    line: z.enum(["straight", "elbow", "curve"]).optional(),
    /** Ручные изгибы связи: мировые координаты опорных точек. Пусто — авто-роутинг. */
    via: z.array(z.object({ x: z.number(), y: z.number() })).optional(),
    /** Явно выбранные грани якорей (после драга). Пусто — авто по потоку. */
    fromSide: z.enum(["top", "bottom", "left", "right"]).optional(),
    toSide: z.enum(["top", "bottom", "left", "right"]).optional(),
    /** Предпочтительная координата вдоль грани (порядок even-slots). */
    fromAlong: z.number().optional(),
    toAlong: z.number().optional(),
    /** Ручная позиция подписи связи. Пусто — середина трассы. */
    labelAt: z.object({ x: z.number(), y: z.number() }).optional(),
  })
  .passthrough();

export const teamSchema = z
  .object({
    id: z.string().min(1),
    label: z.string().optional(),
    parent: z.string().optional(),
    fill: z.string().optional(),
    stroke: z.string().optional(),
    style: strokeSchema.optional(),
    strokeWidth: z.number().optional(),
    radius: z.number().optional(),
    padding: z.number().optional(),
    frame: z.boolean().optional(),
    /** Видимая глубина структур внутри группы: undefined — все уровни. */
    levels: z.number().int().min(0).optional(),
  })
  .passthrough();

export const linkStyleSchema = z.object({
  name: z.string().min(1),
  color: z.string(),
  style: strokeSchema,
  label: z.string(),
  width: z.number().positive(),
  /** Наконечники по типу связи: end — только в конце (по умолчанию), both — с обеих сторон, none — без стрелок. */
  arrows: z.enum(["end", "both", "none"]).optional(),
});

const anchorSideSchema = z.enum(["top", "bottom", "left", "right"]);
const pointSchema = z.object({ x: z.number(), y: z.number() });

/** Ручная геометрия одного вида карточек: позиции, подписи, линии, легенда и таблица. */
export const viewLayoutSchema = z.object({
  positions: z.record(z.object({ x: z.number(), y: z.number(), pinned: z.boolean().optional() })),
  relations: z.record(
    z.object({
      via: z.array(pointSchema).optional(),
      labelAt: pointSchema.optional(),
      fromSide: anchorSideSchema.optional(),
      toSide: anchorSideSchema.optional(),
      fromAlong: z.number().optional(),
      toAlong: z.number().optional(),
    }),
  ),
  /** Своя точка легенды. Пусто — автоподстановка под картой. */
  legend: pointSchema.optional(),
  /** Своя точка таблицы коммуникаций. Пусто — автоподстановка. */
  commsAt: pointSchema.optional(),
});

export const metaSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  company: z.string().optional(),
  locale: z.string().default("ru"),
  theme: z.enum(["light", "dark", "mono"]).default("light"),
  /** Автор карты — карточка «Карта влияния». */
  author: z.string().optional(),
  /** Версия карты — свободная строка («1.2», «черновик»). */
  version: z.string().optional(),
  /** Короткое описание карты. */
  description: z.string().optional(),
});

export const docSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    meta: metaSchema,
    people: z.array(personSchema),
    relations: z.array(relationSchema),
    teams: z.array(teamSchema).default([]),
    legend: z
      .object({
        on: z.boolean(),
        /** Мировые координаты коробки легенды; пусто — под картой. */
        x: z.number().optional(),
        y: z.number().optional(),
      })
      .default({ on: true }),
    /** Полоса свойств карточки: состав секций и полоса визави (BL-167). */
    strip: stripSchema.default({ counterpart: true, sections: defaultStripSections() }),
    comms: z.boolean().default(false),
    /** Стиль стрелок подчинения: на карте, не на связи (со схемы 2). */
    reportsStyle: strokeSchema.default("solid"),
    /** Мировая позиция таблицы коммуникаций; пусто — под картой/легендой. */
    commsAt: z.object({ x: z.number(), y: z.number() }).optional(),
    linkStyles: z.array(linkStyleSchema).default([]),
    positions: z
      .record(z.object({ x: z.number(), y: z.number(), pinned: z.boolean().optional() }))
      .default({}),
    /** Снимки полного и компактного вида: карточки, линии, легенда и таблица не смешиваются. */
    viewLayouts: z
      .object({
        full: viewLayoutSchema.optional(),
        compact: viewLayoutSchema.optional(),
      })
      .optional(),
    /** Вид, которому принадлежат текущие positions и геометрия связей. */
    activeView: z.enum(["full", "compact"]).optional(),
    presentation: z.unknown().optional(),
    assets: z
      .record(
        z.object({
          kind: z.literal("photo"),
          width: z.number(),
          height: z.number(),
          /** Уменьшенный снимок для рендера и экспорта: SVG и .mmd не читают IndexedDB. */
          dataUrl: z.string().optional(),
        }),
      )
      .default({}),
  })
  .passthrough();

export type Person = z.infer<typeof personSchema>;
export type Relation = z.infer<typeof relationSchema>;
export type Team = z.infer<typeof teamSchema>;
export type LinkStyleDef = z.infer<typeof linkStyleSchema>;
export type PowerMapDoc = z.infer<typeof docSchema>;

export class DocError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DocError";
  }
}

export function newDocId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function newDoc(title = "Новая карта"): PowerMapDoc {
  return docSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    meta: { id: newDocId(), title, locale: "ru", theme: "light" },
    people: [],
    relations: [],
    teams: [],
    legend: { on: true },
    // Секции — по умолчанию code2graph; пустой массив означает «полосы нет».
    strip: { counterpart: true, sections: defaultStripSections() },
    comms: false,
    linkStyles: [],
    positions: {},
    assets: {},
  });
}

/** Миграции схемы: каждый шаг поднимает версию на одну. */
const migrations: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {
  0: (raw) => ({
    ...raw,
    meta: {
      id: newDocId(),
      title: "Импортированная карта",
      locale: "ru",
      theme: "light",
      ...(typeof raw.meta === "object" && raw.meta ? raw.meta : {}),
    },
    positions: raw.positions ?? {},
    assets: raw.assets ?? {},
    teams: raw.teams ?? [],
    relations: raw.relations ?? [],
    people: raw.people ?? [],
  }),
  1: (raw) => {
    // Схема 2: стиль/толщина связи переехали на тип связи и doc.reportsStyle.
    const relations = Array.isArray(raw.relations) ? raw.relations : [];
    let reportsStyle = raw.reportsStyle;
    const cleaned = relations.map((r) => {
      if (typeof r !== "object" || r === null) return r;
      const { style: _s, width: _w, ...rest } = r as Record<string, unknown>;
      return rest;
    });
    // Старый стиль подчинения (`style=dash` на полках и `-.->`) → общий reportsStyle.
    for (const r of relations) {
      if (
        typeof r === "object" && r !== null &&
        r.kind === "reports" && r.style !== undefined && r.style !== "solid"
      ) {
        reportsStyle = r.style;
        break;
      }
    }
    return { ...raw, relations: cleaned, reportsStyle: reportsStyle ?? "solid" };
  },
};

export interface MigrateResult {
  doc: PowerMapDoc;
  migratedFrom: number | null;
}

export function migrateDoc(input: unknown): MigrateResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new DocError("Документ должен быть JSON-объектом");
  }
  let raw = input as Record<string, unknown>;
  const started = typeof raw.schemaVersion === "number" ? (raw.schemaVersion as number) : 0;
  if (started > SCHEMA_VERSION) {
    throw new DocError(
      `Документ новее приложения: схема ${started}, поддерживается ${SCHEMA_VERSION}`,
    );
  }
  let version = started;
  while (version < SCHEMA_VERSION) {
    const step = migrations[version];
    if (!step) throw new DocError(`Нет миграции со схемы ${version}`);
    raw = step(raw);
    version += 1;
    raw.schemaVersion = version;
  }
  const parsed = docSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new DocError(
      `Документ не соответствует схеме: ${first?.path.join(".") || "—"} ${first?.message ?? ""}`.trim(),
    );
  }
  return { doc: parsed.data, migratedFrom: started === SCHEMA_VERSION ? null : started };
}
