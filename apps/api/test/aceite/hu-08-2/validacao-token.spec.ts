// HU-08.2: validação de tokens OIDC pelo JWKS, pela fronteira do AuthService.
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { UnauthorizedError } from "../../../src/common/errors/index.js";
import { AuthModule } from "../../../src/modules/auth/auth.module.js";
import { AuthService } from "../../../src/modules/auth/auth.service.js";
import {
  AUDIENCE,
  assinarHs256,
  assinarRs256,
  claimsValidas,
  configurarAmbiente,
  criarChave,
  expirado,
  iniciarJwks,
  ISSUER,
  semAssinatura,
  type JwksFake,
} from "./jwks-fake.js";

const chaveA = criarChave("chave-a");
const chaveB = criarChave("chave-b");
const chaveForaDoJwks = criarChave("chave-a"); // mesmo kid, outra chave privada

const UM_MINUTO_MS = 60_000;

let jwks: JwksFake;
let auth: AuthService;

beforeAll(async () => {
  jwks = await iniciarJwks([chaveA]);
  configurarAmbiente(jwks);
  const moduleRef = await Test.createTestingModule({ imports: [AuthModule] }).compile();
  auth = moduleRef.get(AuthService);
});

afterAll(async () => {
  await jwks.fechar();
});

const recusa = (token: string): Promise<void> =>
  expect(auth.verifyAccessToken(token)).rejects.toBeInstanceOf(UnauthorizedError);

describe("Assinatura verificada pelo JWKS, sem segredo compartilhado", () => {
  it("aceita token RS256 assinado por chave publicada no JWKS e devolve sub e e-mail", async () => {
    const user = await auth.verifyAccessToken(assinarRs256(chaveA, claimsValidas()));

    expect(user).toMatchObject({
      sub: "4f1c2b9e-0000-4000-8000-000000000001",
      email: "consumidor@caninde.local",
    });
  });

  it("recusa token assinado por chave que não está no JWKS, mesmo com kid conhecido", async () => {
    await recusa(assinarRs256(chaveForaDoJwks, claimsValidas()));
  });

  it("recusa token HS256 assinado com segredo (confusão de algoritmo)", async () => {
    await recusa(assinarHs256("segredo-qualquer", "chave-a", claimsValidas()));
  });

  it("recusa token com alg none", async () => {
    await recusa(semAssinatura(claimsValidas()));
  });

  it("recusa token malformado", async () => {
    await recusa("isto-nao-e-um-jwt");
  });

  it("aceita chave nova publicada depois da inicialização (rotação de chaves)", async () => {
    await auth.verifyAccessToken(assinarRs256(chaveA, claimsValidas()));
    jwks.publicar([chaveA, chaveB]);
    // A rotação real acontece minutos depois da última busca; um intervalo mínimo
    // entre buscas ao JWKS é permitido e esperado.
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + UM_MINUTO_MS);

      const user = await auth.verifyAccessToken(assinarRs256(chaveB, claimsValidas()));

      expect(user.sub).toBe("4f1c2b9e-0000-4000-8000-000000000001");
    } finally {
      vi.useRealTimers();
    }
  });

  it("tokens com kid desconhecido em sequência não multiplicam as buscas ao JWKS", async () => {
    // Instância própria, para não herdar o cache nem o relógio dos outros testes.
    const isolado = await iniciarJwks([chaveA]);
    const anterior = process.env.AUTH_JWKS_URL;
    process.env.AUTH_JWKS_URL = isolado.url;
    try {
      const moduleRef = await Test.createTestingModule({ imports: [AuthModule] }).compile();
      const service = moduleRef.get(AuthService);
      await service.verifyAccessToken(assinarRs256(chaveA, claimsValidas()));
      const antes = isolado.buscas();

      for (let i = 0; i < 10; i++) {
        const token = assinarRs256(criarChave(`kid-aleatorio-${i}`), claimsValidas());
        await expect(service.verifyAccessToken(token)).rejects.toBeInstanceOf(UnauthorizedError);
      }

      expect(isolado.buscas() - antes).toBeLessThanOrEqual(1);
    } finally {
      process.env.AUTH_JWKS_URL = anterior;
      await isolado.fechar();
    }
  });
});

describe("iss, aud e exp são validados", () => {
  it("recusa token de outro emissor", async () => {
    await recusa(assinarRs256(chaveA, claimsValidas({ iss: `${ISSUER}-outro` })));
  });

  it("recusa token sem iss", async () => {
    await recusa(assinarRs256(chaveA, claimsValidas({ iss: undefined })));
  });

  it("recusa token emitido para outra audiência", async () => {
    await recusa(assinarRs256(chaveA, claimsValidas({ aud: "account" })));
  });

  it("recusa token sem aud", async () => {
    await recusa(assinarRs256(chaveA, claimsValidas({ aud: undefined })));
  });

  it("aceita aud em lista quando ela contém a audiência da API", async () => {
    const token = assinarRs256(chaveA, claimsValidas({ aud: ["account", AUDIENCE] }));

    const user = await auth.verifyAccessToken(token);

    expect(user.sub).toBe("4f1c2b9e-0000-4000-8000-000000000001");
  });

  it("recusa token expirado", async () => {
    await recusa(assinarRs256(chaveA, expirado()));
  });

  it("recusa token sem exp", async () => {
    await recusa(assinarRs256(chaveA, claimsValidas({ exp: undefined })));
  });

  it("recusa token sem sub", async () => {
    await recusa(assinarRs256(chaveA, claimsValidas({ sub: undefined })));
  });
});

describe("Mapeamento de claims", () => {
  it("devolve e-mail nulo quando o token não traz e-mail", async () => {
    const user = await auth.verifyAccessToken(
      assinarRs256(chaveA, claimsValidas({ email: undefined })),
    );

    expect(user.email).toBeNull();
  });
});

describe("Configuração obrigatória", () => {
  it("não inicia o AuthModule sem AUTH_JWKS_URL", async () => {
    const anterior = process.env.AUTH_JWKS_URL;
    delete process.env.AUTH_JWKS_URL;
    try {
      await expect(
        Test.createTestingModule({ imports: [AuthModule] })
          .compile()
          .then((m) => m.get(AuthService).verifyAccessToken(assinarRs256(chaveA, claimsValidas()))),
      ).rejects.toThrow(/AUTH_JWKS_URL/);
    } finally {
      process.env.AUTH_JWKS_URL = anterior;
    }
  });
});
