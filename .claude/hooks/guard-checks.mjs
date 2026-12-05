#!/usr/bin/env node
// Hook PreToolUse: impede que agentes alterem os checks travados do loop
// (apps/api/test/aceite/ e .claude/loop/travas.json). Complementa a regra deny do
// settings.json, que não cobre comandos Bash. A integridade final é conferida por hash
// em scripts/loop/score.mjs.
import { readFileSync } from "node:fs";

const PROTEGIDO = /apps\/api\/test\/aceite|test\/aceite\/|travas\.json/;
const ESCRITA =
  /(^|[\s;&|(])(rm|mv|cp|tee|truncate|chmod|ln|touch|dd|install|unlink)\s|>{1,2}\s*\S*(test\/aceite|travas\.json)|\bsed\s+(-[a-zA-Z]*\s+)*-[a-zA-Z]*i|\bperl\s+-[a-zA-Z]*i|\bgit\s+(checkout|restore|rm|mv|reset|clean|stash|apply|am)\b|\b(node|deno|bun)\s+(-e|--eval|-p)\b|\b(python3?|ruby)\s/;

let entrada;
try {
  entrada = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}
const { tool_name: tool, tool_input: input = {} } = entrada;

const bloquear = (motivo) => {
  process.stderr.write(
    `Bloqueado: ${motivo}. Os checks de aceite estão travados (veja .claude/loop/program.md, regra 1). ` +
      "Se um check estiver errado, pare e peça a uma pessoa para corrigi-lo e rodar approve-checks --reaprovar.\n",
  );
  process.exit(2);
};

if (["Edit", "Write", "MultiEdit", "NotebookEdit"].includes(tool)) {
  const alvo = String(input.file_path ?? input.notebook_path ?? "");
  if (PROTEGIDO.test(alvo)) bloquear(`edição de ${alvo}`);
}

if (tool === "Bash") {
  const cmd = String(input.command ?? "");
  if (/approve-checks\.mjs.*--reaprovar/.test(cmd))
    bloquear("reaprovação de checks só pode ser feita por uma pessoa");
  if (PROTEGIDO.test(cmd) && ESCRITA.test(cmd))
    bloquear("comando que pode alterar arquivos travados");
}

process.exit(0);
