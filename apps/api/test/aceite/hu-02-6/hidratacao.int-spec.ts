// HU-02.6: hidratação e seed do município-piloto num PostgreSQL real (Testcontainers).
// O cliente do cnpj.ws é simulado e devolve as fixtures de #8 (test/fixtures/cnpjws/).
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError, NotFoundError } from "../../../src/common/errors/index.js";
import { PrismaClient } from "../../../src/generated/prisma/client.js";
import {
  CnpjWsAuthError,
  type CnpjWsClient,
  CnpjWsNotFoundError,
} from "../../../src/modules/import/cnpjws/cnpjws.client.js";
import type { CnpjWsResponse } from "../../../src/modules/import/cnpjws/cnpjws.types.js";
import { HidratacaoRepository } from "../../../src/modules/import/hidratacao.repository.js";
import { HidratacaoService } from "../../../src/modules/import/hidratacao.service.js";
import { seedMunicipioPiloto } from "../../../src/modules/municipality/municipality.seed.js";
import { loadCnpjWsFixture } from "../../support/cnpjws-fixtures.js";
import {
  applyMigrations,
  startPostgisContainer,
  type TestDatabase,
} from "../../support/postgres-container.js";

// Fixtures: ativa é de Curitiba (4106902, não cadastrado); inativa e mei são de Aracaju.
const ARACAJU = "2800308";
const ITABAIANA = "2803609";
const SAO_CRISTOVAO = "2806701";
const CNPJ_ATIVA = "67677665000105";
const CNPJ_INATIVA = "43475205000136";
const CNPJ_MEI = "60519978000196";

type Respostas = Record<string, CnpjWsResponse | Error>;

function respostasPadrao(): Respostas {
  return {
    [CNPJ_ATIVA]: loadCnpjWsFixture("ativa"),
    [CNPJ_INATIVA]: loadCnpjWsFixture("inativa"),
    [CNPJ_MEI]: loadCnpjWsFixture("mei"),
  };
}

function fakeClient(respostas: Respostas) {
  const fake = {
    listarCnpjs: vi.fn(async (_codigoIbge: string) => {
      await Promise.resolve();
      return { cnpjs: Object.keys(respostas), paginas: 1 };
    }),
    consultarCnpj: vi.fn(async (cnpj: string) => {
      await Promise.resolve();
      const resposta = respostas[cnpj];
      if (resposta === undefined || resposta instanceof Error) {
        throw resposta ?? new Error(`CNPJ sem resposta simulada: ${cnpj}`);
      }
      return resposta;
    }),
  };
  return { fake, client: fake as unknown as CnpjWsClient };
}

