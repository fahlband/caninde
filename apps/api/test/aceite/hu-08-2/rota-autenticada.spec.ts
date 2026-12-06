// HU-08.2: token inválido resulta em 401, pela rota HTTP da aplicação inteira (AppModule).
// O guard e o filtro de erros precisam estar registrados nos módulos (APP_GUARD/APP_FILTER),
// e não só no main.ts, para valerem aqui.
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../../src/app.module.js";
import { PrismaService } from "../../../src/common/prisma.service.js";
import {
  assinarRs256,
  claimsValidas,
  configurarAmbiente,
  criarChave,
  expirado,
  iniciarJwks,
  type JwksFake,
} from "./jwks-fake.js";

const chave = criarChave("chave-http");
const SUB = "4f1c2b9e-0000-4000-8000-000000000001";

let jwks: JwksFake;
let app: INestApplication;
let baseUrl: string;

beforeAll(async () => {
  jwks = await iniciarJwks([chave]);
  configurarAmbiente(jwks);
  process.env.DATABASE_URL ??= "postgresql://ninguem:nada@127.0.0.1:1/inexistente";
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({ onModuleInit: () => Promise.resolve(), onModuleDestroy: () => Promise.resolve() })
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  app.setGlobalPrefix("api/v1");
  await app.listen(0, "127.0.0.1");
  baseUrl = `${await app.getUrl()}/api/v1`;
});

afterAll(async () => {
  await app?.close();
  await jwks?.fechar();
});

const me = (headers: Record<string, string> = {}): Promise<Response> =>
  fetch(`${baseUrl}/auth/me`, { headers });

const bearer = (token: string): Record<string, string> => ({ authorization: `Bearer ${token}` });

async function esperar401(res: Response): Promise<void> {
  expect(res.status).toBe(401);
  const body = (await res.json()) as Record<string, unknown>;
  expect(Object.keys(body).sort()).toEqual(["code", "message", "requestId"]);
  expect(typeof body.code).toBe("string");
  expect(typeof body.message).toBe("string");
  expect(typeof body.requestId).toBe("string");
  expect(String(body.requestId).length).toBeGreaterThan(0);
}

describe("Token válido dá acesso à rota autenticada", () => {
  it("GET /auth/me com token válido responde 200 com sub e e-mail do token", async () => {
    const res = await me(bearer(assinarRs256(chave, claimsValidas())));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ sub: SUB, email: "consumidor@caninde.local" });
  });
});

describe("Token inválido resulta em 401", () => {
  it("sem cabeçalho Authorization responde 401 no formato { code, message, requestId }", async () => {
    await esperar401(await me());
  });

  it("token expirado responde 401", async () => {
    await esperar401(await me(bearer(assinarRs256(chave, expirado()))));
  });

  it("token de outra audiência responde 401", async () => {
    await esperar401(await me(bearer(assinarRs256(chave, claimsValidas({ aud: "account" })))));
  });

  it("esquema diferente de Bearer responde 401", async () => {
    await esperar401(await me({ authorization: "Basic dXNlcjpzZW5oYQ==" }));
  });

  it("a resposta de 401 não expõe stack nem detalhes da biblioteca de JWT", async () => {
    const res = await me(bearer(assinarRs256(chave, expirado())));
    const texto = await res.text();

    expect(res.status).toBe(401);
    expect(texto).not.toMatch(
      /stack|at .+\.(js|ts):\d+|jose|jsonwebtoken|JWTExpired|JWSSignature/i,
    );
  });
});

describe("Identidade vem só do token", () => {
  it("cabeçalhos X-User-Id e X-Roles sem token são ignorados (401)", async () => {
    await esperar401(await me({ "x-user-id": SUB, "x-roles": "platform_admin" }));
  });

  it("cabeçalho X-User-Id não substitui o sub do token", async () => {
    const res = await me({
      ...bearer(assinarRs256(chave, claimsValidas())),
      "x-user-id": "outro-usuario",
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ sub: SUB });
  });
});

describe("Rotas públicas continuam sem login", () => {
  it("GET /health responde 200 sem token enquanto /auth/me exige token", async () => {
    const health = await fetch(`${baseUrl}/health`);
    const protegida = await me();

    expect(health.status).toBe(200);
    expect(protegida.status).toBe(401);
  });
});
