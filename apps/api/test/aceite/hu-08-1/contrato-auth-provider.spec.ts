// HU-08.1: as duas implementações de AuthProvider cumprem o mesmo contrato, e AUTH_PROVIDER escolhe
// qual delas o módulo auth entrega.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { UnauthorizedError } from "../../../src/common/errors/index.js";
import { AUTH_PROVIDER, type AuthProvider } from "../../../src/modules/auth/auth-provider.js";
import { AuthModule } from "../../../src/modules/auth/auth.module.js";
import { iniciarJwks, semAssinatura, type JwksFake } from "../../aceite/hu-08-2/jwks-fake.js";
import {
  claimsDe,
  configurarProvedor,
  expirado,
  keycloak,
  PROVEDORES,
  supabase,
  tokenDe,
} from "./provedores-fake.js";

async function obterProvider(): Promise<AuthProvider> {
  const moduleRef = await Test.createTestingModule({ imports: [AuthModule] }).compile();
  return moduleRef.get<AuthProvider>(AUTH_PROVIDER);
}

describe.each(PROVEDORES)("Contrato do AuthProvider: $nome", (provedor) => {
  let jwks: JwksFake;
  let provider: AuthProvider;

  beforeAll(async () => {
    jwks = await iniciarJwks([provedor.chave]);
    configurarProvedor(provedor, jwks);
    provider = await obterProvider();
  });

  afterAll(async () => {
    await jwks?.fechar();
  });

  const recusa = (token: string): Promise<void> =>
    expect(provider.verifyAccessToken(token)).rejects.toBeInstanceOf(UnauthorizedError);

  it("AUTH_PROVIDER seleciona esta implementação", () => {
    expect(provider.nome).toBe(provedor.nome);
  });

  it("token válido devolve só sub e e-mail, sem papel nem município", async () => {
    const token = tokenDe(provedor, {
      user_metadata: { papel: "ADMIN_PLATAFORMA", municipality_id: "qualquer" },
    });

    expect(await provider.verifyAccessToken(token)).toEqual({
      sub: "4f1c2b9e-0000-4000-8000-000000000001",
      email: "pessoa@example.com",
    });
  });

  it("recusa token expirado", async () => {
    await recusa(tokenDe(provedor, expirado()));
  });

  it("recusa token com assinatura inválida", async () => {
    await recusa(provedor.assinar(provedor.chaveFalsa, claimsDe(provedor)));
  });

  it("recusa token sem assinatura", async () => {
    await recusa(semAssinatura(claimsDe(provedor)));
  });

  it("recusa token emitido pelo outro provedor", async () => {
    await recusa(tokenDe(provedor === keycloak ? supabase : keycloak));
  });
});

describe("Escolha do provedor por AUTH_PROVIDER", () => {
  it("sem AUTH_PROVIDER, usa o Keycloak do ambiente local", async () => {
    delete process.env.AUTH_PROVIDER;

    expect((await obterProvider()).nome).toBe("keycloak");
  });

  it("valor desconhecido falha com o nome da variável", async () => {
    process.env.AUTH_PROVIDER = "outro";

    await expect(
      obterProvider().then((provider) => provider.verifyAccessToken(tokenDe(keycloak))),
    ).rejects.toThrow(/AUTH_PROVIDER/);
  });
});

describe("O domínio não conhece o provedor", () => {
  it("só o módulo auth lê AUTH_PROVIDER ou usa as implementações", () => {
    const src = resolve(process.cwd(), "src");
    const listar = (dir: string): string[] =>
      readdirSync(dir).flatMap((nome) => {
        const caminho = join(dir, nome);
        if (nome === "generated") return [];
        if (statSync(caminho).isDirectory()) return listar(caminho);
        return nome.endsWith(".ts") && !nome.endsWith(".spec.ts") ? [caminho] : [];
      });
    const conhecem = listar(src)
      .filter((arquivo) =>
        /AUTH_PROVIDER|(Keycloak|Supabase)\w*Provider/.test(readFileSync(arquivo, "utf8")),
      )
      .map((arquivo) => relative(src, arquivo));

    expect(conhecem.length).toBeGreaterThan(0);
    expect(conhecem.filter((arquivo) => !arquivo.startsWith(join("modules", "auth")))).toEqual([]);
  });
});
