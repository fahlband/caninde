# Deploy em staging

Como o ambiente de staging é publicado (HU-03) e como voltar atrás.

Por enquanto, staging serve só para conferir a conexão com o banco do Supabase e o authn/authz com tokens do Supabase. Ele roda sob demanda, na máquina de quem desenvolve. O deploy automático, o túnel e a Vercel ficam desligados até serem necessários.

## Rodar manualmente

Com `DATABASE_URL` (session pooler do Supabase) e `SUPABASE_URL` no ambiente:

```bash
pnpm --filter @caninde/api db:deploy
export SUPABASE_HOST="${SUPABASE_URL#https://}"
envsubst '${SUPABASE_URL} ${SUPABASE_HOST}' \
  < infra/envoy/envoy.staging.yaml.tmpl > infra/envoy/envoy.staging.yaml
docker compose -f docker-compose.staging.yml up -d --build --remove-orphans --wait
curl --fail http://127.0.0.1:8000/api/v1/health
```

Para ligar o deploy automático: registre o runner (veja abaixo) e crie a variável de repositório `STAGING_DEPLOY_ENABLED=true`. Sem ela, o workflow é pulado.

## Visão geral

- **Banco e Auth**: Supabase, região São Paulo (ADR-0002).
- **API, Envoy e OPA**: Docker Compose (`docker-compose.staging.yml`) numa máquina própria, publicados pelo Cloudflare Tunnel. Nenhuma porta fica aberta para a internet.
- **Web**: Vercel, com deploy pela integração Git da própria Vercel.
- **Observabilidade**: logs JSON (pino) na saída padrão dos contêineres e erros no Sentry, com `SENTRY_ENVIRONMENT=staging` e `SENTRY_RELEASE` igual ao sha do commit.

```mermaid
flowchart LR
  merge[Merge na main] --> ci[Workflow CI]
  ci -->|verde| deploy[deploy-staging.yml<br/>runner self-hosted]
  deploy -->|prisma migrate deploy| db[(Supabase Postgres)]
  deploy -->|docker compose up| stack[API + Envoy + OPA]
  tunnel[Cloudflare Tunnel] --> stack
  stack --> sentry[Sentry]
```

## Como funciona o deploy

O workflow `.github/workflows/deploy-staging.yml` dispara por `workflow_run` quando o workflow `CI` termina na `main`. Ele só roda se o CI terminou com sucesso, se o evento foi um `push` e se o commit é deste repositório. Depois:

1. Faz checkout de `github.event.workflow_run.head_sha`, o commit que passou no CI.
2. Aplica as migrações pendentes com `pnpm --filter @caninde/api db:deploy`.
3. Gera `infra/envoy/envoy.staging.yaml` a partir do modelo `.tmpl`, com o issuer e o JWKS do Supabase.
4. Recria a stack com `docker compose -f docker-compose.staging.yml up -d --build --remove-orphans --wait`.
5. Confere `GET /api/v1/health` pelo Envoy e registra o release no Sentry.

Um deploy por vez (`concurrency`), sem cancelar o que já começou.

### Secrets e variáveis do environment `staging`

Todo segredo fica nos secrets do environment `staging` do GitHub, nunca no repositório.

| Nome                      | Tipo     | Uso                                                                                              |
| ------------------------- | -------- | ------------------------------------------------------------------------------------------------ |
| `STAGING_DATABASE_URL`    | secret   | Conexão do Supabase (session pooler, porta 5432; o transaction pooler quebra o `migrate deploy`) |
| `SENTRY_DSN`              | secret   | DSN do projeto da API no Sentry                                                                  |
| `SENTRY_AUTH_TOKEN`       | secret   | Token para registrar releases                                                                    |
| `CLOUDFLARE_TUNNEL_TOKEN` | secret   | Token do túnel                                                                                   |
| `STAGING_SUPABASE_URL`    | variável | `https://<ref>.supabase.co`                                                                      |
| `SENTRY_ORG`              | variável | Organização no Sentry                                                                            |
| `SENTRY_PROJECT_API`      | variável | Projeto da API no Sentry                                                                         |

Na Vercel, defina `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT=staging` e `SENTRY_AUTH_TOKEN` (source maps) nas variáveis do projeto.

## Preparação do runner

O repositório é público. Um runner self-hosted executa código de quem conseguir disparar um workflow nele, então:

- Rode o runner isolado, numa VM ou contêiner dedicado, com usuário sem privilégios além do acesso ao Docker. Nada de credenciais pessoais na máquina.
- Registre o runner com os labels `self-hosted` e `staging`, num **runner group** restrito ao workflow `deploy-staging.yml` em `refs/heads/main`.
- Em Settings → Actions → General, exija **aprovação para workflows de todos os contribuidores externos**.
- Proteja o environment `staging` para aceitar deploy só da branch `main`.
- Instale Docker com o plugin Compose, `curl` e `envsubst` (pacote `gettext-base`). Node.js e pnpm vêm das actions do workflow.

## Cloudflare Tunnel

1. Crie um túnel no painel Zero Trust e copie o token para o secret `CLOUDFLARE_TUNNEL_TOKEN`.
2. Configure o hostname público (ex.: `api-staging.<domínio>`) apontando para `http://envoy:8000`.
3. O serviço `cloudflared` só sobe com `--profile tunnel`, que o workflow usa. O Envoy escuta só em `127.0.0.1:8000`.

## Logs

`docker compose -f docker-compose.staging.yml logs -f api` mostra uma linha JSON por evento. Cabeçalhos `Authorization` e `Cookie`, query strings, CPF, e-mail, telefone, senha e tokens não são registrados.

## Rollback

### API

- **Re-run do workflow**: em Actions, abra a execução do `Deploy staging` do commit bom anterior e use "Re-run all jobs". A stack é recriada naquele sha.
- **Manual, na máquina de staging**: `git checkout <sha-anterior>` e `docker compose -f docker-compose.staging.yml up -d --build --remove-orphans`, com as mesmas variáveis do workflow e `SENTRY_RELEASE=<sha-anterior>`.
- Depois, reverta o commit na `main` (`git revert`) para o próximo deploy não trazer o problema de volta.

### Web (Vercel)

No painel da Vercel, em Deployments, escolha o deploy anterior e use **Promote to Production** (ou "Instant Rollback"). Depois reverta o commit na `main`.

### Migrações do banco

- O Prisma não desfaz migrações. Voltar a API para um sha anterior não volta o schema.
- Corrija **para frente**: crie uma migração corretiva, faça merge e deixe o deploy aplicá-la.
- Prefira migrações compatíveis com a versão anterior da API (expandir, migrar, depois contrair), para o rollback da API funcionar com o schema novo.
- Perda de dados: restaure pelo backup diário ou pelo PITR do Supabase (Database → Backups), num projeto novo quando possível, e copie os dados necessários.

## Pendências conhecidas

- A política do OPA lê papéis de `realm_access.roles` (Keycloak). Os tokens do Supabase não têm esse claim, porque os papéis ficam na tabela `profiles` (ADR-0002). Até isso ser resolvido, toda rota com papel responde 403 em staging.
