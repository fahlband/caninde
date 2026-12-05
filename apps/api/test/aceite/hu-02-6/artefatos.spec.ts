// HU-02.6: artefatos versionados (ERD, município-piloto, .env.example, scripts) e o
// parser dos argumentos do comando `hidratar`.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseHidratarArgs } from "../../../src/modules/import/hidratar.args.js";

// O Vitest roda com o diretório da API como cwd.
const API_ROOT = process.cwd();
const REPO_ROOT = resolve(API_ROOT, "../..");
const ERD_PATH = resolve(REPO_ROOT, "docs/modelo-dados.md");

function lerArquivo(caminho: string): string {
  return readFileSync(caminho, "utf8");
}

function blocoErDiagram(markdown: string): string {
  const bloco = /```mermaid\s*\n\s*erDiagram\b([\s\S]*?)```/.exec(markdown);
  if (!bloco) {
    throw new Error("docs/modelo-dados.md não tem bloco ```mermaid com erDiagram");
  }
  return bloco[1] ?? "";
}

function tabelasDoSchema(): string[] {
  const schema = lerArquivo(resolve(API_ROOT, "prisma/schema.prisma"));
  return [...schema.matchAll(/@@map\("([a-z_]+)"\)/g)].map((m) => m[1] ?? "");
}

describe("ERD em docs/modelo-dados.md", () => {
  it("tem um bloco mermaid com erDiagram", () => {
    expect(() => blocoErDiagram(lerArquivo(ERD_PATH))).not.toThrow();
  });

  it("declara todas as tabelas do schema Prisma", () => {
    const diagrama = blocoErDiagram(lerArquivo(ERD_PATH));
    const tabelas = tabelasDoSchema();

    expect(tabelas.length).toBeGreaterThanOrEqual(10);
    for (const tabela of tabelas) {
      expect(diagrama, `tabela ${tabela} ausente do ERD`).toMatch(
        new RegExp(`^\\s*"?${tabela}"?\\s*\\{`, "m"),
      );
    }
  });

  it("liga as tabelas pelas chaves estrangeiras principais", () => {
    const relacoes = blocoErDiagram(lerArquivo(ERD_PATH))
      .split("\n")
      .filter((linha) => /[|}o][|o]--[|o][|{o]/.test(linha) || /\.\./.test(linha));
    const liga = (a: string, b: string): boolean =>
      relacoes.some((linha) => linha.includes(a) && linha.includes(b));

    expect(liga("municipalities", "companies")).toBe(true);
    expect(liga("companies", "company_cnaes")).toBe(true);
    expect(liga("municipalities", "sincronizacoes")).toBe(true);
    expect(liga("companies", "company_profiles")).toBe(true);
  });

  it("é gerado a partir do schema: `pnpm db:erd` não muda o arquivo", () => {
    const antes = lerArquivo(ERD_PATH);
    execFileSync("pnpm", ["run", "db:erd"], { cwd: API_ROOT, stdio: "pipe" });

    expect(lerArquivo(ERD_PATH)).toBe(antes);
  }, 120_000);
});

describe("município-piloto", () => {
  const piloto = JSON.parse(
    lerArquivo(resolve(API_ROOT, "prisma/seed/municipio-piloto.json")),
  ) as Record<string, unknown>;

  it("é São Cristóvão/SE, código IBGE 2806701 (conferido no IBGE)", () => {
    expect(piloto).toMatchObject({ codigo_ibge: "2806701", uf: "SE", nome: "São Cristóvão" });
  });

  it("tem código IBGE de 7 dígitos", () => {
    expect(piloto.codigo_ibge).toMatch(/^\d{7}$/);
  });
});

describe("comando hidratar", () => {
  const pacote = JSON.parse(lerArquivo(resolve(API_ROOT, "package.json"))) as {
    scripts: Record<string, string>;
  };

  it("existe como script `hidratar` em @caninde/api", () => {
    expect(pacote.scripts.hidratar).toBeTruthy();
  });

  it("existe o script `db:seed` para o município-piloto", () => {
    expect(pacote.scripts["db:seed"]).toBeTruthy();
  });

  it("lê --municipio e assume simulação sem --confirmar", () => {
    expect(parseHidratarArgs(["--municipio", "2806701"])).toEqual({
      codigoIbge: "2806701",
      confirmar: false,
    });
  });

  it("aceita --confirmar e ignora o separador `--` do pnpm", () => {
    expect(parseHidratarArgs(["--", "--municipio", "2806701", "--confirmar"])).toEqual({
      codigoIbge: "2806701",
      confirmar: true,
    });
  });

  it.each([
    [[]],
    [["--municipio"]],
    [["--municipio", "280670"]],
    [["--municipio", "28067O1"]],
    [["--municipio", "2806701", "--forcar"]],
  ])("recusa argumentos inválidos: %j", (argv) => {
    expect(() => parseHidratarArgs(argv)).toThrow();
  });
});

describe("CNPJWS_TOKEN fora do repositório", () => {
  it(".env.example declara CNPJWS_TOKEN vazio e HIDRATACAO_INTERVALO_MS", () => {
    const exemplo = lerArquivo(resolve(REPO_ROOT, ".env.example"));

    expect(exemplo).toMatch(/^CNPJWS_TOKEN=$/m);
    expect(exemplo).toMatch(/^HIDRATACAO_INTERVALO_MS=150$/m);
  });

  it("nenhum arquivo versionado atribui valor a CNPJWS_TOKEN", () => {
    // git grep devolve 1 quando não encontra nada.
    let saida = "";
    try {
      saida = execFileSync(
        "git",
        ["grep", "-nE", "CNPJWS_TOKEN[\"']?\\s*[:=]\\s*[\"']?[A-Za-z0-9]"],
        {
          cwd: REPO_ROOT,
          encoding: "utf8",
        },
      );
    } catch (erro) {
      if ((erro as { status?: number }).status !== 1) {
        throw erro;
      }
    }
    expect(saida).toBe("");
  });

  it("o arquivo de erros da hidratação fica fora do Git", () => {
    const ignorado = execFileSync("git", ["check-ignore", "apps/api/prisma/seed/erros.txt"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    expect(ignorado.trim()).toBe("apps/api/prisma/seed/erros.txt");
  });
});
