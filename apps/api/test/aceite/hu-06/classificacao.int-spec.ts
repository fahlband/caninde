// HU-06: cada empresa recebe no máximo um segmento, a partir dos CNAEs e da tabela `segments`.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../../../src/app.module.js";
import { PrismaClient } from "../../../src/generated/prisma/client.js";
import { SegmentsRepository } from "../../../src/modules/segments/segments.repository.js";
import { SegmentsService } from "../../../src/modules/segments/segments.service.js";
import {
  applyMigrations,
  startPostgisContainer,
  type TestDatabase,
} from "../../support/postgres-container.js";

const LAVAGEM = "4520005";
const ODONTOLOGIA = "8630504";
const LIMPEZA = "8121400";
const PADARIA = "1091102";
const BARBEARIA = "9602501";

let database: TestDatabase;
let prisma: PrismaClient;
let service: SegmentsService;
let saoCristovao: string;
let aracaju: string;
let sequencia = 0;

beforeAll(async () => {
  database = await startPostgisContainer();
  applyMigrations(database.databaseUrl);
  prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: database.databaseUrl }) });
  service = new SegmentsService(new SegmentsRepository(prisma));
});

afterAll(async () => {
  await prisma?.$disconnect();
  await database?.container.stop();
});

beforeEach(async () => {
  await prisma.company.deleteMany();
  await prisma.municipality.deleteMany();
  await prisma.segment.deleteMany({ where: { slug: { startsWith: "teste-" } } });
  const criar = (codigoIbge: string, nome: string): Promise<{ id: string }> =>
    prisma.municipality.create({ data: { codigoIbge, nome, uf: "SE", licenciado: true } });
  saoCristovao = (await criar("2806701", "São Cristóvão")).id;
  aracaju = (await criar("2800308", "Aracaju")).id;
});

// O primeiro código é o CNAE principal; os demais são secundários.
async function criarEmpresa(
  codigos: string[],
  opcoes: { municipalityId?: string; principal?: string | null } = {},
): Promise<{ id: string; cnpj: string }> {
  sequencia += 1;
  const principal = opcoes.principal === undefined ? codigos[0] : opcoes.principal;
  const cnpj = String(sequencia).padStart(14, "0");
  return prisma.company.create({
    data: {
      cnpj,
      municipalityId: opcoes.municipalityId ?? saoCristovao,
      razaoSocial: `Empresa ${cnpj}`,
      situacaoCadastral: "ATIVA",
      ativa: true,
      dadosApi: {},
      cnaes: {
        create: codigos.map((codigo) => ({
          codigo,
          descricao: `Atividade ${codigo}`,
          principal: codigo === principal,
        })),
      },
    },
    select: { id: true, cnpj: true },
  });
}

async function slugDe(codigos: string[], principal?: string | null): Promise<string | null> {
  const { id } = await criarEmpresa(codigos, { principal });
  return (await service.findSegmentoDaEmpresa(id))?.slug ?? null;
}

describe("Classificação pelo CNAE", () => {
  it.each([
    [LAVAGEM, "lavagem-veiculos"],
    [ODONTOLOGIA, "odontologia"],
    [LIMPEZA, "limpeza-predios-domicilios"],
  ])("CNAE principal %s recebe o segmento %s", async (cnae, slug) => {
    expect(await slugDe([cnae])).toBe(slug);
  });

  it("empresa sem CNAE mapeado, ou sem nenhum CNAE, fica sem segmento", async () => {
    expect(await slugDe([PADARIA, BARBEARIA])).toBeNull();
    expect(await slugDe([])).toBeNull();
  });
});

describe("Desempate", () => {
  it("o CNAE principal vence os secundários, mesmo de segmento com ordem menor", async () => {
    expect(await slugDe([LIMPEZA, LAVAGEM, ODONTOLOGIA])).toBe("limpeza-predios-domicilios");
  });

  it("principal sem segmento: vale o CNAE secundário mapeado", async () => {
    expect(await slugDe([PADARIA, ODONTOLOGIA])).toBe("odontologia");
  });

  it("entre secundários de segmentos diferentes vale a menor ordem, não a de cadastro", async () => {
    expect(await slugDe([PADARIA, LIMPEZA, ODONTOLOGIA])).toBe("odontologia");
    expect(await slugDe([PADARIA, ODONTOLOGIA, LIMPEZA])).toBe("odontologia");
    expect(await slugDe([LIMPEZA, LAVAGEM], null)).toBe("lavagem-veiculos");
  });
});

