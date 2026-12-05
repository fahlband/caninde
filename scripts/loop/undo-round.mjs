#!/usr/bin/env node
// Desfaz uma rodada do loop sem perder nada: guarda as mudanças de apps/, packages/ e infra/
// num stash identificado. Pastas .claude/ e os rascunhos de checks ficam de fora.
//
// Uso: node scripts/loop/undo-round.mjs HU-15.2 3
import { spawnSync } from "node:child_process";
import { ROOT, fail, slugOf } from "./lib.mjs";

const [hu, rodada] = process.argv.slice(2);
const slug = slugOf(hu);
if (!/^\d+$/.test(rodada ?? ""))
  fail("Informe o número da rodada. Exemplo: undo-round.mjs HU-15.2 3");

const mensagem = `loop ${slug} rodada ${rodada} desfeita`;
const r = spawnSync(
  "git",
  [
    "stash",
    "push",
    "--include-untracked",
    "-m",
    mensagem,
    "--",
    "apps",
    "packages",
    "infra",
    ":(exclude,glob)**/.claude/**",
    ":(exclude)apps/api/test/rascunho",
  ],
  { cwd: ROOT, encoding: "utf8" },
);
if (r.status !== 0) fail(r.stderr || r.stdout);

const ref = spawnSync("git", ["rev-parse", "--short", "stash@{0}"], {
  cwd: ROOT,
  encoding: "utf8",
}).stdout.trim();
console.log(
  /No local changes/.test(r.stdout)
    ? "Nada a desfazer."
    : `✔ Rodada desfeita. Stash "${mensagem}" (${ref}).`,
);
