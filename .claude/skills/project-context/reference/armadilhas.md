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
- Rascunhos em `test/rascunho/` sempre reprovam typecheck e lint (importam módulos que não existem). O `score.mjs` os move para `node_modules/.cache/rascunho-score` durante essas etapas; se o score for interrompido à força, devolva-os de lá. _(HU-03)_
- `@sentry/nestjs` 11 não tem `sendDefaultPii`; use `dataCollection` e um `beforeSend`. O vazamento de PII vem de `sdkProcessingMetadata.normalizedRequest` e do breadcrumb `url.query`. A integração `Dedupe` descarta o segundo erro idêntico seguido, o que quebra testes que provocam o mesmo erro duas vezes. _(HU-03)_
- `SentryGlobalFilter` registrado com `useFactory` + `HttpAdapterHost` quebra no `@nestjs/testing` (o adaptador ainda não existe). Use `useClass`; o aviso de metadata é benigno. _(HU-03)_
- Os checks da HU-03 sobem o `AppModule` sem `AUTH_*` e chamam rotas de teste sem token. Por isso o guard de autenticação é opt-in (`@Authenticated()`) e a configuração `AUTH_*` só é validada na primeira verificação de token. Bloquear tudo por padrão exige reaprovar os checks da HU-03. _(HU-08.2 r1)_
- `createRemoteJWKSet` do jose com `cooldownDuration: 0` faz cada token com `kid` aleatório buscar o JWKS no provedor (amplificação). Use o padrão de 30 s; para testar rotação, avance o `Date` com `vi.useFakeTimers({ toFake: ["Date"] })`. _(HU-08.2 r1)_
- O OPA só libera caminho canônico (minúsculas, sem `%`, sem `.` ou `..`) e nega rota não listada. Rota nova precisa entrar na tabela de `infra/opa/authz.rego`; IDs no caminho devem ir em minúsculas. _(HU-08.3)_
