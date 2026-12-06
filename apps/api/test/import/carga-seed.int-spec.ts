// HU-02.7: carga das empresas fictícias pela porta FonteEmpresas (ADR-0005).
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "../../src/generated/prisma/client.js";
import { seedPerfisFicticios } from "../../src/modules/companies/companies.seed.js";
import { CargaEmpresasService } from "../../src/modules/import/carga-empresas.service.js";
import type { EmpresaImportada } from "../../src/modules/import/fonte/empresa-importada.js";
import type { FonteEmpresas } from "../../src/modules/import/fonte/fonte-empresas.js";
import { HidratacaoRepository } from "../../src/modules/import/hidratacao.repository.js";
import { gerarEmpresasFicticias } from "../../src/modules/import/seed/empresas-ficticias.js";
import { SeedFonte } from "../../src/modules/import/seed/seed.fonte.js";
import { seedMunicipioPiloto } from "../../src/modules/municipality/municipality.seed.js";
import {
  applyMigrations,
  startPostgisContainer,
  type TestDatabase,
} from "../support/postgres-container.js";

const SAO_CRISTOVAO = "2806701";
const OPCOES = { cidadeNome: "São Cristóvão", uf: "SE", quantidade: 120 };

// Fonte mínima que devolve as empresas dadas, sem coordenadas, e às vezes um erro.
function fonteEmMemoria(empresas: EmpresaImportada[], comErro?: string): FonteEmpresas {
  return {
    nome: "teste",
    estimar: () => Promise.resolve({ total: null, paginas: 1, consultas: 0 }),
    ler: () =>
      Promise.resolve({
        total: null,
        paginas: 1,
        registros: (async function* () {
          await Promise.resolve();
          for (const empresa of empresas) {
            yield { ok: true as const, empresa };
          }
          if (comErro) {
            yield { ok: false as const, cnpj: comErro, motivo: "registro ilegível" };
          }
        })(),
      }),
  };
}

describe("HU-02.7: carga pelo seed fictício", () => {
  let database: TestDatabase;
  let prisma: PrismaClient;
  let carga: CargaEmpresasService;

  beforeAll(async () => {
    database = await startPostgisContainer();
    applyMigrations(database.databaseUrl);
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: database.databaseUrl }),
    });
    carga = new CargaEmpresasService(new HidratacaoRepository(prisma));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await database?.container.stop();
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE companies, sincronizacoes, municipalities CASCADE`;
    await seedMunicipioPiloto(prisma);
  });

  async function carregarSeed() {
    return carga.carregar(new SeedFonte(OPCOES), { codigoIbge: SAO_CRISTOVAO, confirmar: true });
  }

  it("grava as empresas no município-piloto e registra a fonte em sincronizacoes", async () => {
    const relatorio = await carregarSeed();

    expect(relatorio).toMatchObject({ fonte: "seed", totalCnpjs: 120, gravados: 120, erros: 0 });
    const piloto = await prisma.municipality.findUniqueOrThrow({
      where: { codigoIbge: SAO_CRISTOVAO },
    });
    expect(await prisma.company.count({ where: { municipalityId: piloto.id } })).toBe(120);
    const sincronizacao = await prisma.sincronizacao.findFirstOrThrow();
    expect(sincronizacao).toMatchObject({ fonte: "seed", status: "CONCLUIDA", gravados: 120 });
  });

  it("simulação não grava nada e não estima consultas pagas", async () => {
    const relatorio = await carga.carregar(new SeedFonte(OPCOES), {
      codigoIbge: SAO_CRISTOVAO,
      confirmar: false,
    });

    expect(relatorio).toMatchObject({ confirmado: false, totalCnpjs: 120, estimativaConsultas: 0 });
    expect(await prisma.company.count()).toBe(0);
  });

  it("rodar duas vezes não duplica empresas", async () => {
    await carregarSeed();
    await carregarSeed();

    expect(await prisma.company.count()).toBe(120);
    expect(await prisma.sincronizacao.count()).toBe(2);
  });

  it("grava a localização de todas as empresas", async () => {
    await carregarSeed();

    const contagem = await prisma.$queryRaw<{ semLocalizacao: bigint }[]>`
      SELECT count(*) AS "semLocalizacao" FROM companies WHERE localizacao IS NULL`;
    expect(Number(contagem[0]?.semLocalizacao)).toBe(0);
  });

  it("fonte sem coordenadas não apaga a localização gravada", async () => {
    await carregarSeed();
    const [primeira] = [
      ...gerarEmpresasFicticias({ ...OPCOES, codigoIbge: SAO_CRISTOVAO, quantidade: 1 }),
    ];
    const semCoordenadas = { ...primeira!.empresa, localizacao: undefined };

    await carga.carregar(fonteEmMemoria([semCoordenadas]), {
      codigoIbge: SAO_CRISTOVAO,
      confirmar: true,
    });

    const linhas = await prisma.$queryRaw<{ temLocalizacao: boolean }[]>`
      SELECT localizacao IS NOT NULL AS "temLocalizacao" FROM companies
       WHERE cnpj = ${semCoordenadas.company.cnpj}`;
    expect(linhas[0]?.temLocalizacao).toBe(true);
  });

  it("fonte sem total conta os registros lidos e registra os erros de registro", async () => {
    const empresas = [
      ...gerarEmpresasFicticias({ ...OPCOES, codigoIbge: SAO_CRISTOVAO, quantidade: 3 }),
    ];

    const relatorio = await carga.carregar(
      fonteEmMemoria(
        empresas.map((e) => e.empresa),
        "00000000000000",
      ),
      { codigoIbge: SAO_CRISTOVAO, confirmar: true },
    );

    expect(relatorio).toMatchObject({ fonte: "teste", totalCnpjs: 4, gravados: 3, erros: 1 });
    expect(relatorio.cnpjsComErro).toEqual(["00000000000000"]);
  });

  it("cria perfis com e sem opt-in, sem sobrescrever perfil editado", async () => {
    await carregarSeed();
    const empresas = [...gerarEmpresasFicticias({ ...OPCOES, codigoIbge: SAO_CRISTOVAO })];
    const comPerfil = empresas.filter((e) => e.perfil !== null);

    const relatorio = await seedPerfisFicticios(prisma, empresas);

    expect(relatorio.perfis).toBe(comPerfil.length);
    expect(await prisma.companyProfile.count({ where: { optInPublico: true } })).toBe(
      relatorio.comOptIn,
    );
    expect(await prisma.companyProfile.count({ where: { optInPublico: false } })).toBeGreaterThan(
      0,
    );

    const editada = comPerfil[0]!.empresa.company.cnpj;
    await prisma.companyProfile.updateMany({
      where: { company: { cnpj: editada } },
      data: { descricaoCurta: "Editado pela empresa" },
    });
    await carregarSeed();
    await seedPerfisFicticios(prisma, empresas);

    const perfil = await prisma.companyProfile.findFirstOrThrow({
      where: { company: { cnpj: editada } },
    });
    expect(perfil.descricaoCurta).toBe("Editado pela empresa");
  });
});
