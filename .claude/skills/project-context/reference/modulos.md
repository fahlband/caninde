# Mapa dos módulos

Estado em 2026-12-06. Atualize ao concluir cada história.

## Banco (`apps/api/prisma/schema.prisma`)

Modelos existentes: `Municipality`, `Company`, `CompanyCnae`, `Sincronizacao`, `User`, `Profile`, `Segment`, `CompanyProfile`, `Search`, `Event`. Testes de integração em `apps/api/test/prisma/*.int-spec.ts`.

ERD em `docs/modelo-dados.md`, gerado por `pnpm --filter @caninde/api db:erd` (`apps/api/scripts/gerar-erd.ts`). Não edite à mão: um check falha se ele divergir do schema. Seed do município-piloto: `db:seed` (`prisma/seed/municipio-piloto.json`, São Cristóvão/SE, IBGE 2806701).

Pendente: índices (HU-02.5).

## API (`apps/api/src/modules/`)

| Módulo         | Estado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `import`       | `ImportModule` ligado. Porta `fonte/FonteEmpresas` e formato canônico `EmpresaImportada` (ADR-0005). `CargaEmpresasService` + `HidratacaoRepository` aplicam as regras de carga para qualquer fonte (licenciado, upsert, localização opcional, `sincronizacoes.fonte`); reuse na HU-05/HU-07. Adaptadores: `seed/SeedFonte` (gerador determinístico `empresas-ficticias.ts`, usado pelo `db:seed`) e `cnpjws/CnpjWsFonte` (sobre `CnpjWsClient`). `HidratacaoService` = carga + `CnpjWsFonte`, comando `hidratar`. Fixtures em `test/fixtures/cnpjws/` |
| `auth`         | `AuthModule` ligado (HU-08.2). `AuthService.verifyAccessToken` (jose, JWKS com intervalo de 30 s entre buscas) devolve `{ sub, email }`. Guard opt-in via `@Authenticated()`. `GET /auth/me`. Sem papéis (HU-08.1/08.3)                                                                                                                                                                                                                                                                                                                                |
| `profiles`     | Vazio (HU-08.1)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `municipality` | `MunicipalityModule` ligado, com repository e `seedMunicipioPiloto`. Sem rotas                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `companies`    | Só `CompaniesRepository.createPerfilSeAusente` e `companies.seed.ts` (perfis fictícios do `db:seed`). Sem módulo Nest ainda (HU-10, HU-11)                                                                                                                                                                                                                                                                                                                                                                                                             |
| `segments`     | Vazio (HU-06)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `search`       | Vazio (HU-15, HU-17, HU-18)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `analytics`    | Vazio (HU-20, HU-24)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

`apps/api/src/common/` tem `prisma.*`, `errors/` (os erros de domínio de `.claude/rules/erros-e-logs.md`) e `config/load-root-env.ts`. `common/filters/domain-error.filter.ts` é o `ExceptionFilter` global (`APP_FILTER`) que responde `{ code, message, requestId }`; o `requestId` vem do pino-http. O Nest consulta os filtros globais do último registrado para o primeiro: mantenha o `SentryGlobalFilter` antes dele em `providers` (HU-03, HU-08.2).

Observabilidade (HU-03): `common/logger/` (`createLogger`, pino em JSON com redact de PII e segredos, nestjs-pino na saída padrão; único logger do `main.ts` e do `hidratar`) e `common/observability/sentry.options.ts` (`buildSentryOptions(env)`, `beforeSend` limpa user, request e breadcrumbs). `src/instrument.ts` é o primeiro import do `main.ts`. O web tem Sentry via `instrumentation*.ts` e `withSentryConfig`.

## Para uma funcionalidade ficar ligada ao app

Uma história só está pronta quando a funcionalidade é alcançável:

1. O módulo está registrado em `app.module.ts`.
2. A rota está liberada para os papéis certos em `infra/opa/authz.rego`, com teste em `authz_test.rego` (`pnpm test:policies`).
3. O schema Zod está em `packages/shared` e é exportado no `index`.
4. Para telas: o cliente em `apps/web/src/lib` e a rota em `apps/web/src/app`.

## Infra

O Docker Compose sobe postgres, keycloak, envoy, opa, mailpit e api. A API só é acessível pelo gateway (porta 8000).

Staging (HU-03): banco e Auth no Supabase (São Paulo). API, Envoy e OPA rodam na máquina da pessoa com `docker-compose.staging.yml`, expostos por Cloudflare Tunnel. Deploy por `.github/workflows/deploy-staging.yml` num runner self-hosted (`[self-hosted, staging]`) depois do CI verde na main. Rollback em `docs/deploy-staging.md`. Pendente: o OPA lê papéis de `realm_access.roles` (Keycloak); com tokens do Supabase as rotas com papel não autorizam em staging.
