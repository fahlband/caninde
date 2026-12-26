// HU-02.2: constraints das tabelas centrais em um PostgreSQL real, após `prisma migrate deploy`.
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "../../src/generated/prisma/client.js";
import { mapCnpjWsResponse } from "../../src/modules/import/cnpjws/cnpjws.mapper.js";
import { loadCnpjWsFixture } from "../support/cnpjws-fixtures.js";
import {
  applyMigrations,
  startPostgisContainer,
  type TestDatabase,
} from "../support/postgres-container.js";

describe("tabelas centrais", () => {
  let database: TestDatabase;
  let prisma: PrismaClient;

  beforeAll(async () => {
    database = await startPostgisContainer();
    applyMigrations(database.databaseUrl);
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: database.databaseUrl }),
    });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await database?.container.stop();
  });

  async function insertCompany(fixture: "ativa" | "inativa", municipalityId: string | null = null) {
    const { company, cnaes } = mapCnpjWsResponse(loadCnpjWsFixture(fixture));
    return prisma.company.create({
      data: {
        ...company,
        dadosApi: company.dadosApi,
        municipalityId,
        cnaes: { create: cnaes },
      },
    });
  }

  it("grava a empresa mapeada da fixture com o município e os CNAEs", async () => {
    const municipality = await prisma.municipality.create({
      data: { codigoIbge: "4106902", nome: "Curitiba", uf: "PR", licenciado: true },
    });
    const created = await insertCompany("ativa", municipality.id);

    const stored = await prisma.company.findUniqueOrThrow({
      where: { id: created.id },
      include: { cnaes: true },
    });
    expect(stored.ativa).toBe(true);
    expect(stored.municipalityId).toBe(municipality.id);
    expect(stored.cnaes.filter((c) => c.principal)).toHaveLength(1);
    expect(stored.dadosApi).toMatchObject({ razao_social: "EMPRESA ATIVA EXEMPLO LTDA" });
    expect(stored.dadosApi).not.toHaveProperty("socios");
  });

  it("aceita empresa sem município cadastrado", async () => {
    const created = await insertCompany("inativa");
    expect(created.municipalityId).toBeNull();
    expect(created.ativa).toBe(false);
  });

  it("rejeita CNPJ duplicado", async () => {
    await expect(insertCompany("inativa")).rejects.toThrow(/Unique constraint|companies_cnpj_key/);
  });

  it("rejeita `ativa` incoerente com a situação cadastral", async () => {
    await expect(
      prisma.$executeRaw`INSERT INTO companies (cnpj, situacao_cadastral, ativa, dados_api)
        VALUES ('11111111000111', 'BAIXADA', true, '{}')`,
    ).rejects.toThrow(/companies_ativa_check/);
  });

  it("apagar a empresa apaga seus CNAEs", async () => {
    const company = await prisma.company.findUniqueOrThrow({ where: { cnpj: "43475205000136" } });
    expect(await prisma.companyCnae.count({ where: { companyId: company.id } })).toBeGreaterThan(0);

    await prisma.company.delete({ where: { id: company.id } });

    expect(await prisma.companyCnae.count({ where: { companyId: company.id } })).toBe(0);
  });

  it("rejeita GESTOR_PREFEITURA sem municipality_id", async () => {
    const user = await prisma.user.create({
      data: { id: "6f1c2a52-6b8e-4c39-9d0a-2f6b8f1d7e01", email: "gestor@exemplo.com.br" },
    });
    await expect(
      prisma.profile.create({ data: { userId: user.id, papel: "GESTOR_PREFEITURA" } }),
    ).rejects.toThrow(/profiles_gestor_municipio_check/);
  });

  it("rejeita papel fora da lista", async () => {
    const user = await prisma.user.create({
      data: { id: "6f1c2a52-6b8e-4c39-9d0a-2f6b8f1d7e02", email: "outro@exemplo.com.br" },
    });
    await expect(
      prisma.profile.create({ data: { userId: user.id, papel: "ROOT" } }),
    ).rejects.toThrow(/profiles_papel_check/);
  });

  it("nenhuma coluna guarda sócio, CPF, capital social ou regime tributário", async () => {
    const columns = await prisma.$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns WHERE table_schema = 'public'
        AND table_name IN ('municipalities', 'companies', 'company_cnaes', 'sincronizacoes', 'users', 'profiles')`;
    const forbidden = /socio|cpf|capital|regime|simples|porte|natureza/i;
    expect(columns.map((c) => c.column_name).filter((name) => forbidden.test(name))).toEqual([]);
  });
});
