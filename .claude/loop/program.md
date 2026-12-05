# Programa do loop

Instruções que o loop da skill `build` segue em cada história. O formato segue o `program.md` do Auto Research de Karpathy: uma pessoa define as regras fixas e o loop aprende como trabalhar.

## Regras fixas

Somente uma pessoa edita esta seção. A skill `auto-loop` não pode alterá-la.

1. **Os checks são a nota.** Ficam em `apps/api/test/aceite/<hu>/` e estão travados em `.claude/loop/travas.json`. Nenhum agente edita, move, apaga ou pula um check, nem marca algum com `.skip`/`.todo`. Se um check estiver errado, pare e peça a uma pessoa.
2. **Uma história por vez.** Cada rodada é uma tentativa do agente `feature-builder`, que começa com contexto limpo.
3. **Nota da rodada:** `node scripts/loop/score.mjs <hu>`. A rodada é **mantida** quando:
   - a integridade dos checks está ok;
   - o número de checks de aceite passando é maior que o da melhor rodada anterior;
   - nenhum teste que já passava fora de `test/aceite/<hu>/` quebrou (regressão = 0);
   - typecheck e lint passam.

   Caso contrário, a rodada é **desfeita** com `node scripts/loop/undo-round.mjs <hu> <n>`, que guarda as mudanças num stash.

4. **Rodada mantida vira commit**: `feat(<escopo>): <hu> rodada <n> (<passando>/<total> checks)`.
5. **Limite de 5 rodadas por história.** Se ainda faltar check, pare e mostre o relatório. Não tente uma sexta rodada.
6. **Registre toda rodada**, mantida ou desfeita, numa linha de `.claude/loop/resultados.jsonl`.
7. **Pronto** = todos os checks passam e a funcionalidade está ligada ao app (veja "Como trabalhar"). Passar nos checks sem estar ligada não conta como pronto.
8. Respeite `CLAUDE.md`, `.claude/rules/` e os ADRs. Não faça push nem abra PR sem pedido.

## Como trabalhar

<!-- auto-loop:inicio. A skill auto-loop reescreve tudo entre os marcadores. Cada hábito cita as rodadas que o justificam. -->

1. **Ligue a funcionalidade ao app na mesma rodada em que os checks passam.** Isso inclui o módulo em `app.module.ts`, a rota no OPA com teste, o schema exportado em `packages/shared` e, se houver tela, o cliente e a rota no `apps/web`. _(Hábito inicial, vindo do método original: checks verdes com a funcionalidade desligada.)_
2. **Antes de criar algo, procure onde o app já faz o mesmo trabalho** (`grep` pelo conceito) e faça todos esses pontos seguirem a regra nova, em vez de criar um segundo caminho. _(Hábito inicial, vindo do método original: uma regra nova conviveu com a implementação antiga.)_
3. Leia a falha completa do check antes de mudar o código. Corrija a causa, não o sintoma.
4. Para cálculos com divisão (rateios, percentuais e médias), confira que a soma fecha. Distribua o resto em vez de arredondar cada parte.

<!-- auto-loop:fim -->
