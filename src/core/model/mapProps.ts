/**
 * Свойства карты без людей и связей: мета, легенда, коммуникации,
 * стиль подчинения, полоса свойств и типы связей.
 * Файл можно перенести на другую карту.
 */
import { z } from "zod";
import {
  type LinkStyleDef,
  type PowerMapDoc,
  linkStyleSchema,
  strokeSchema,
} from "./doc";
import { stripFromUnknown, stripSchema, type Strip } from "./strip";

export const MAP_PROPS_KIND = "powermap-properties";
export const MAP_PROPS_VERSION = 1;

const mapMetaSchema = z.object({
  title: z.string().optional(),
  company: z.string().optional(),
  locale: z.string().optional(),
  theme: z.enum(["light", "dark", "mono"]).optional(),
  author: z.string().optional(),
  version: z.string().optional(),
  description: z.string().optional(),
});

export const mapPropsSchema = z.object({
  kind: z.literal(MAP_PROPS_KIND),
  version: z.literal(MAP_PROPS_VERSION),
  meta: mapMetaSchema.optional(),
  legendOn: z.boolean().optional(),
  comms: z.boolean().optional(),
  reportsStyle: strokeSchema.optional(),
  strip: stripSchema.optional(),
  linkStyles: z.array(linkStyleSchema).optional(),
});

export type MapProps = z.infer<typeof mapPropsSchema>;

export function exportMapProps(doc: PowerMapDoc): MapProps {
  return {
    kind: MAP_PROPS_KIND,
    version: MAP_PROPS_VERSION,
    meta: {
      title: doc.meta.title,
      company: doc.meta.company,
      locale: doc.meta.locale,
      theme: doc.meta.theme,
      author: doc.meta.author,
      version: doc.meta.version,
      description: doc.meta.description,
    },
    legendOn: doc.legend.on,
    comms: doc.comms,
    reportsStyle: doc.reportsStyle,
    strip: doc.strip,
    linkStyles: doc.linkStyles,
  };
}

function asRecord(input: unknown): Record<string, unknown> | null {
  if (!input || typeof input !== "object") return null;
  return input as Record<string, unknown>;
}

function metaFromRaw(raw: Record<string, unknown> | null): MapProps["meta"] | undefined {
  if (!raw) return undefined;
  const parsed = mapMetaSchema.safeParse({
    title: typeof raw.title === "string" ? raw.title : undefined,
    company: typeof raw.company === "string" ? raw.company : undefined,
    locale: typeof raw.locale === "string" ? raw.locale : undefined,
    theme: raw.theme,
    author: typeof raw.author === "string" ? raw.author : undefined,
    version: typeof raw.version === "string" ? raw.version : undefined,
    description: typeof raw.description === "string" ? raw.description : undefined,
  });
  return parsed.success ? parsed.data : undefined;
}

/** Файл свойств или целый документ: берём только настройки карты. */
export function parseMapProps(input: unknown): MapProps | null {
  const direct = mapPropsSchema.safeParse(input);
  if (direct.success) return direct.data;
  const raw = asRecord(input);
  if (!raw) return null;
  const strip = stripFromUnknown(raw);
  const meta = metaFromRaw(asRecord(raw.meta));
  const legend = asRecord(raw.legend);
  const legendOn = typeof legend?.on === "boolean" ? legend.on : undefined;
  const comms = typeof raw.comms === "boolean" ? raw.comms : undefined;
  const reports = strokeSchema.safeParse(raw.reportsStyle);
  const links = z.array(linkStyleSchema).safeParse(raw.linkStyles);
  if (!strip && !meta && legendOn === undefined && comms === undefined && !reports.success && !links.success) {
    return null;
  }
  const candidate: MapProps = {
    kind: MAP_PROPS_KIND,
    version: MAP_PROPS_VERSION,
    meta,
    legendOn,
    comms,
    reportsStyle: reports.success ? reports.data : undefined,
    strip: strip ?? undefined,
    linkStyles: links.success ? links.data : undefined,
  };
  const parsed = mapPropsSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

function assignMeta(meta: PowerMapDoc["meta"], incoming: NonNullable<MapProps["meta"]>): void {
  if (incoming.title !== undefined) meta.title = incoming.title;
  if (incoming.company !== undefined) meta.company = incoming.company;
  if (incoming.locale !== undefined) meta.locale = incoming.locale;
  if (incoming.theme !== undefined) meta.theme = incoming.theme;
  if (incoming.author !== undefined) meta.author = incoming.author;
  if (incoming.version !== undefined) meta.version = incoming.version;
  if (incoming.description !== undefined) meta.description = incoming.description;
}

export function applyMapProps(doc: PowerMapDoc, props: MapProps): PowerMapDoc {
  const meta = { ...doc.meta };
  if (props.meta) assignMeta(meta, props.meta);
  const strip: Strip = props.strip ?? doc.strip;
  const linkStyles: LinkStyleDef[] = props.linkStyles ?? doc.linkStyles;
  return {
    ...doc,
    meta,
    legend: props.legendOn === undefined ? doc.legend : { ...doc.legend, on: props.legendOn },
    comms: props.comms ?? doc.comms,
    reportsStyle: props.reportsStyle ?? doc.reportsStyle,
    strip,
    linkStyles,
  };
}
