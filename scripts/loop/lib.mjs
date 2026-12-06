// Funções compartilhadas pelos scripts do loop (skill build).
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(fileURLToPath(import.meta.url), "../../..");
export const API_DIR = join(ROOT, "apps/api");
export const TRAVAS_PATH = join(ROOT, ".claude/loop/travas.json");
export const RESULTADOS_PATH = join(ROOT, ".claude/loop/resultados.jsonl");

/** "HU-15.2" ou "hu-15-2" → "hu-15-2". */
export function slugOf(hu) {
  const slug = String(hu ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!/^hu-\d+(-\d+)?$/.test(slug)) {
    fail(`Identificador de história inválido: "${hu}". Use, por exemplo, HU-15.2.`);
  }
  return slug;
}

export const rascunhoDir = (slug) => join(API_DIR, "test/rascunho", slug);
export const aceiteDir = (slug) => join(API_DIR, "test/aceite", slug);

/** Lista arquivos recursivamente, com caminho relativo à raiz do repositório. */
export function listFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [relative(ROOT, full)];
  });
}

export const sha256 = (path) =>
  createHash("sha256")
    .update(readFileSync(join(ROOT, path)))
    .digest("hex");

/**
 * Conta chamadas it(...)/test(...) de forma estática: a suíte pode nem compilar antes da
 * implementação. O lookbehind ignora métodos como `regex.test(...)`, que não são checks.
 */
export function countChecks(path) {
  const src = readFileSync(join(ROOT, path), "utf8");
  return (src.match(/(?<![\w$.])(it|test)(\.each\([^)]*\))?\s*\(/g) ?? []).length;
}

export function readTravas() {
  return existsSync(TRAVAS_PATH) ? JSON.parse(readFileSync(TRAVAS_PATH, "utf8")) : {};
}

export function readResultados() {
  if (!existsSync(RESULTADOS_PATH)) return [];
  return readFileSync(RESULTADOS_PATH, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));
}

export function fail(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}
