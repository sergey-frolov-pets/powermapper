// Версия сборки для бейджа в интерфейсе и для проверки заливки на Pages.
//
// Правило: версия меняется на каждой сборке. База (v0.1.0) — из package.json,
// номер сборки — из CI (APP_BUILD / GITHUB_RUN_NUMBER), локально — число коммитов.
// Короткий хеш коммита и дата уходят в подсказку к бейджу и в /version.json.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export interface BuildVersion {
  /** Короткая метка для интерфейса: `v0.1.0·48` */
  label: string;
  /** Расшифровка для подсказки: `сборка 48 · коммит 0deef1c · 05.12.2026 20:40` */
  title: string;
  /** Базовая версия из package.json: `v0.1.0` */
  base: string;
  /** Номер сборки: запуск CI, локально — число коммитов */
  build: string;
  /** Короткий хеш коммита или `local` вне git */
  sha: string;
  /** Дата сборки по Москве: `05.12.2026 20:40` */
  date: string;
  /** Машиночитаемая полная версия: `v0.1.0+48.0deef1c` */
  full: string;
}

function git(root: string, args: string[]): string {
  try {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

/** Дата и время по Москве; CI работает в UTC, поэтому не берём локальную зону. */
function moscowStamp(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}.${get("month")}.${get("year")} ${get("hour")}:${get("minute")}`;
}

export function resolveBuildVersion(root: string = process.cwd()): BuildVersion {
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
    version?: string;
  };
  const base = `v${pkg.version ?? "0.0.0"}`;
  const sha =
    process.env.GITHUB_SHA?.slice(0, 7) || git(root, ["rev-parse", "--short=7", "HEAD"]) || "local";
  const build =
    process.env.APP_BUILD ||
    process.env.GITHUB_RUN_NUMBER ||
    git(root, ["rev-list", "--count", "HEAD"]) ||
    "0";
  const date = moscowStamp();
  const full = `${base}+${build}.${sha}`;
  return {
    label: `${base}·${build}`,
    title: `сборка ${build} · коммит ${sha} · ${date}`,
    base,
    build,
    sha,
    date,
    full,
  };
}
