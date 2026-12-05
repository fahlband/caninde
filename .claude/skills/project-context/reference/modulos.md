# Mapa dos módulos

Estado em 2026-12-05. Atualize ao concluir cada história.

## Banco (`apps/api/prisma/schema.prisma`)

Modelos existentes: `Municipality`, `Company`, `CompanyCnae`, `Sincronizacao`, `User`, `Profile`, `Segment`, `CompanyProfile`, `Search`, `Event`. Testes de integração em `apps/api/test/prisma/*.int-spec.ts`.

Pendente: índices (HU-02.5), ERD e seed do município-piloto (HU-02.6).

## API (`apps/api/src/modules/`)

| Módulo         | Estado                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------- |
| `import`       | Pasta `cnpjws/` com o mapper. Teste em `test/import/cnpjws-mapper.spec.ts`, fixtures em `test/fixtures/cnpjws/` |
| `auth`         | Vazio (HU-08.2)                                                                                                 |
| `profiles`     | Vazio (HU-08.1)                                                                                                 |
| `municipality` | Vazio                                                                                                           |
| `companies`    | Vazio (HU-10, HU-11)                                                                                            |
| `segments`     | Vazio (HU-06)                                                                                                   |
| `search`       | Vazio (HU-15, HU-17, HU-18)                                                                                     |
| `analytics`    | Vazio (HU-20, HU-24)                                                                                            |

`apps/api/src/common/` tem só `prisma.module.ts` e `prisma.service.ts`. Os erros de domínio citados em `.claude/rules/erros-e-logs.md` ainda não existem: crie-os na primeira história que precisar deles.

## Para uma funcionalidade ficar ligada ao app

Uma história só está pronta quando a funcionalidade é alcançável:

1. O módulo está registrado em `app.module.ts`.
2. A rota está liberada para os papéis certos em `infra/opa/authz.rego`, com teste em `authz_test.rego` (`pnpm test:policies`).
3. O schema Zod está em `packages/shared` e é exportado no `index`.
4. Para telas: o cliente em `apps/web/src/lib` e a rota em `apps/web/src/app`.

## Infra

O Docker Compose sobe postgres, keycloak, envoy, opa, mailpit e api. A API só é acessível pelo gateway (porta 8000).
