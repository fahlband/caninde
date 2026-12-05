// HU-02.3: segmentos (dados de referência) e perfil da empresa, após `prisma migrate deploy`.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "../../src/generated/prisma/client.js";
import {
  applyMigrations,
  startPostgisContainer,
  type TestDatabase,
} from "../support/postgres-container.js";

const SEED_SEGMENTOS = resolve(
  process.cwd(),
  "prisma/migrations/20261205010100_segmentos_mvp/migration.sql",
);

describe("segmentos e perfis de empresa", () => {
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

  async function createCompany(cnpj: string) {
    return prisma.company.create({ data: { cnpj, dadosApi: {} } });
  }

  describe("segments", () => {
    it("a migração cria os três segmentos do MVP com seus CNAEs", async () => {
      const segments = await prisma.segment.findMany({
        orderBy: { ordem: "asc" },
        select: { slug: true, nome: true, cnaes: true, ordem: true },
      });

      expect(segments).toEqual([
        {
          slug: "lavagem-veiculos",
          nome: "Lavagem e polimento de veículos",
          cnaes: ["4520005"],
          ordem: 1,
        },
        { slug: "odontologia", nome: "Odontologia", cnaes: ["8630504"], ordem: 2 },
        {
          slug: "limpeza-predios-domicilios",
          nome: "Limpeza de prédios e domicílios",
          cnaes: ["8121400"],
          ordem: 3,
        },
      ]);
    });

    it("aplicar as migrações de novo não duplica segmentos", async () => {
      applyMigrations(database.databaseUrl);
      // Reexecuta o SQL da migração de dados, como se ela rodasse de novo.
      const rerun = await database.container.exec([
        "psql",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        database.container.getUsername(),
        "-d",
        database.container.getDatabase(),
        "-c",
        readFileSync(SEED_SEGMENTOS, "utf8"),
      ]);

      expect(rerun.exitCode).toBe(0);
      expect(await prisma.segment.count()).toBe(3);
    });

    it("rejeita slug duplicado", async () => {
      await expect(
        prisma.segment.create({
          data: { slug: "odontologia", nome: "Outro nome", cnaes: ["8630504"], ordem: 9 },
        }),
      ).rejects.toThrow(/Unique constraint|segments_slug_key/);
    });

    it("rejeita CNAE fora do formato de 7 dígitos", async () => {
      await expect(
        prisma.segment.create({
          data: { slug: "invalido", nome: "Inválido", cnaes: ["4520-0/05"], ordem: 9 },
        }),
      ).rejects.toThrow(/segments_cnaes_check/);
    });
  });

  describe("company_profiles", () => {
    it("opt_in_publico começa false ao criar um perfil", async () => {
      const company = await createCompany("22222222000122");

      const profile = await prisma.companyProfile.create({ data: { companyId: company.id } });

      expect(profile.optInPublico).toBe(false);
      expect(profile.optInEm).toBeNull();
    });

    it("aceita no máximo um perfil por empresa", async () => {
      const company = await prisma.company.findUniqueOrThrow({ where: { cnpj: "22222222000122" } });

      await expect(
        prisma.companyProfile.create({ data: { companyId: company.id } }),
      ).rejects.toThrow(/Unique constraint|company_profiles_pkey/);
    });

    it("rejeita opt-in público sem a data do aceite", async () => {
      const company = await createCompany("33333333000133");

      await expect(
        prisma.companyProfile.create({ data: { companyId: company.id, optInPublico: true } }),
      ).rejects.toThrow(/company_profiles_opt_in_em_check/);
    });

    it("um update em companies não altera company_profiles", async () => {
      const company = await createCompany("44444444000144");
      await prisma.companyProfile.create({
        data: {
          companyId: company.id,
          descricaoCurta: "Lava-jato do bairro",
          whatsapp: "5579999990000",
          horarios: { seg: ["08:00-18:00"] },
        },
      });
      const before = await prisma.companyProfile.findUniqueOrThrow({
        where: { companyId: company.id },
      });

      await prisma.company.update({
        where: { id: company.id },
        data: { nomeFantasia: "Novo nome", telefone1: "7932110000", sincronizadoEm: new Date() },
      });

      const after = await prisma.companyProfile.findUniqueOrThrow({
        where: { companyId: company.id },
      });
      expect(after).toEqual(before);
    });

    it("apagar a empresa apaga o perfil", async () => {
      const company = await prisma.company.findUniqueOrThrow({ where: { cnpj: "44444444000144" } });

      await prisma.company.delete({ where: { id: company.id } });

      expect(await prisma.companyProfile.count({ where: { companyId: company.id } })).toBe(0);
    });

    it("apagar o usuário que editou mantém o perfil, sem autor", async () => {
      const user = await prisma.user.create({
        data: { id: "6f1c2a52-6b8e-4c39-9d0a-2f6b8f1d7e10", email: "dono@exemplo.com.br" },
      });
      const company = await createCompany("55555555000155");
      await prisma.companyProfile.create({
        data: { companyId: company.id, atualizadoPor: user.id },
      });

      await prisma.user.delete({ where: { id: user.id } });

      const profile = await prisma.companyProfile.findUniqueOrThrow({
        where: { companyId: company.id },
      });
      expect(profile.atualizadoPor).toBeNull();
    });
  });
});
