#!/usr/bin/env node
// Trava os checks aprovados de uma história: move-os de test/rascunho/<slug>/ para
// test/aceite/<slug>/ e grava o hash de cada arquivo em .claude/loop/travas.json.
//
// Uso:
//   node scripts/loop/approve-checks.mjs HU-15.2
//   node scripts/loop/approve-checks.mjs HU-15.2 --reaprovar   (somente uma pessoa, após editar um check à mão)
import { mkdirSync, renameSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import {
  ROOT,
  TRAVAS_PATH,
  aceiteDir,
  countChecks,
  fail,
  listFiles,
  rascunhoDir,
  readTravas,
  sha256,
  slugOf,
} from "./lib.mjs";

const [hu, flag] = process.argv.slice(2);
const slug = slugOf(hu);
const reaprovar = flag === "--reaprovar";
const travas = readTravas();
const destino = aceiteDir(slug);

if (reaprovar) {
  if (!existsSync(destino)) fail(`Não há checks travados em ${relative(ROOT, destino)}.`);
} else {
  if (travas[slug] || existsSync(destino)) {
    fail(
      `Os checks de ${slug} já estão travados. Para mudá-los, uma pessoa edita e roda com --reaprovar.`,
    );
  }
  const arquivos = listFiles(rascunhoDir(slug));
  if (arquivos.length === 0)
    fail(`Nenhum check em ${relative(ROOT, rascunhoDir(slug))}. Use a skill write-checks.`);
  for (const arq of arquivos) {
    const alvo = join(destino, relative(rascunhoDir(slug), join(ROOT, arq)));
    mkdirSync(dirname(alvo), { recursive: true });
    renameSync(join(ROOT, arq), alvo);
  }
  rmSync(rascunhoDir(slug), { recursive: true, force: true });
}

const arquivos = listFiles(destino);
travas[slug] = {
  hu: String(hu).toUpperCase(),
  aprovadoEm: new Date().toISOString(),
  total: arquivos.reduce((n, a) => n + countChecks(a), 0),
  arquivos: Object.fromEntries(arquivos.map((a) => [a, sha256(a)])),
};
writeFileSync(TRAVAS_PATH, `${JSON.stringify(travas, null, 2)}\n`);

console.log(
  `✔ ${arquivos.length} arquivo(s), ${travas[slug].total} check(s) travados em ${relative(ROOT, destino)}`,
);
console.log(
  `  Próximo passo: git add ${relative(ROOT, destino)} .claude/loop/travas.json && git commit`,
);
