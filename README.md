# Caninde

Plataforma que conecta consumidores a empresas de serviços locais de um município. O piloto do MVP é São Cristóvão/SE.

As empresas aparecem na busca somente depois de confirmarem o próprio perfil (opt-in, LGPD). O consumidor busca por texto, linguagem natural ou voz, sem login.

## Documentação

- [`CLAUDE.md`](CLAUDE.md): stack, estrutura do monorepo e convenções do projeto.
- [`docs/escopo-mvp.md`](docs/escopo-mvp.md): escopo do MVP, itens Pós-MVP e base legal (LGPD).
- [`docs/adr/`](docs/adr/): decisões de arquitetura aceitas. Leia antes de mudar stack, autenticação ou gateway.

## Pré-requisitos

- [Node.js 22](https://nodejs.org/) (versão indicada em `.nvmrc`)
- [pnpm 12](https://pnpm.io/)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) em execução

## Início rápido

**1. Instalar as dependências**

```bash
git clone https://github.com/fahlband/caninde.git
cd caninde
pnpm install
```

**2. Subir a infraestrutura local**

Na primeira vez, use `--build` para construir a imagem do PostgreSQL com PostGIS:

```bash
docker compose up -d --build
```

| Serviço         | Endereço              | Observação                                         |
| --------------- | --------------------- | -------------------------------------------------- |
| Gateway (Envoy) | http://localhost:8000 | Entrada única da API                               |
| API (container) | não publicada         | Acessada somente pelo gateway (ADR-0003)           |
| Keycloak        | http://localhost:8080 | Admin: `admin` / `admin` (somente desenvolvimento) |
| Mailpit         | http://localhost:8025 | Caixa de e-mails local (recuperação de senha)      |
| PostgreSQL      | `localhost:5432`      | Banco `caninde`, usuário `caninde`                 |

**3. Rodar o frontend**

O pacote `shared` precisa de build antes da primeira execução da API (`pnpm build`). Em seguida:

```bash
pnpm --filter @caninde/web dev   # frontend em http://localhost:3000
```

Para depurar a API na sua máquina, pare o container com `docker compose stop api` e rode `pnpm --filter @caninde/api dev`. Enquanto isso, o gateway não encaminha chamadas para a API, então teste direto em `http://localhost:3001`.

**4. Verificar**

```bash
curl http://localhost:8000/api/v1/health   # pelo gateway
```

Para chamar rotas protegidas pelo gateway, obtenha um token do Keycloak e envie-o no cabeçalho `Authorization: Bearer <token>`:

```bash
curl -s -X POST http://localhost:8080/realms/caninde/protocol/openid-connect/token \
  -d grant_type=password -d client_id=caninde-api \
  -d username=admin@caninde.local -d password=admin123
```

| Usuário                    | Senha           | Papel            |
| -------------------------- | --------------- | ---------------- |
| `admin@caninde.local`      | `admin123`      | `platform_admin` |
| `consumidor@caninde.local` | `consumidor123` | `consumidor`     |

> A API ainda não lê o `.env` automaticamente. O `.env.example` lista as variáveis que serão usadas pelo módulo de autenticação.

## Comandos

| Comando                             | O que faz                                        |
| ----------------------------------- | ------------------------------------------------ |
| `pnpm dev`                          | Roda API e frontend em paralelo                  |
| `pnpm build`                        | Compila todos os pacotes                         |
| `pnpm test`                         | Testes da API (integração exige Docker)          |
| `pnpm test:policies`                | Testes das políticas OPA (exige o binário `opa`) |
| `pnpm lint`                         | ESLint em todos os pacotes                       |
| `pnpm typecheck`                    | Verificação de tipos em todos os pacotes         |
| `pnpm format` / `pnpm format:check` | Formata ou verifica com Prettier                 |

### Banco de dados (Prisma Migrate)

Rode na pasta raiz, com o `docker compose up` ligado e o `.env` copiado de `.env.example`.

| Comando                                  | O que faz                                                             |
| ---------------------------------------- | --------------------------------------------------------------------- |
| `pnpm --filter @caninde/api db:migrate`  | Cria uma nova migração a partir do `schema.prisma` e a aplica (local) |
| `pnpm --filter @caninde/api db:deploy`   | Aplica as migrações pendentes (CI, staging e produção)                |
| `pnpm --filter @caninde/api db:check`    | Falha se o `schema.prisma` mudou sem nova migração (roda no CI)       |
| `pnpm --filter @caninde/api db:generate` | Gera o Prisma Client em `apps/api/src/generated/` (fora do git)       |
| `pnpm --filter @caninde/api db:seed`     | Município-piloto (São Cristóvão/SE) e 300 empresas fictícias          |
| `pnpm --filter @caninde/api db:erd`      | Regera o diagrama `docs/modelo-dados.md` a partir do `schema.prisma`  |

Rode `db:erd` sempre que mudar o `schema.prisma` e versione o `docs/modelo-dados.md` junto.

Nunca edite uma migração já aplicada: toda mudança vira uma nova migração. Se o seu volume do Postgres foi criado antes dos bancos `keycloak` e `caninde_shadow` existirem, recrie-o com `docker compose down -v`.

Sem o binário `opa` instalado, rode os testes de políticas pelo container:

```bash
docker run --rm -v "$PWD/infra/opa:/policies:ro" --entrypoint /opa \
  openpolicyagent/opa:1.22.3-envoy-static test /policies -v
```

Para parar o ambiente local: `docker compose down`. Use `docker compose down -v` para apagar também o banco.

### Dados de empresas (seed fictício)

A carga de empresas depende só da porta `FonteEmpresas` (ADR-0005). Em desenvolvimento, testes e staging, a fonte é o seed fictício: dados determinísticos, sem token, sem cota e sem dados pessoais reais.

```bash
pnpm --filter @caninde/api db:seed                          # piloto + 300 empresas fictícias + perfis
pnpm --filter @caninde/api db:seed -- --quantidade 1000     # outra quantidade (máximo 5000)
pnpm --filter @caninde/api db:seed -- --sem-empresas        # só o município-piloto
```

As empresas cobrem os 3 segmentos, CNAEs fora deles, as 5 situações cadastrais, MEI e vários bairros, todas com coordenadas. Parte das ativas dos segmentos já tem perfil com opt-in e aparece na busca. Rodar de novo atualiza as mesmas linhas e nunca sobrescreve um perfil existente. O comando se recusa a rodar quando `SENTRY_ENVIRONMENT` (ou, sem ele, `NODE_ENV`) é `production`.

### Hidratação pelo cnpj.ws

Um dos adaptadores de `FonteEmpresas`, para quando o cnpj.ws for a fonte do município. Carrega as empresas de um município licenciado pela API Comercial (plano Premium). Defina `CNPJWS_TOKEN` no `.env` (nunca versione o valor) e rode o `db:seed -- --sem-empresas` antes.

```bash
pnpm --filter @caninde/api hidratar -- --municipio 2806701              # só lista e estima as consultas
pnpm --filter @caninde/api hidratar -- --municipio 2806701 --confirmar  # consulta e grava as empresas
```

| Comando                                                     | O que faz                                                                       |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `pnpm --filter @caninde/api hidratar -- --municipio <ibge>` | Lista os CNPJs do município e mostra a estimativa, sem gravar                   |
| `... hidratar -- --municipio <ibge> --confirmar`            | Consulta cada CNPJ, grava as empresas e registra a execução em `sincronizacoes` |

O relatório traz o total de CNPJs, os gravados, os erros e as empresas sem município cadastrado. Os CNPJs com erro vão para `apps/api/prisma/seed/erros.txt` (fora do git). A pausa entre chamadas é `HIDRATACAO_INTERVALO_MS` (150 ms por padrão); em `429`, o comando espera 60 s e tenta de novo, até 5 vezes; `401` e `403` abortam.

### Verificação de segurança

O workflow `Segurança` (`.github/workflows/seguranca.yml`) roda em todo PR, na `main` e toda segunda-feira. Tudo roda no runner, sem enviar o código a serviços externos.

| Verificação                     | Ferramenta | Bloqueia o PR quando                                          |
| ------------------------------- | ---------- | ------------------------------------------------------------- |
| Segredos no histórico do git    | Gitleaks   | Encontra qualquer segredo                                     |
| Análise estática                | Semgrep    | Encontra qualquer achado                                      |
| Dependências de produção        | pnpm audit | Há vulnerabilidade alta ou crítica (dev só gera aviso)        |
| Dockerfiles e Compose           | Trivy      | Há configuração insegura alta ou crítica                      |
| Imagem da API                   | Trivy      | Por enquanto só informa                                       |
| Bugs, vulnerabilidades e smells | SonarQube  | Há bug ou vulnerabilidade MAJOR ou acima (smells só informam) |

O SonarQube do CI é descartável e vive só durante o job; o resultado fica no resumo do job. Para rodar localmente:

```bash
docker run -d --name caninde-sonarqube -p 127.0.0.1:9000:9000 sonarqube:25.11.0.114957-community
# Depois de trocar a senha do admin em http://localhost:9000 e gerar um token:
docker run --rm -v "$PWD:/usr/src" -e SONAR_HOST_URL=http://host.docker.internal:9000 \
  -e SONAR_TOKEN=<token> sonarsource/sonar-scanner-cli:11.4
```

Exceções ficam documentadas e limitadas por arquivo, em `.trivyignore.yaml` e `sonar-project.properties`.

## Contribuindo

- Escreva documentação e comentários em português do Brasil.
- Rode `pnpm lint`, `pnpm typecheck` e `pnpm test` antes de abrir um PR.
- A `main` é protegida: toda mudança entra por PR, com pelo menos 1 aprovação.
- Mensagens de commit e títulos de PR seguem [Conventional Commits](https://www.conventionalcommits.org/pt-br/) (`tipo(escopo): descrição`, por exemplo `feat(search): adiciona busca por voz`). O hook `commit-msg` valida localmente após o `pnpm install`, e o workflow `Conventional Commits` valida no PR.
- Preencha o template de PR (`.github/pull_request_template.md`).
- Mudanças de arquitetura pedem um novo ADR em `docs/adr/`.
- Todo PR é revisado pelo responsável definido em [`.github/CODEOWNERS`](.github/CODEOWNERS).
