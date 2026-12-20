// HU-08.3: a API confere o papel gravado em `profiles` nas rotas marcadas com @Roles, mesmo que o
// gateway falhe. Roda a aplicação inteira contra um PostgreSQL real.
import { randomUUID } from "node:crypto";
import { Controller, Get, Module, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../../../src/app.module.js";
import { PrismaService } from "../../../src/common/prisma.service.js";
import { Roles } from "../../../src/modules/profiles/roles.decorator.js";
import {
  configurarProvedor,
  expirado,
  keycloak,
  tokenDe,
} from "../../aceite/hu-08-1/provedores-fake.js";
import { iniciarJwks, type JwksFake } from "../../aceite/hu-08-2/jwks-fake.js";
import {
  applyMigrations,
  startPostgisContainer,
  type TestDatabase,
} from "../../support/postgres-container.js";

const PAPEIS = ["ADMIN_PLATAFORMA", "GESTOR_PREFEITURA", "EMPRESA", "CONSUMIDOR"] as const;
type Papel = (typeof PAPEIS)[number];

@Controller("teste-papeis")
class RotasDeTesteController {
  @Get("admin")
  @Roles("ADMIN_PLATAFORMA")
  admin(): { ok: true } {
    return { ok: true };
  }

  @Get("gestor")
  @Roles("GESTOR_PREFEITURA")
  gestor(): { ok: true } {
    return { ok: true };
  }

  @Get("empresa-ou-consumidor")
  @Roles("EMPRESA", "CONSUMIDOR")
  empresaOuConsumidor(): { ok: true } {
    return { ok: true };
  }

  @Get("publica")
  publica(): { ok: true } {
    return { ok: true };
  }
}

@Controller("teste-papeis-classe")
@Roles("ADMIN_PLATAFORMA")
class ControllerRestrito {
  @Get()
  restrita(): { ok: true } {
    return { ok: true };
  }
}

@Module({ controllers: [RotasDeTesteController, ControllerRestrito] })
class RotasDeTesteModule {}

let database: TestDatabase;
let jwks: JwksFake;
let app: INestApplication;
let prisma: PrismaService;
let baseUrl: string;

beforeAll(async () => {
  database = await startPostgisContainer();
  applyMigrations(database.databaseUrl);
  process.env.DATABASE_URL = database.databaseUrl;
  jwks = await iniciarJwks([keycloak.chave]);
  configurarProvedor(keycloak, jwks);
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule, RotasDeTesteModule],
  }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  app.setGlobalPrefix("api/v1");
  await app.listen(0, "127.0.0.1");
  baseUrl = `${await app.getUrl()}/api/v1`;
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
});

function chamar(caminho: string, token?: string): Promise<Response> {
  return fetch(`${baseUrl}/${caminho}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

async function criarPessoa(papel: Papel): Promise<{ sub: string; token: string }> {
  const sub = randomUUID();
  const email = `${sub}@example.com`;
  const municipio =
    papel === "GESTOR_PREFEITURA"
      ? await prisma.municipality.upsert({
          where: { codigoIbge: "2806701" },
          create: { codigoIbge: "2806701", nome: "São Cristóvão", uf: "SE" },
          update: {},
        })
      : null;
  await prisma.user.create({
    data: { id: sub, email, profile: { create: { papel, municipalityId: municipio?.id ?? null } } },
  });
  return { sub, token: tokenDe(keycloak, { sub, email }) };
}

async function quemEntra(caminho: string): Promise<Papel[]> {
  const liberados: Papel[] = [];
  for (const papel of PAPEIS) {
    const { token } = await criarPessoa(papel);
    const { status } = await chamar(caminho, token);
    expect([200, 403], `${papel} em ${caminho}`).toContain(status);
    if (status === 200) liberados.push(papel);
  }
  return liberados;
}

describe("Guarda de papéis da API", () => {
  it("rota de um papel só aceita esse papel; admin não herda a do gestor", async () => {
    expect(await quemEntra("teste-papeis/admin")).toEqual(["ADMIN_PLATAFORMA"]);
    expect(await quemEntra("teste-papeis/gestor")).toEqual(["GESTOR_PREFEITURA"]);
  });

  it("rota com dois papéis aceita os dois e recusa os outros", async () => {
    expect(await quemEntra("teste-papeis/empresa-ou-consumidor")).toEqual([
      "EMPRESA",
      "CONSUMIDOR",
    ]);
  });

  it("@Roles no controller protege todas as rotas dele", async () => {
    expect(await quemEntra("teste-papeis-classe")).toEqual(["ADMIN_PLATAFORMA"]);
    expect((await chamar("teste-papeis-classe")).status).toBe(401);
  });

  it("papel errado responde 403 no formato de erro padrão", async () => {
    const { token } = await criarPessoa("EMPRESA");

    const res = await chamar("teste-papeis/admin", token);

    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "FORBIDDEN" });
  });

  it("sem token ou com token expirado responde 401, sem precisar de outro decorator", async () => {
    expect((await chamar("teste-papeis/admin")).status).toBe(401);
    expect((await chamar("teste-papeis/admin", tokenDe(keycloak, expirado()))).status).toBe(401);
  });

  it("papel escrito no token não vale: só conta o do banco", async () => {
    const { sub } = await criarPessoa("CONSUMIDOR");
    const token = tokenDe(keycloak, {
      sub,
      realm_access: { roles: ["platform_admin", "ADMIN_PLATAFORMA"] },
      app_roles: ["platform_admin", "ADMIN_PLATAFORMA"],
      user_metadata: { papel: "ADMIN_PLATAFORMA" },
    });

    expect((await chamar("teste-papeis/admin", token)).status).toBe(403);
  });

  it("mudança de papel no banco vale já na próxima requisição, com o mesmo token", async () => {
    const { sub, token } = await criarPessoa("ADMIN_PLATAFORMA");
    expect((await chamar("teste-papeis/admin", token)).status).toBe(200);

    await prisma.profile.update({ where: { userId: sub }, data: { papel: "CONSUMIDOR" } });

    expect((await chamar("teste-papeis/admin", token)).status).toBe(403);
  });

  it("quem acessa pela primeira vez entra como consumidor", async () => {
    const sub = randomUUID();
    const token = tokenDe(keycloak, { sub, email: "nova@example.com" });

    expect((await chamar("teste-papeis/gestor", token)).status).toBe(403);
    expect((await chamar("teste-papeis/empresa-ou-consumidor", token)).status).toBe(200);
    expect(await prisma.profile.findUnique({ where: { userId: sub } })).toMatchObject({
      papel: "CONSUMIDOR",
    });
  });

  it("rota sem @Roles continua pública, sem login", async () => {
    expect((await chamar("teste-papeis/publica")).status).toBe(200);
  });
});
