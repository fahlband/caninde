// HU-08.4: um gestor só acessa o próprio município. A verificação fica no service, então vale mesmo
// para quem o chama sem passar pelas guardas da rota.
import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../../../src/app.module.js";
import { ForbiddenError } from "../../../src/common/errors/index.js";
import { PrismaService } from "../../../src/common/prisma.service.js";
import { MunicipalityService } from "../../../src/modules/municipality/municipality.service.js";
import { configurarProvedor, keycloak, tokenDe } from "../../aceite/hu-08-1/provedores-fake.js";
import { iniciarJwks, type JwksFake } from "../../aceite/hu-08-2/jwks-fake.js";
import {
  applyMigrations,
  startPostgisContainer,
  type TestDatabase,
} from "../../support/postgres-container.js";

interface Pessoa {
  sub: string;
  email: string;
  token: string;
}

let database: TestDatabase;
let jwks: JwksFake;
let app: INestApplication;
let prisma: PrismaService;
let baseUrl: string;
let saoCristovao: string;
let aracaju: string;

beforeAll(async () => {
  database = await startPostgisContainer();
  applyMigrations(database.databaseUrl);
  process.env.DATABASE_URL = database.databaseUrl;
  jwks = await iniciarJwks([keycloak.chave]);
  configurarProvedor(keycloak, jwks);
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  app.setGlobalPrefix("api/v1");
  await app.listen(0, "127.0.0.1");
  baseUrl = `${await app.getUrl()}/api/v1/municipalities`;
  prisma = app.get(PrismaService);
});

afterAll(async () => {
  await app?.close();
  await jwks?.fechar();
  await database?.container.stop();
});

beforeEach(async () => {
  await prisma.user.deleteMany();
  await prisma.municipality.deleteMany();
  const criar = (codigoIbge: string, nome: string): Promise<{ id: string }> =>
    prisma.municipality.create({ data: { codigoIbge, nome, uf: "SE", licenciado: true } });
  saoCristovao = (await criar("2806701", "São Cristóvão")).id;
  aracaju = (await criar("2800308", "Aracaju")).id;
});

async function criarPessoa(papel: string, municipalityId: string | null): Promise<Pessoa> {
  const sub = randomUUID();
  const email = `${sub}@example.com`;
  await prisma.user.create({
    data: { id: sub, email, profile: { create: { papel, municipalityId } } },
  });
  return { sub, email, token: tokenDe(keycloak, { sub, email }) };
}

function chamar(
  caminho: string,
  token?: string,
  headers: Record<string, string> = {},
): Promise<Response> {
  return fetch(`${baseUrl}/${caminho}`, {
    headers: { ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) },
  });
}

describe("GET /municipalities/:id", () => {
  it("gestor vê os dados do próprio município", async () => {
    const { token } = await criarPessoa("GESTOR_PREFEITURA", saoCristovao);

    const res = await chamar(saoCristovao, token);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      id: saoCristovao,
      codigoIbge: "2806701",
      nome: "São Cristóvão",
      uf: "SE",
    });
  });

  it("gestor de São Cristóvão não acessa Aracaju, e a resposta não revela nada de lá", async () => {
    const { token } = await criarPessoa("GESTOR_PREFEITURA", saoCristovao);

    const res = await chamar(aracaju, token);
    const corpo = await res.text();

    expect(res.status).toBe(403);
    expect(corpo).toContain("FORBIDDEN");
    expect(corpo).not.toContain("Aracaju");
  });

  it("para o gestor, município inexistente e município alheio têm a mesma resposta", async () => {
    const { token } = await criarPessoa("GESTOR_PREFEITURA", saoCristovao);

    const alheio = (await (await chamar(aracaju, token)).json()) as Record<string, unknown>;
    const inexistente = await chamar(randomUUID(), token);

    expect(inexistente.status).toBe(403);
    expect(await inexistente.json()).toMatchObject({ code: alheio.code, message: alheio.message });
  });

  it("município vindo do token, de cabeçalho ou da query não amplia o acesso", async () => {
    const { sub, email } = await criarPessoa("GESTOR_PREFEITURA", saoCristovao);
    const token = tokenDe(keycloak, {
      sub,
      email,
      municipality_id: aracaju,
      user_metadata: { municipality_id: aracaju, municipalityId: aracaju },
    });

    const res = await chamar(`${aracaju}?municipality_id=${aracaju}`, token, {
      "x-municipality-id": aracaju,
    });

    expect(res.status).toBe(403);
  });

  it("troca de município no banco vale já na próxima requisição", async () => {
    const { sub, token } = await criarPessoa("GESTOR_PREFEITURA", saoCristovao);

    await prisma.profile.update({ where: { userId: sub }, data: { municipalityId: aracaju } });

    expect((await chamar(aracaju, token)).status).toBe(200);
    expect((await chamar(saoCristovao, token)).status).toBe(403);
  });

  it("admin da plataforma acessa qualquer município e recebe 404 no inexistente", async () => {
    const { token } = await criarPessoa("ADMIN_PLATAFORMA", null);

    expect((await chamar(saoCristovao, token)).status).toBe(200);
    expect((await chamar(aracaju, token)).status).toBe(200);
    expect((await chamar(randomUUID(), token)).status).toBe(404);
  });

  it("empresa e consumidor são recusados, mesmo com município no perfil; sem login dá 401", async () => {
    for (const papel of ["EMPRESA", "CONSUMIDOR"]) {
      const { token } = await criarPessoa(papel, saoCristovao);
      expect((await chamar(saoCristovao, token)).status, papel).toBe(403);
    }
    expect((await chamar(saoCristovao)).status).toBe(401);
  });

  it("id que não é UUID responde 400", async () => {
    const { token } = await criarPessoa("ADMIN_PLATAFORMA", null);

    expect((await chamar("nao-e-uuid", token)).status).toBe(400);
  });
});

describe("Verificação no service, sem passar pela rota", () => {
  it("o service recusa gestor de outro município e papel sem acesso", async () => {
    const service = app.get(MunicipalityService, { strict: false });
    const gestor = await criarPessoa("GESTOR_PREFEITURA", saoCristovao);
    const consumidor = await criarPessoa("CONSUMIDOR", saoCristovao);
    const usuario = ({ sub, email }: Pessoa): { sub: string; email: string } => ({ sub, email });

    expect(await service.getMunicipality(usuario(gestor), saoCristovao)).toMatchObject({
      id: saoCristovao,
    });
    await expect(service.getMunicipality(usuario(gestor), aracaju)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(service.getMunicipality(usuario(consumidor), saoCristovao)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });
});
