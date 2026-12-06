---
name: write-checks
description: Escreve os checks de aceite (testes Vitest) de uma história HU-xx antes da implementação, a partir dos critérios de aceitação da issue no GitHub. Usada pela skill build. Os checks vão para um rascunho e só valem depois de aprovados.
---

# Escrever checks de aceite

Os checks são a nota do loop. Eles precisam reprovar uma implementação errada ou incompleta, e não só confirmar o caminho feliz.

## Entrada

O identificador da história, por exemplo `HU-15.2`. O slug é `hu-15-2`.

## Passos

1. Leia a issue com `gh issue view <n> --json title,body,parent`. Se ela não tiver critérios, leia a história-mãe. Consulte a skill `project-context` para o domínio e o estado dos módulos.
2. Transforme **cada critério de aceitação** em um ou mais checks. Depois acrescente os checks que um revisor exigiria e que a issue não cita:
   - Filtro por `municipality_id`: um dado de outro município nunca aparece.
   - Papel e propriedade: o service recusa quem não é dono ou é de outro município.
   - Entrada inválida é recusada pelo schema Zod `.strict()`.
   - Opt-in: uma empresa sem perfil confirmado não aparece na busca.
   - Idempotência, quando houver carga ou upsert.
   - Erros de domínio certos (`NotFoundError`, `ConflictError`...).
3. Escreva os arquivos em `apps/api/test/rascunho/<slug>/`, que está fora do Git:
   - `*.spec.ts` para unidade (service com repository simulado).
   - `*.int-spec.ts` para integração com Testcontainers, usando `test/support/postgres-container.ts` e as fixtures de `test/fixtures/`.
   - Teste pela fronteira pública: o service exportado pelo módulo ou a rota HTTP via `@nestjs/testing`. Não teste detalhes internos que o builder precise copiar.
   - Os imports relativos partem de `test/rascunho/<slug>/`, que tem a mesma profundidade da pasta final `test/aceite/<slug>/`.
   - Um `describe` por critério, com nome em pt-BR. O nome do `it` diz o comportamento esperado.
4. Rode `pnpm --filter @caninde/api exec vitest run test/rascunho/<slug>`. Todos os checks devem **falhar pelo motivo certo** (funcionalidade ausente), e nunca por erro de sintaxe ou de setup. Se algum já passar, ele não mede nada: reescreva-o ou remova-o.
5. Rode `pnpm exec prettier --write` e `pnpm exec eslint --max-warnings=0` no rascunho, a partir de `apps/api`. Só podem sobrar erros de tipo não resolvido, vindos de módulos que ainda não existem. Um erro de lint no próprio check reprova toda rodada, porque a nota exige lint verde. Cuidado com `async` sem `await` em mocks e `expect.any()` dentro de `toEqual`. _(HU-08.2)_
6. Devolva a lista dos checks **em palavras simples**, uma linha cada, agrupada por critério, por exemplo: "Busca por 'eletricista' em São Cristóvão não traz empresa de Aracaju."

Não aprove nem mova os checks. Isso é da skill `build`, depois do aceite humano.

## Histórias sem backend

Para histórias só de tela (HU-30.x e HU-31.x), ainda não existe setup de testes no `apps/web` (o Playwright está previsto). Avise que é preciso configurar isso primeiro e pare.
