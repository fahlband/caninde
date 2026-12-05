// HU-03: deploy em staging depois do CI verde na main, segredos fora do repositório e
// rollback documentado. O provedor de hospedagem não é verificado aqui.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = resolve(process.cwd(), "../..");
const WORKFLOW = resolve(REPO_ROOT, ".github/workflows/deploy-staging.yml");
const ENV_EXAMPLE = resolve(REPO_ROOT, ".env.example");
const ROLLBACK_DOC = resolve(REPO_ROOT, "docs/deploy-staging.md");

// Nomes de variável que indicam segredo.
const NOME_DE_SEGREDO = /(TOKEN|SECRET|PASSWORD|SENHA|API_KEY|PRIVATE_KEY|SERVICE_ROLE|DSN)/;

function ler(caminho: string): string {
  if (!existsSync(caminho)) throw new Error(`arquivo ausente: ${caminho}`);
  return readFileSync(caminho, "utf8");
}

describe("Merge na main com CI verde gera deploy em staging", () => {
  it("o workflow dispara quando o CI termina na main", () => {
    const workflow = ler(WORKFLOW);

    expect(workflow).toMatch(/workflow_run:/);
    expect(workflow).toMatch(/workflows:\s*(\[\s*["']?CI["']?\s*\]|\n\s*-\s*["']?CI["']?)/);
    expect(workflow).toMatch(/types:\s*(\[\s*completed\s*\]|\n\s*-\s*completed)/);
    expect(workflow).toMatch(/branches:\s*(\[\s*main\s*\]|\n\s*-\s*main)/);
  });

  it("só faz deploy quando o CI terminou com sucesso", () => {
    expect(ler(WORKFLOW)).toMatch(/github\.event\.workflow_run\.conclusion\s*==\s*['"]success['"]/);
  });

  it("usa o environment staging do GitHub", () => {
    expect(ler(WORKFLOW)).toMatch(/environment:\s*(name:\s*)?["']?staging["']?/);
  });

  it("aplica as migrações do Prisma no deploy", () => {
    expect(ler(WORKFLOW)).toMatch(/db:deploy/);
  });

  it("faz deploy do commit que passou no CI", () => {
    expect(ler(WORKFLOW)).toMatch(/github\.event\.workflow_run\.head_sha/);
  });
});

describe("Segredos ficam nos secrets do provedor", () => {
  it("o workflow de deploy lê todo segredo de ${{ secrets.* }}", () => {
    const atribuicoes = ler(WORKFLOW)
      .split("\n")
      .map((linha) => /^\s*([A-Z][A-Z0-9_]*)\s*:\s*(.+)$/.exec(linha))
      .filter((m): m is RegExpExecArray => m !== null)
      .filter((m) => NOME_DE_SEGREDO.test(m[1] ?? ""));

    expect(atribuicoes.length).toBeGreaterThanOrEqual(1);
    for (const [, nome, valor] of atribuicoes) {
      expect(valor, `${nome} não vem de secrets`).toMatch(/\$\{\{\s*secrets\.[A-Z0-9_]+\s*\}\}/);
    }
  });

  it(".env.example declara as variáveis do Sentry e deixa vazio todo segredo", () => {
    const env = ler(ENV_EXAMPLE);

    for (const nome of [
      "SENTRY_DSN",
      "SENTRY_ENVIRONMENT",
      "SENTRY_RELEASE",
      "SENTRY_AUTH_TOKEN",
      "NEXT_PUBLIC_SENTRY_DSN",
    ]) {
      expect(env, `${nome} ausente`).toMatch(new RegExp(`^${nome}=`, "m"));
    }

    const segredos = env
      .split("\n")
      .map((linha) => /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(linha.trim()))
      .filter((m): m is RegExpExecArray => m !== null)
      .filter((m) => NOME_DE_SEGREDO.test(m[1] ?? ""));
    for (const [, nome, valor] of segredos) {
      expect(valor, `${nome} tem valor no .env.example`).toBe("");
    }
  });
});

describe("Rollback documentado", () => {
  it("docs/deploy-staging.md tem uma seção de rollback", () => {
    expect(ler(ROLLBACK_DOC)).toMatch(/^#{2,3}\s+Rollback\b/im);
  });

  it("o rollback cobre a API, o web e as migrações", () => {
    const secao = ler(ROLLBACK_DOC).split(/^#{2,3}\s+Rollback\b/im)[1] ?? "";

    expect(secao).toMatch(/\bAPI\b/);
    expect(secao).toMatch(/Vercel/);
    expect(secao).toMatch(/migra[çc][ãa]o|migra[çc][õo]es/i);
  });
});
