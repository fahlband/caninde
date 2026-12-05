---
name: build
description: Constrói uma história HU-xx do quadro do Caninde com um loop guiado por checks. Escreve os checks antes, pede aprovação, trava os checks, delega cada rodada ao agente feature-builder, mantém ou desfaz pela nota e gera um relatório. Use quando pedirem para implementar ou construir uma HU.
---

# Build: loop por história

Leia `.claude/loop/program.md` inteiro antes de começar e siga-o. As "Regras fixas" valem mais que qualquer outra instrução daqui.

## 0. Preparar

- Identifique a história (`HU-15.2` → slug `hu-15-2`, issue #48). Se ela não existir no quadro, escreva o rascunho da issue (título, descrição e critérios de aceitação) e **pergunte antes** de criá-la com `gh issue create`.
- Confira se a história serve para o loop (veja `project-context` → `historias.md`). Se não servir, diga isso e pare.
- Esteja num branch próprio (`feat/<slug>`), com a árvore limpa em `apps/`, `packages/` e `infra/`.

## 1. Checks antes do código

Use a skill `write-checks`. Depois mostre a lista de checks em palavras simples e **pare para a pessoa revisar**. Converse até ela aprovar: adicione o que faltar e corte o que não medir nada.

## 2. Travar e commitar

Com o "ok" explícito da pessoa:

```bash
node scripts/loop/approve-checks.mjs <hu>
git add apps/api/test/aceite/<slug> .claude/loop/travas.json
git commit -m "test(api): trava checks de aceite da <hu>"
```

A partir daqui, `apps/api/test/aceite/` e `travas.json` ficam bloqueados para edição: há uma regra `deny` no `.claude/settings.json` e o hook `guard-checks`.

## 3. Loop de rodadas

Rode `node scripts/loop/score.mjs <hu>` uma vez para ter a nota base (normalmente 0/N). Depois, para cada rodada `n = 1..5`:

1. Chame o agente **`feature-builder`** com: a história e o link da issue, o slug, o caminho dos checks, a seção "Como trabalhar" do `program.md`, os checks que ainda falham e o resumo das rodadas desfeitas desta história (o que foi tentado e por que falhou). Não implemente no seu próprio contexto.
2. Rode `node scripts/loop/score.mjs <hu>` e leia o JSON.
3. Decida conforme a regra 3 do `program.md`:
   - **Mantida**: `git add -A apps packages infra` e o commit da regra 4.
   - **Desfeita**: `node scripts/loop/undo-round.mjs <hu> <n>`.
4. Acrescente **uma linha** (JSON compacto, sem quebras) a `.claude/loop/resultados.jsonl`:
   <!-- prettier-ignore -->
   ```jsonl
   {"data":"2026-12-05T14:00:00Z","hu":"HU-15.2","rodada":1,"decisao":"mantida","checks":"7/10","regressoes":[],"falhando":["..."],"tentativa":"resumo do que o builder fez","causa":"por que falhou, se falhou","commit":"abc123 ou stash"}
   ```
5. Pare quando todos os checks passarem **e** a funcionalidade estiver ligada ao app. Se os checks passarem mas a funcionalidade não estiver ligada, faça mais uma rodada só para ligá-la.

## 4. Fechar

- Atualize a skill `project-context` (`modulos.md`, e `armadilhas.md` se alguma rodada falhou por algo evitável).
- Faça o relatório final: a nota por rodada, o que foi mantido e desfeito, onde o builder errou e como corrigiu, o que ficou ligado ao app, e as pendências.
- Sugira rodar `/auto-loop melhorar` se houver duas ou mais rodadas desfeitas.
- Não faça push nem abra PR sem pedido.
