// HU-02.5: índices das listagens por município, CNAE, bairro e localização, após
// `prisma migrate deploy`. Os planos são conferidos com EXPLAIN sobre 50 mil empresas.
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Prisma, PrismaClient } from "../../src/generated/prisma/client.js";
import {
  applyMigrations,
  startPostgisContainer,
  type TestDatabase,
} from "../support/postgres-container.js";

const COMPANY_COUNT = 50_000;

interface IndexRow {
  tablename: string;
  indexname: string;
  indexdef: string;
}

interface PlanNode {
  "Index Name"?: string;
  Plans?: PlanNode[];
}

// Junta os nomes de índice de todos os nós do plano (Index Scan, Bitmap Index Scan etc.).
function indexNames(node: PlanNode): string[] {
  const own = node["Index Name"] ? [node["Index Name"]] : [];
  return [...own, ...(node.Plans ?? []).flatMap(indexNames)];
}

describe("índices", () => {
  let database: TestDatabase;
  let prisma: PrismaClient;
  let municipalityId: string;

  beforeAll(async () => {
    database = await startPostgisContainer();
    applyMigrations(database.databaseUrl);
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: database.databaseUrl }),
    });

    const [target, other] = await Promise.all([
      prisma.municipality.create({
        data: { codigoIbge: "2806701", nome: "São Cristóvão", uf: "SE", licenciado: true },
      }),
      prisma.municipality.create({ data: { codigoIbge: "2800308", nome: "Aracaju", uf: "SE" } }),
    ]);
    municipalityId = target.id;

    // Empresas sintéticas: 1 em 10 no município alvo, metade ativa, 20 bairros e pontos
    // espalhados em torno de São Cristóvão (cerca de 0,2 grau em cada eixo).
    await prisma.$executeRaw`
      INSERT INTO companies (cnpj, municipality_id, situacao_cadastral, ativa, bairro, localizacao, dados_api)
      SELECT
        lpad(i::text, 14, '0'),
        CASE WHEN i % 10 = 0 THEN ${target.id}::uuid ELSE ${other.id}::uuid END,
        CASE WHEN i % 2 = 0 THEN 'ATIVA' ELSE 'BAIXADA' END,
        i % 2 = 0,
        'Bairro ' || (i % 20),
        ST_SetSRID(ST_MakePoint(-37.30 + (i % 500) * 0.0004, -11.10 + (i / 500) * 0.002), 4326)::geography,
        '{}'::jsonb
      FROM generate_series(1, ${COMPANY_COUNT}) AS i`;
    await prisma.$executeRaw`ANALYZE companies`;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await database?.container.stop();
  });

  // Roda o EXPLAIN com seqscan desligado na mesma conexão (SET LOCAL vale só na transação).
  async function planIndexes(query: Prisma.Sql): Promise<string[]> {
    return prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL enable_seqscan = off`;
      const rows = await tx.$queryRaw<{ "QUERY PLAN": { Plan: PlanNode }[] }[]>`
        EXPLAIN (FORMAT JSON) ${query}`;
      return indexNames(rows[0]!["QUERY PLAN"][0]!.Plan);
    });
  }

  async function listIndexes(): Promise<IndexRow[]> {
    return prisma.$queryRaw<IndexRow[]>`
      SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public'`;
  }

  it("cria todos os índices da HU-02.5", async () => {
    const definitions = new Map((await listIndexes()).map((row) => [row.indexname, row.indexdef]));

    expect(definitions.get("companies_cnpj_key")).toMatch(/UNIQUE INDEX .* USING btree \(cnpj\)$/);
    expect(definitions.get("companies_municipality_id_bairro_idx")).toMatch(
      /USING btree \(municipality_id, bairro\)$/,
    );
    expect(definitions.get("company_cnaes_codigo_idx")).toMatch(/USING btree \(codigo\)$/);
    expect(definitions.get("profiles_municipality_id_idx")).toMatch(
      /USING btree \(municipality_id\)$/,
    );
    expect(definitions.get("searches_municipality_id_criado_em_idx")).toMatch(
      /USING btree \(municipality_id, criado_em\)$/,
    );
    expect(definitions.get("events_municipality_id_tipo_criado_em_idx")).toMatch(
      /USING btree \(municipality_id, tipo, criado_em\)$/,
    );
  });

  it("o índice parcial de companies tem a cláusula WHERE ativa", async () => {
    const definitions = new Map((await listIndexes()).map((row) => [row.indexname, row.indexdef]));

    expect(definitions.get("companies_municipality_id_ativa_idx")).toMatch(
      /USING btree \(municipality_id\) WHERE ativa$/,
    );
  });

  it("o índice GIST está em localizacao", async () => {
    const definitions = new Map((await listIndexes()).map((row) => [row.indexname, row.indexdef]));

    expect(definitions.get("companies_localizacao_idx")).toMatch(/USING gist \(localizacao\)$/);
  });

  it("nenhum índice é duplicado (mesma tabela, método, colunas e predicado)", async () => {
    const duplicates = await prisma.$queryRaw<{ indexes: string[] }[]>`
      SELECT array_agg(i.indexrelid::regclass::text ORDER BY 1) AS indexes
      FROM pg_index i
      JOIN pg_class c ON c.oid = i.indexrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
      GROUP BY i.indrelid, c.relam, i.indkey::text, i.indclass::text,
               coalesce(pg_get_expr(i.indexprs, i.indrelid), ''),
               coalesce(pg_get_expr(i.indpred, i.indrelid), '')
      HAVING count(*) > 1`;

    expect(duplicates).toEqual([]);
  });

  it("a listagem de ativas por município usa o índice parcial", async () => {
    const indexes = await planIndexes(
      Prisma.sql`
        SELECT id, nome_fantasia FROM companies
        WHERE municipality_id = ${municipalityId}::uuid AND ativa`,
    );

    expect(indexes).toContain("companies_municipality_id_ativa_idx");
  });

  it("a listagem por bairro usa o índice (municipality_id, bairro)", async () => {
    const indexes = await planIndexes(
      Prisma.sql`
        SELECT id, nome_fantasia FROM companies
        WHERE municipality_id = ${municipalityId}::uuid AND bairro = ${"Bairro 10"}`,
    );

    expect(indexes).toContain("companies_municipality_id_bairro_idx");
  });

  it("ST_DWithin usa o índice GIST", async () => {
    const indexes = await planIndexes(
      Prisma.sql`
        SELECT id FROM companies
        WHERE municipality_id = ${municipalityId}::uuid
          AND ST_DWithin(
            localizacao,
            ST_SetSRID(ST_MakePoint(${-37.2}, ${-11.0}), 4326)::geography,
            ${2000}
          )`,
    );

    expect(indexes).toContain("companies_localizacao_idx");
  });
});
