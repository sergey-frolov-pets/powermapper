// Версия сборки для бейджа в интерфейсе и для проверки заливки на Pages.
//
// Формат метки — semver X.Y.Z:
//   X.Y — из package.json (патч там-заглушка, на метку не влияет);
//   Z   — номер сборки (APP_BUILD / GITHUB_RUN_NUMBER, локально — число коммитов),
//         минус versionBuildBase (сброс серии при смене X.Y).
// Пример: version 0.2.0 + versionBuildBase 41 + APP_BUILD 42 → v0.2.1
// Хеш и дата — в подсказку и /version.json.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export interface BuildVersion {
  /** Короткая метка для интерфейса: `v0.2.1` (Z = номер сборки) */
  label: string;
  /** Расшифровка для подсказки: `сборка 1 · коммит 0deef1c · 05.12.2026 20:40` */
  title: string;
  /** Линия X.Y из package.json: `v0.2` */
  base: string;
  /** Z — номер сборки после сдвига versionBuildBase */
  build: string;
  /** Короткий хеш коммита или `local` вне git */
  sha: string;
  /** Дата сборки по Москве: `05.12.2026 20:40` */
  date: string;
  /** Машиночитаемая полная версия: `v0.2.1+0deef1c` */
  full: string;
}

interface PackageVersionFields {
  version?: string;
  /** Вычитается из APP_BUILD, чтобы Z начинался с 1 после смены X.Y. */
  versionBuildBase?: number;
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

function parseXY(version: string | undefined): { x: string; y: string } {
  const parts = (version ?? "0.0.0").split(".");
  return { x: parts[0] || "0", y: parts[1] || "0" };
}

export function resolveBuildVersion(root: string = process.cwd()): BuildVersion {
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as PackageVersionFields;
  const { x, y } = parseXY(pkg.version);
  const base = `v${x}.${y}`;
  const sha =
    process.env.GITHUB_SHA?.slice(0, 7) || git(root, ["rev-parse", "--short=7", "HEAD"]) || "local";
  const rawBuild =
    process.env.APP_BUILD ||
    process.env.GITHUB_RUN_NUMBER ||
    git(root, ["rev-list", "--count", "HEAD"]) ||
    "0";
  const offset = Number.isFinite(pkg.versionBuildBase) ? Number(pkg.versionBuildBase) : 0;
  const z = Math.max(0, Number(rawBuild) - offset);
  const build = String(Number.isFinite(z) ? z : 0);
  const date = moscowStamp();
  const label = `${base}.${build}`;
  const full = `${label}+${sha}`;
  return {
    label,
    title: `сборка ${build} · коммит ${sha} · ${date}`,
    base,
    build,
    sha,
    date,
    full,
  };
}
