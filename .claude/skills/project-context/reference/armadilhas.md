# Armadilhas conhecidas

Use uma linha por armadilha: o sintoma, depois a correção. Adicione sempre que algo custar uma rodada.

- `companies.dados_api` é NOT NULL. Ao semear empresas em teste, inclua `'{}'`.
- `municipalities` exige `codigo_ibge`, `nome` e `uf`.
- O pacote `shared` precisa de `pnpm build` antes de a API importá-lo, senão o import quebra com "module not found".
- Testes `*.int-spec.ts` sobem o PostgreSQL com Testcontainers e a primeira execução constrói a imagem, o que é lento. Se o Testcontainers não achar o Docker, ajuste `DOCKER_HOST`.
- `pnpm --filter @caninde/api test` roda `prisma generate` antes. Ao chamar `vitest` direto, gere o cliente antes.
- Para conferir o schema contra as migrações sem tocar no banco de desenvolvimento, use a skill `verify` (`apps/api/.claude/skills/verify`).
