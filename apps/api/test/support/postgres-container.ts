// Sobe um PostgreSQL 16 com PostGIS descartável para testes de integração.
// A imagem é construída a partir de infra/postgres, a mesma do docker compose,
// porque a imagem postgis/postgis não tem build arm64 para a versão 16.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { GenericContainer } from "testcontainers";

// O Vitest roda com o diretório da API como cwd (pnpm --filter @caninde/api test).
const API_ROOT = process.cwd();
const POSTGRES_DOCKERFILE_DIR = resolve(API_ROOT, "../../infra/postgres");
const TEST_IMAGE_NAME = "caninde-postgres-test:latest";
const PRISMA_BIN = resolve(API_ROOT, "node_modules/.bin/prisma");

// Cada arquivo *.int-spec.ts roda num worker próprio e construía a mesma imagem ao mesmo
// tempo, o que falhava de forma intermitente no CI. Um diretório de trava (mkdir é atômico)
// faz os workers construírem um de cada vez; depois do primeiro, o cache do Docker responde.
const BUILD_LOCK_DIR = join(tmpdir(), "caninde-postgres-test-build.lock");
const LOCK_RETRY_MS = 500;
// Trava mais velha que isso veio de um processo que morreu no meio do build.
const LOCK_STALE_MS = 10 * 60_000;
const BUILD_ATTEMPTS = 2;

export interface TestDatabase {
  container: StartedPostgreSqlContainer;
  databaseUrl: string;
}

function hasErrorCode(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolver) => setTimeout(resolver, ms));
}

function removeStaleLock(): void {
  try {
    const ageMs = Date.now() - statSync(BUILD_LOCK_DIR).mtimeMs;
    if (ageMs > LOCK_STALE_MS) rmSync(BUILD_LOCK_DIR, { recursive: true, force: true });
  } catch (error) {
    // A trava sumiu entre o mkdir e o stat: outro worker terminou.
    if (!hasErrorCode(error, "ENOENT")) throw error;
  }
}

async function acquireBuildLock(): Promise<void> {
  for (;;) {
    try {
      mkdirSync(BUILD_LOCK_DIR);
      return;
    } catch (error) {
      if (!hasErrorCode(error, "EEXIST")) throw error;
      removeStaleLock();
      await sleep(LOCK_RETRY_MS);
    }
  }
}

async function buildTestImage(): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await GenericContainer.fromDockerfile(POSTGRES_DOCKERFILE_DIR).build(TEST_IMAGE_NAME, {
        deleteOnExit: false,
      });
      return;
    } catch (error) {
      if (attempt >= BUILD_ATTEMPTS) throw error;
    }
  }
}

// Uma construção por processo; entre processos, a trava serializa.
let imageReady: Promise<void> | undefined;

function ensureTestImage(): Promise<void> {
  imageReady ??= (async (): Promise<void> => {
    await acquireBuildLock();
    try {
      await buildTestImage();
    } finally {
      rmSync(BUILD_LOCK_DIR, { recursive: true, force: true });
    }
  })();
  return imageReady;
}

export async function startPostgisContainer(): Promise<TestDatabase> {
  await ensureTestImage();
  const container = await new PostgreSqlContainer(TEST_IMAGE_NAME).start();
  return { container, databaseUrl: container.getConnectionUri() };
}

// Aplica as migrações versionadas com o mesmo comando usado em CI e produção.
export function applyMigrations(databaseUrl: string): string {
  return execFileSync(PRISMA_BIN, ["migrate", "deploy"], {
    cwd: API_ROOT,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    encoding: "utf8",
  });
}
