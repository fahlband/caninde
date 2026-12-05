// HU-02.4: buscas e eventos anônimos (HU-20), após `prisma migrate deploy`.
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "../../src/generated/prisma/client.js";
import {
  applyMigrations,
  startPostgisContainer,
  type TestDatabase,
} from "../support/postgres-container.js";

describe("buscas e eventos", () => {
  let database: TestDatabase;
  let prisma: PrismaClient;
  let municipalityId: string;

  beforeAll(async () => {
    database = await startPostgisContainer();
    applyMigrations(database.databaseUrl);
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: database.databaseUrl }),
    });
    const municipality = await prisma.municipality.create({
      data: { codigoIbge: "2806701", nome: "São Cristóvão", uf: "SE", licenciado: true },
    });
    municipalityId = municipality.id;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await database?.container.stop();
  });

  it("nenhuma das tabelas guarda usuário, IP, CPF ou e-mail", async () => {
    const columns = await prisma.$queryRaw<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN ('searches', 'events')`;

    expect(new Set(columns.map((c) => c.table_name))).toEqual(new Set(["searches", "events"]));
    // Compara segmentos inteiros do nome: "ip" solto casaria com municipality_id e tipo.
    const forbidden = /(^|_)(user|usuario|profile|ip|cpf|email|e_mail)(_|$)/i;
    expect(columns.map((c) => c.column_name).filter((name) => forbidden.test(name))).toEqual([]);
  });

  describe("searches", () => {
    it("grava a busca com município válido e preenche os padrões", async () => {
      const segment = await prisma.segment.findUniqueOrThrow({ where: { slug: "odontologia" } });
      const antes = new Date();

      const search = await prisma.search.create({
        data: {
          municipalityId,
          texto: "dentista perto de mim",
          origem: "VOZ",
          segmentoId: segment.id,
        },
      });

      expect(search).toMatchObject({
        municipalityId,
        texto: "dentista perto de mim",
        origem: "VOZ",
        intencao: null,
        segmentoId: segment.id,
        filtros: {},
        resultadosTotal: 0,
      });
      expect(search.criadoEm.getTime()).toBeGreaterThanOrEqual(antes.getTime() - 1000);
    });

    it("rejeita origem fora de TEXTO ou VOZ", async () => {
      await expect(
        prisma.search.create({ data: { municipalityId, texto: "lava-jato", origem: "CHAT" } }),
      ).rejects.toThrow(/searches_origem_check/);
    });

    it("rejeita texto com mais de 500 caracteres", async () => {
      await expect(
        prisma.search.create({ data: { municipalityId, texto: "a".repeat(501), origem: "TEXTO" } }),
      ).rejects.toThrow(/searches_texto_check/);
    });

    it("rejeita resultados_total negativo", async () => {
      await expect(
        prisma.search.create({
          data: { municipalityId, texto: "limpeza", origem: "TEXTO", resultadosTotal: -1 },
        }),
      ).rejects.toThrow(/searches_resultados_total_check/);
    });

    it("rejeita município inexistente", async () => {
      await expect(
        prisma.search.create({
          data: {
            municipalityId: "6f1c2a52-6b8e-4c39-9d0a-2f6b8f1d7e99",
            texto: "dentista",
            origem: "TEXTO",
          },
        }),
      ).rejects.toThrow(/Foreign key|searches_municipality_id_fkey/);
    });
  });

  describe("events", () => {
    it("grava o evento com município válido e preenche os padrões", async () => {
      const antes = new Date();

      const event = await prisma.event.create({ data: { municipalityId, tipo: "BUSCA" } });

      expect(event).toMatchObject({ municipalityId, tipo: "BUSCA", companyId: null, payload: {} });
      expect(event.criadoEm.getTime()).toBeGreaterThanOrEqual(antes.getTime() - 1000);
    });

    it("rejeita tipo fora da lista", async () => {
      await expect(
        prisma.event.create({ data: { municipalityId, tipo: "CLIQUE_EMAIL" } }),
      ).rejects.toThrow(/events_tipo_check/);
    });

    it("apagar a empresa mantém o evento, com company_id nulo", async () => {
      const company = await prisma.company.create({
        data: { cnpj: "66666666000166", municipalityId, dadosApi: {} },
      });
      const event = await prisma.event.create({
        data: { municipalityId, tipo: "CLIQUE_WHATSAPP", companyId: company.id },
      });

      await prisma.company.delete({ where: { id: company.id } });

      const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(after.companyId).toBeNull();
    });
  });
});
