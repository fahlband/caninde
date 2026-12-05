// Carrega o .env da raiz do monorepo (veja .env.example), como faz prisma.config.ts.
// Usado pelos comandos de linha (src/cli). Em CI e produção as variáveis já vêm do
// ambiente, então o arquivo é opcional.
import { existsSync } from "node:fs";
import { resolve } from "node:path";

// Vale tanto em src/common/config quanto em dist/common/config.
const ROOT_ENV_FILE = resolve(__dirname, "../../../../../.env");

export function loadRootEnv(): void {
  if (existsSync(ROOT_ENV_FILE)) {
    process.loadEnvFile(ROOT_ENV_FILE);
  }
}
