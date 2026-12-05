#!/usr/bin/env node
// Nota de uma rodada do loop. Confere a integridade dos checks travados, roda a suíte
// da API, o typecheck e o lint, e imprime um JSON com a sugestão de manter ou desfazer.
//
// Uso: node scripts/loop/score.mjs HU-15.2 [--sem-lint]
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import {
  API_DIR,
  ROOT,
  aceiteDir,
  listFiles,
  readResultados,
  readTravas,
  sha256,
  slugOf,
  fail,
} from "./lib.mjs";

const [hu, ...flags] = process.argv.slice(2);
const slug = slugOf(hu);
const trava = readTravas()[slug];
if (!trava) fail(`Checks de ${slug} não estão travados. Rode approve-checks primeiro.`);

const run = (cmd, args, cwd = ROOT) => {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return {
    ok: r.status === 0,
    saida: `${r.stdout ?? ""}${r.stderr ?? ""}`.split("\n").slice(-40).join("\n"),
  };
};

// 1. Integridade: os arquivos travados existem, estão iguais e nenhum foi adicionado.
const atuais = listFiles(aceiteDir(slug));
const violacoes = [
  ...Object.entries(trava.arquivos)
    .filter(([arq, hash]) => !existsSync(join(ROOT, arq)) || sha256(arq) !== hash)
    .map(([arq]) => `alterado ou removido: ${arq}`),
  ...atuais.filter((a) => !(a in trava.arquivos)).map((a) => `arquivo novo: ${a}`),
];

// 2. Suíte completa da API (aceite + regressão).
run("pnpm", ["--filter", "@caninde/shared", "build"]);
run("pnpm", ["exec", "prisma", "generate"], API_DIR);
const out = join(mkdtempSync(join(tmpdir(), "caninde-score-")), "vitest.json");
const vitest = run(
  "pnpm",
  ["exec", "vitest", "run", "--reporter=json", `--outputFile=${out}`],
  API_DIR,
);
if (!existsSync(out)) fail(`Vitest não gerou relatório:\n${vitest.saida}`);
const relatorio = JSON.parse(readFileSync(out, "utf8"));

const prefixoAceite = `test/aceite/${slug}/`;
const aceite = { passando: 0, falhando: [] };
const regressoes = [];
for (const arquivo of relatorio.testResults ?? []) {
  const rel = relative(API_DIR, arquivo.name);
  if (rel.startsWith("test/rascunho/")) continue;
  const ehAceite = rel.startsWith(prefixoAceite);
  const asserts = arquivo.assertionResults ?? [];
  // Suíte que nem carrega (import de módulo inexistente, erro de setup) não tem asserts.
  if (asserts.length === 0 && arquivo.status === "failed") {
    const msg = `${rel}: suíte não carregou: ${String(arquivo.message ?? "").split("\n")[0]}`;
    (ehAceite ? aceite.falhando : regressoes).push(msg);
    continue;
  }
  for (const a of asserts) {
    if (a.status === "passed") {
      if (ehAceite) aceite.passando++;
    } else if (a.status === "failed") {
      const msg = `${rel} › ${a.fullName}: ${String(a.failureMessages?.[0] ?? "").split("\n")[0]}`;
      (ehAceite ? aceite.falhando : regressoes).push(msg);
    } else if (ehAceite) {
      aceite.falhando.push(`${rel} › ${a.fullName}: status ${a.status} (pulado não conta)`);
    }
  }
}
const total = Math.max(trava.total, aceite.passando + aceite.falhando.length);

// 3. Typecheck e lint de todo o monorepo.
const typecheck = run("pnpm", ["-r", "typecheck"]);
const lint = flags.includes("--sem-lint")
  ? { ok: true, saida: "pulado" }
  : run("pnpm", ["-r", "lint"]);

// 4. Sugestão conforme a regra 3 do program.md.
const melhorAnterior = Math.max(
  -1,
  ...readResultados()
    .filter((r) => slugOf(r.hu) === slug && r.decisao === "mantida")
    .map((r) => Number(String(r.checks).split("/")[0]) || 0),
);
const manter =
  violacoes.length === 0 &&
  regressoes.length === 0 &&
  typecheck.ok &&
  lint.ok &&
  aceite.passando > melhorAnterior;

console.log(
  JSON.stringify(
    {
      hu: trava.hu,
      integridade: violacoes.length === 0 ? "ok" : violacoes,
      checks: `${aceite.passando}/${total}`,
      todosPassam: aceite.passando === total && aceite.falhando.length === 0,
      falhando: aceite.falhando,
      regressoes,
      typecheck: typecheck.ok ? "ok" : typecheck.saida,
      lint: lint.ok ? "ok" : lint.saida,
      melhorAnterior: melhorAnterior < 0 ? null : melhorAnterior,
      sugestao: manter ? "manter" : "desfazer",
    },
    null,
    2,
  ),
);
