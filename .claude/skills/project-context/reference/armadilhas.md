# Armadilhas conhecidas

Use uma linha por armadilha: o sintoma, depois a correção. Adicione sempre que algo custar uma rodada.

- `companies.dados_api` é NOT NULL. Ao semear empresas em teste, inclua `'{}'`.
- `municipalities` exige `codigo_ibge`, `nome` e `uf`.
- O pacote `shared` precisa de `pnpm build` antes de a API importá-lo, senão o import quebra com "module not found".
- Testes `*.int-spec.ts` sobem o PostgreSQL com Testcontainers e a primeira execução constrói a imagem, o que é lento. Se o Testcontainers não achar o Docker, ajuste `DOCKER_HOST`.
- `pnpm --filter @caninde/api test` roda `prisma generate` antes. Ao chamar `vitest` direto, gere o cliente antes.
- Para conferir o schema contra as migrações sem tocar no banco de desenvolvimento, use a skill `verify` (`apps/api/.claude/skills/verify`).
- O commit da regra 4 com `HU-xx` maiúsculo é recusado pelo commitlint (`subject-case`). Use `feat(api): hu-02.6 rodada 1 (...)` e quebre o corpo em linhas de até 100 caracteres.
- `git add -A apps packages infra` deixa de fora mudanças na raiz (`.env.example`, `.gitignore`, `README.md`, `docs/`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`). Confira `git status` antes do commit da rodada.
- O hook `guard-checks` bloqueia todo comando Bash que cite a pasta dos checks travados ou o arquivo de travas junto com uma escrita, mesmo em outro arquivo ou num comentário. Rode os testes e edite arquivos em comandos separados.
- `pnpm add tsx` falha pelo build script do esbuild. Liste `esbuild: false` em `allowBuilds` do `pnpm-workspace.yaml`.
- Os fake timers do Vitest só trocam o `setTimeout` global. Para pausas testáveis, não use `node:timers/promises`.
- Para Nest DI com Vitest (esbuild sem `emitDecoratorMetadata`), use `@Inject(...)` explícito nos construtores.
- `countChecks` (`scripts/loop/lib.mjs`) conta qualquer `.test(` como check, inclusive `regex.test(...)`. Nos checks, use `regex.exec(...) !== null` ou `match`, senão a trava grava um total maior e `todosPassam` nunca fica `true`. _(HU-03)_
- `@sentry/nestjs` 11 não tem `sendDefaultPii`; use `dataCollection` e um `beforeSend`. O vazamento de PII vem de `sdkProcessingMetadata.normalizedRequest` e do breadcrumb `url.query`. A integração `Dedupe` descarta o segundo erro idêntico seguido, o que quebra testes que provocam o mesmo erro duas vezes. _(HU-03)_
- `SentryGlobalFilter` registrado com `useFactory` + `HttpAdapterHost` quebra no `@nestjs/testing` (o adaptador ainda não existe). Use `useClass`; o aviso de metadata é benigno. _(HU-03)_