describe("HU-02.6", () => {
  let database: TestDatabase;
  let prisma: PrismaClient;
  let arquivoErros: string;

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

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE companies, sincronizacoes, municipalities CASCADE`;
    await prisma.municipality.createMany({
      data: [
        { codigoIbge: ARACAJU, nome: "Aracaju", uf: "SE", licenciado: true },
        { codigoIbge: ITABAIANA, nome: "Itabaiana", uf: "SE", licenciado: false },
      ],
    });
    arquivoErros = join(mkdtempSync(join(tmpdir(), "hidratacao-")), "erros.txt");
  });

  function servico(respostas: Respostas = respostasPadrao()) {
    const { fake, client } = fakeClient(respostas);
    const service = new HidratacaoService(new HidratacaoRepository(prisma), client);
    return { fake, service };
  }

  describe("seed do município-piloto", () => {
    it("cria São Cristóvão/SE com licenciado = true", async () => {
      await seedMunicipioPiloto(prisma);

      const piloto = await prisma.municipality.findUniqueOrThrow({
        where: { codigoIbge: SAO_CRISTOVAO },
      });
      expect(piloto).toMatchObject({ nome: "São Cristóvão", uf: "SE", licenciado: true });
    });

    it("faz upsert por codigo_ibge: rodar duas vezes deixa uma linha", async () => {
      await seedMunicipioPiloto(prisma);
      await seedMunicipioPiloto(prisma);

      expect(await prisma.municipality.count({ where: { codigoIbge: SAO_CRISTOVAO } })).toBe(1);
    });

    it("marca como licenciado um município-piloto que já existia sem licença", async () => {
      await prisma.municipality.create({
        data: { codigoIbge: SAO_CRISTOVAO, nome: "São Cristóvão", uf: "SE", licenciado: false },
      });

      await seedMunicipioPiloto(prisma);

      const piloto = await prisma.municipality.findUniqueOrThrow({
        where: { codigoIbge: SAO_CRISTOVAO },
      });
      expect(piloto.licenciado).toBe(true);
    });
  });

  describe("sem --confirmar: só lista e estima", () => {
    it("não consulta empresas e mostra a estimativa de chamadas", async () => {
      const { fake, service } = servico();

      const relatorio = await service.hidratar({ codigoIbge: ARACAJU, confirmar: false });

      expect(fake.listarCnpjs).toHaveBeenCalledWith(ARACAJU);
      expect(fake.consultarCnpj).not.toHaveBeenCalled();
      expect(relatorio).toMatchObject({ confirmado: false, totalCnpjs: 3, estimativaConsultas: 3 });
    });

    it("não grava empresas nem sincronização", async () => {
      const { service } = servico();

      await service.hidratar({ codigoIbge: ARACAJU, confirmar: false });

      expect(await prisma.company.count()).toBe(0);
      expect(await prisma.sincronizacao.count()).toBe(0);
    });
  });

  describe("só roda para município licenciado", () => {
    it("recusa município com licenciado = false com ForbiddenError, sem chamar a API", async () => {
      const { fake, service } = servico();

      await expect(
        service.hidratar({ codigoIbge: ITABAIANA, confirmar: true }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(fake.listarCnpjs).not.toHaveBeenCalled();
    });

    it("recusa também a simulação (sem --confirmar) de município não licenciado", async () => {
      const { fake, service } = servico();

      await expect(
        service.hidratar({ codigoIbge: ITABAIANA, confirmar: false }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(fake.listarCnpjs).not.toHaveBeenCalled();
    });

    it("recusa município não cadastrado com NotFoundError", async () => {
      const { fake, service } = servico();

      await expect(
        service.hidratar({ codigoIbge: "9999999", confirmar: true }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(fake.listarCnpjs).not.toHaveBeenCalled();
    });
  });

  describe("com --confirmar: grava as empresas", () => {
    it("grava as três fixtures com o mapeador de #8 e vincula o município pelo código IBGE", async () => {
      const { service } = servico();

      await service.hidratar({ codigoIbge: ARACAJU, confirmar: true, arquivoErros });

      const aracaju = await prisma.municipality.findUniqueOrThrow({
        where: { codigoIbge: ARACAJU },
      });
      const empresas = await prisma.company.findMany({ orderBy: { cnpj: "asc" } });
      expect(empresas.map((e) => [e.cnpj, e.municipalityId])).toEqual([
        [CNPJ_INATIVA, aracaju.id],
        [CNPJ_MEI, aracaju.id],
        [CNPJ_ATIVA, null],
      ]);
      const mei = empresas.find((e) => e.cnpj === CNPJ_MEI);
      expect(mei).toMatchObject({ meiOptante: true, ativa: true, situacaoCadastral: "ATIVA" });
      expect(mei?.sincronizadoEm).toBeInstanceOf(Date);
    });

    it("grava os CNAEs de cada empresa", async () => {
      const { service } = servico();

      await service.hidratar({ codigoIbge: ARACAJU, confirmar: true, arquivoErros });

      const cnaesMei = await prisma.companyCnae.findMany({
        where: { company: { cnpj: CNPJ_MEI } },
      });
      expect(cnaesMei).toEqual([expect.objectContaining({ codigo: "4781400", principal: true })]);
    });

    it("relata total, gravados, erros e sem município", async () => {
      const { service } = servico();

      const relatorio = await service.hidratar({
        codigoIbge: ARACAJU,
        confirmar: true,
        arquivoErros,
      });

      expect(relatorio).toMatchObject({
        confirmado: true,
        totalCnpjs: 3,
        gravados: 3,
        erros: 0,
        semMunicipio: 1,
        cnpjsComErro: [],
      });
    });

    it("registra a execução em sincronizacoes como CARGA_INICIAL concluída", async () => {
      const { service } = servico();

      const relatorio = await service.hidratar({
        codigoIbge: ARACAJU,
        confirmar: true,
        arquivoErros,
      });

      const sincronizacao = await prisma.sincronizacao.findUniqueOrThrow({
        where: { id: relatorio.sincronizacaoId ?? "" },
        include: { municipality: true },
      });
      expect(sincronizacao).toMatchObject({
        tipo: "CARGA_INICIAL",
        status: "CONCLUIDA",
        totalCnpjs: 3,
        gravados: 3,
        erros: 0,
      });
      expect(sincronizacao.municipality.codigoIbge).toBe(ARACAJU);
      expect(sincronizacao.concluidoEm).toBeInstanceOf(Date);
    });
  });

  describe("404 em uma empresa: registra o erro e segue", () => {
    it("grava as outras, conta o erro e escreve o CNPJ no arquivo de erros", async () => {
      const { service } = servico({
        ...respostasPadrao(),
        [CNPJ_INATIVA]: new CnpjWsNotFoundError(CNPJ_INATIVA),
      });

      const relatorio = await service.hidratar({
        codigoIbge: ARACAJU,
        confirmar: true,
        arquivoErros,
      });

      expect(relatorio).toMatchObject({ totalCnpjs: 3, gravados: 2, erros: 1 });
      expect(relatorio.cnpjsComErro).toEqual([CNPJ_INATIVA]);
      expect(await prisma.company.count()).toBe(2);
      expect(readFileSync(arquivoErros, "utf8")).toContain(CNPJ_INATIVA);
      const sincronizacao = await prisma.sincronizacao.findFirstOrThrow();
      expect(sincronizacao).toMatchObject({ status: "CONCLUIDA", gravados: 2, erros: 1 });
    });
  });

  describe("401/403 abortam a hidratação", () => {
    it("relança CnpjWsAuthError, para de consultar e marca a sincronização como FALHOU", async () => {
      const { fake, service } = servico({
        [CNPJ_INATIVA]: loadCnpjWsFixture("inativa"),
        [CNPJ_MEI]: new CnpjWsAuthError(401),
        [CNPJ_ATIVA]: loadCnpjWsFixture("ativa"),
      });

      await expect(
        service.hidratar({ codigoIbge: ARACAJU, confirmar: true, arquivoErros }),
      ).rejects.toBeInstanceOf(CnpjWsAuthError);

      expect(fake.consultarCnpj).toHaveBeenCalledTimes(2);
      const sincronizacao = await prisma.sincronizacao.findFirstOrThrow();
      expect(sincronizacao.status).toBe("FALHOU");
    });
  });

  describe("idempotência: rodar duas vezes", () => {
    it("deixa o mesmo número de empresas e CNAEs e cria uma nova linha em sincronizacoes", async () => {
      await servico().service.hidratar({ codigoIbge: ARACAJU, confirmar: true, arquivoErros });
      const empresas = await prisma.company.count();
      const cnaes = await prisma.companyCnae.count();

      await servico().service.hidratar({ codigoIbge: ARACAJU, confirmar: true, arquivoErros });

      expect(await prisma.company.count()).toBe(empresas);
      expect(await prisma.companyCnae.count()).toBe(cnaes);
      expect(await prisma.sincronizacao.count()).toBe(2);
    });

    it("a segunda execução atualiza os dados e remove CNAEs que saíram da resposta", async () => {
      await servico().service.hidratar({ codigoIbge: ARACAJU, confirmar: true, arquivoErros });

      const inativa = loadCnpjWsFixture("inativa");
      const alterada: CnpjWsResponse = {
        ...inativa,
        estabelecimento: {
          ...inativa.estabelecimento,
          nome_fantasia: "NOVO NOME",
          atividades_secundarias: [],
        },
      };
      await servico({ ...respostasPadrao(), [CNPJ_INATIVA]: alterada }).service.hidratar({
        codigoIbge: ARACAJU,
        confirmar: true,
        arquivoErros,
      });

      const empresa = await prisma.company.findUniqueOrThrow({
        where: { cnpj: CNPJ_INATIVA },
        include: { cnaes: true },
      });
      expect(empresa.nomeFantasia).toBe("NOVO NOME");
      expect(empresa.cnaes).toEqual([expect.objectContaining({ principal: true })]);
    });

    it("não altera o perfil editado pela empresa (company_profiles)", async () => {
      await servico().service.hidratar({ codigoIbge: ARACAJU, confirmar: true, arquivoErros });
      const empresa = await prisma.company.findUniqueOrThrow({ where: { cnpj: CNPJ_MEI } });
      await prisma.companyProfile.create({
        data: { companyId: empresa.id, descricaoCurta: "Moda praia" },
      });

      await servico().service.hidratar({ codigoIbge: ARACAJU, confirmar: true, arquivoErros });

      const perfil = await prisma.companyProfile.findUniqueOrThrow({
        where: { companyId: empresa.id },
      });
      expect(perfil.descricaoCurta).toBe("Moda praia");
    });
  });
});
