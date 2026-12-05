---
name: auto-loop
description: Loop sobre o loop. Lê .claude/loop/resultados.jsonl, encontra erros que se repetem entre rodadas e histórias e reescreve a seção "Como trabalhar" do program.md. No modo "rodar", constrói várias HUs em sequência e melhora as instruções depois de cada uma.
---

# Auto-loop

O `feature-builder` começa do zero a cada rodada e não lembra o que deu errado antes. Esta skill transforma os resultados em hábitos escritos, para que a próxima história já comece com o método que funcionou.

## Modos

- `/auto-loop melhorar`: só analisa os resultados e atualiza o `program.md`.
- `/auto-loop rodar HU-15.1 HU-15.2 ...`: para cada história, em ordem, roda a skill `build` completa (inclusive a aprovação humana dos checks) e depois faz o passo "melhorar". Se a pessoa pedir para não revisar os checks, siga sem pausa, mas mostre a lista mesmo assim.

## Melhorar

1. Leia `.claude/loop/resultados.jsonl`, com foco nas rodadas desfeitas e nas que foram mantidas sem fechar todos os checks.
2. Agrupe por **causa**, não por história. Um hábito só vale quando há evidência:
   - o mesmo erro em 2 ou mais rodadas; ou
   - a mesma lacuna em 2 ou mais histórias. Exemplos: checks verdes com a funcionalidade desligada, uma regra nova convivendo com a implementação antiga, regressão em outro módulo, esquecimento do filtro `municipality_id`, ou um `prisma generate` faltando.
3. Reescreva **somente** o trecho entre `<!-- auto-loop:inicio -->` e `<!-- auto-loop:fim -->` no `.claude/loop/program.md`:
   - Cada hábito é uma instrução imperativa curta, seguida das rodadas que a justificam, por exemplo: _(HU-15.2 r1, HU-15.3 r2)_.
   - Junte hábitos que se sobrepõem. Remova os que as últimas 10 rodadas mostram que não ajudam mais. No máximo 12 hábitos.
   - Mantenha os hábitos que ainda têm evidência, mesmo os iniciais.
4. Se um erro vier de um fato do projeto, e não de um método, registre-o em `.claude/skills/project-context/reference/armadilhas.md`.
5. Mostre o diff do `program.md` e um resumo com os hábitos novos, os alterados e os removidos, cada um com a evidência.

## Proibido

- Editar as "Regras fixas", qualquer arquivo em `apps/api/test/aceite/` ou o `travas.json`. Um check mais fácil faria as rodadas pararem de falhar sem corrigir o hábito.
- Inventar um hábito sem rodada que o comprove.