describe("A tabela segments é a única fonte", () => {
  it("segmento novo na tabela passa a classificar sem mudar código", async () => {
    const { id } = await criarEmpresa([PADARIA]);
    expect(await service.findSegmentoDaEmpresa(id)).toBeNull();

    await prisma.segment.create({
      data: { slug: "teste-padaria", nome: "Padarias (teste)", cnaes: [PADARIA], ordem: 90 },
    });

    expect(await service.findSegmentoDaEmpresa(id)).toMatchObject({
      slug: "teste-padaria",
      nome: "Padarias (teste)",
    });
  });

  it("CNAE em dois segmentos dá um resultado só, o de menor ordem", async () => {
    await prisma.segment.create({
      data: { slug: "teste-dentista", nome: "Dentistas (teste)", cnaes: [ODONTOLOGIA], ordem: 0 },
    });

    expect(await slugDe([ODONTOLOGIA])).toBe("teste-dentista");
    const relatorio = await service.relatorio(saoCristovao);
    expect(relatorio).toMatchObject({ total: 1, semSegmento: 0 });
  });

  it("mudança nos CNAEs da empresa muda o segmento", async () => {
    const { id } = await criarEmpresa([LAVAGEM]);

    await prisma.companyCnae.deleteMany({ where: { companyId: id } });
    await prisma.companyCnae.create({
      data: { companyId: id, codigo: LIMPEZA, principal: true },
    });

    expect(await service.findSegmentoDaEmpresa(id)).toMatchObject({
      slug: "limpeza-predios-domicilios",
    });
  });

  it("nenhum código CNAE dos segmentos aparece no código, fora do seed fictício", () => {
    const raiz = resolve(process.cwd(), "src");
    const comCodigo = readdirSync(raiz, { recursive: true, encoding: "utf8" })
      .filter((arq) => arq.endsWith(".ts") && !/^(generated|modules\/import\/seed)\//.test(arq))
      .filter((arq) =>
        [LAVAGEM, ODONTOLOGIA, LIMPEZA].some((c) =>
          readFileSync(join(raiz, arq), "utf8").includes(c),
        ),
      );

    expect(comCodigo).toEqual([]);
  });
});

describe("Relatório de empresas sem segmento", () => {
  it("conta o total e as sem segmento, agrupadas pelo CNAE principal, da maior para a menor", async () => {
    await criarEmpresa([LAVAGEM]);
    const barbearia = await criarEmpresa([BARBEARIA]);
    const padaria1 = await criarEmpresa([PADARIA]);
    const padaria2 = await criarEmpresa([PADARIA, BARBEARIA]);
    const semCnae = await criarEmpresa([]);

    const relatorio = await service.relatorio(saoCristovao);

    expect(relatorio).toMatchObject({ total: 5, semSegmento: 4 });
    expect(relatorio.porCnae[0]).toEqual({
      codigo: PADARIA,
      descricao: `Atividade ${PADARIA}`,
      empresas: 2,
    });
    expect(relatorio.porCnae).toHaveLength(3);
    expect(relatorio.porCnae).toContainEqual({ codigo: null, descricao: null, empresas: 1 });
    expect([...relatorio.cnpjs].sort()).toEqual(
      [barbearia, padaria1, padaria2, semCnae].map(({ cnpj }) => cnpj).sort(),
    );
  });

  it("não inclui empresas de outro município", async () => {
    await criarEmpresa([PADARIA], { municipalityId: aracaju });

    expect(await service.relatorio(saoCristovao)).toEqual({
      total: 0,
      semSegmento: 0,
      porCnae: [],
      cnpjs: [],
    });
  });
});

describe("Ligação ao app", () => {
  it("SegmentsService é entregue pelo AppModule", async () => {
    process.env.DATABASE_URL = database.databaseUrl;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();

    expect(moduleRef.get(SegmentsService, { strict: false })).toBeInstanceOf(SegmentsService);
    await moduleRef.close();
  });

  it("o comando relatorio-segmentos imprime o relatório e recusa município desconhecido", async () => {
    const { cnpj } = await criarEmpresa([PADARIA]);
    const rodar = (codigoIbge: string): string =>
      execFileSync(
        resolve(process.cwd(), "node_modules/.bin/tsx"),
        ["src/cli/relatorio-segmentos.ts", "--codigo-ibge", codigoIbge],
        {
          env: { ...process.env, DATABASE_URL: database.databaseUrl },
          encoding: "utf8",
          stdio: "pipe",
        },
      );

    const saida = rodar("2806701");

    expect(saida).toContain(PADARIA);
    expect(saida).toContain(cnpj);
    expect(() => rodar("9999999")).toThrow(/não cadastrado/);
  });
});
