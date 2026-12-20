// HU-08.1: o primeiro acesso autenticado cria o usuário e o perfil, com o sub do token como chave.
// Roda a aplicação inteira contra um PostgreSQL real, com os dois provedores.
import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../../../src/app.module.js";
import { PrismaService } from "../../../src/common/prisma.service.js";
import { ProfilesModule } from "../../../src/modules/profiles/profiles.module.js";
import { iniciarJwks, type JwksFake } from "../../aceite/hu-08-2/jwks-fake.js";
import {
  applyMigrations,
  startPostgisContainer,
  type TestDatabase,
} from "../../support/postgres-container.js";
import {
  configurarProvedor,
  expirado,
  keycloak,
  PROVEDORES,
  supabase,
  tokenDe,
  type NomeProvedor,
  type ProvedorFake,
} from "./provedores-fake.js";

interface AppDeTeste {
  app: INestApplication;
  jwks: JwksFake;
  url: string;
}

let database: TestDatabase;
let prisma: PrismaService;
const apps = new Map<NomeProvedor, AppDeTeste>();

async function subirApp(provedor: ProvedorFake): Promise<AppDeTeste> {
  const jwks = await iniciarJwks([provedor.chave]);
  configurarProvedor(provedor, jwks);
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  app.setGlobalPrefix("api/v1");
  await app.listen(0, "127.0.0.1");
  return { app, jwks, url: `${await app.getUrl()}/api/v1/profiles/me` };
}

beforeAll(async () => {
  database = await startPostgisContainer();
  applyMigrations(database.databaseUrl);
  process.env.DATABASE_URL = database.databaseUrl;
  for (const provedor of PROVEDORES) apps.set(provedor.nome, await subirApp(provedor));
  const primeiro = apps.get("keycloak");
  if (!primeiro) throw new Error("A aplicação de teste não subiu.");
  prisma = primeiro.app.get(PrismaService);
});

afterAll(async () => {
  for (const { app, jwks } of apps.values()) {
    await app.close();
    await jwks.fechar();
  }
  await database?.container.stop();
});

beforeEach(async () => {
  await prisma.user.deleteMany();
  await prisma.municipality.deleteMany();
});

function chamar(provedor: ProvedorFake, token?: string): Promise<Response> {
  const alvo = apps.get(provedor.nome);
  if (!alvo) throw new Error(`Sem aplicação para ${provedor.nome}.`);
  return fetch(alvo.url, { headers: token ? { authorization: `Bearer ${token}` } : {} });
}

const criarMunicipio = (): Promise<{ id: string }> =>
  prisma.municipality.create({
    data: { codigoIbge: "2806701", nome: "São Cristóvão", uf: "SE" },
  });

describe("ProfilesModule", () => {
  it("está ligado ao AppModule", () => {
    expect(apps.get("keycloak")?.app.select(ProfilesModule)).toBeDefined();
  });
});

describe.each(PROVEDORES)("Perfil ligado ao sub do token: $nome", (provedor) => {
  it("primeiro acesso cria usuário e perfil de consumidor, sem município", async () => {
    const sub = randomUUID();

    const res = await chamar(provedor, tokenDe(provedor, { sub, email: "nova@example.com" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      sub,
      email: "nova@example.com",
      papel: "CONSUMIDOR",
      municipalityId: null,
    });
    expect(await prisma.profile.findUnique({ where: { userId: sub } })).toMatchObject({
      papel: "CONSUMIDOR",
      municipalityId: null,
    });
  });

  it("perfil existente mantém papel e município do banco", async () => {
    const sub = randomUUID();
    const { id: municipalityId } = await criarMunicipio();
    await prisma.user.create({
      data: {
        id: sub,
        email: "gestora@example.com",
        profile: { create: { papel: "GESTOR_PREFEITURA", municipalityId } },
      },
    });

    const res = await chamar(provedor, tokenDe(provedor, { sub, email: "gestora@example.com" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ papel: "GESTOR_PREFEITURA", municipalityId });
  });

  it("papel e município em user_metadata são ignorados", async () => {
    const sub = randomUUID();
    const { id } = await criarMunicipio();
    const token = tokenDe(provedor, {
      sub,
      user_metadata: { papel: "ADMIN_PLATAFORMA", municipality_id: id, municipalityId: id },
    });

    const res = await chamar(provedor, token);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ papel: "CONSUMIDOR", municipalityId: null });
  });

  it("sem token ou com token expirado responde 401 e não cria usuário", async () => {
    expect((await chamar(provedor)).status).toBe(401);
    expect((await chamar(provedor, tokenDe(provedor, expirado()))).status).toBe(401);
    expect(await prisma.user.count()).toBe(0);
  });
});

describe("Troca de provedor", () => {
  it("o mesmo sub recebe a mesma resposta pelos dois provedores, com um só perfil", async () => {
    const pessoa = { sub: randomUUID(), email: "mesma@example.com" };

    const respostas = [];
    for (const provedor of [keycloak, supabase]) {
      const res = await chamar(provedor, tokenDe(provedor, pessoa));
      expect(res.status).toBe(200);
      respostas.push(await res.json());
    }

    expect(respostas[1]).toEqual(respostas[0]);
    expect(await prisma.profile.count()).toBe(1);
  });
});

describe("Criação do perfil é segura", () => {
  it("dez acessos simultâneos no primeiro login criam um só perfil, sem erro", async () => {
    const token = tokenDe(keycloak, { sub: randomUUID(), email: "dupla@example.com" });

    const respostas = await Promise.all(Array.from({ length: 10 }, () => chamar(keycloak, token)));

    expect(respostas.map((res) => res.status)).toEqual(Array.from({ length: 10 }, () => 200));
    expect(await prisma.profile.count()).toBe(1);
  });

  it("outro sub com e-mail já usado responde 409 e não assume a conta existente", async () => {
    const dona = { sub: randomUUID(), email: "dona@example.com" };
    const outra = { sub: randomUUID(), email: "dona@example.com" };
    expect((await chamar(keycloak, tokenDe(keycloak, dona))).status).toBe(200);

    const res = await chamar(keycloak, tokenDe(keycloak, outra));

    expect(res.status).toBe(409);
    expect(await prisma.user.findMany({ select: { id: true } })).toEqual([{ id: dona.sub }]);
  });

  it("token sem e-mail ou com sub que não é UUID é recusado com 4xx e não grava nada", async () => {
    for (const extra of [{ sub: randomUUID(), email: undefined }, { sub: "nao-e-uuid" }]) {
      const res = await chamar(keycloak, tokenDe(keycloak, extra));

      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(res.status).not.toBe(404);
    }
    expect(await prisma.user.count()).toBe(0);
  });
});
