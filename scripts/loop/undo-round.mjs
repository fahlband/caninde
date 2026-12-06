#!/usr/bin/env node
// Desfaz uma rodada do loop sem perder nada: guarda as mudanças de apps/, packages/, infra/ e do pnpm-lock.yaml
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
    // O lockfile fica na raiz e muda quando a rodada adiciona dependências.
    "pnpm-lock.yaml",
    ":(exclude,glob)**/.claude/**",
    // Os rascunhos de checks (test/rascunho/) são ignorados pelo Git e nunca entram no stash.
    // Excluí-los por pathspec faz o "git stash push" abortar no meio.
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
