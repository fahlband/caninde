// Confere cada linha da tabela de mapeamento cnpj.ws → banco da HU-02.2 contra as fixtures.
import { describe, expect, it } from "vitest";
import { mapCnpjWsResponse } from "../../src/modules/import/cnpjws/cnpjws.mapper.js";
import type { CnpjWsResponse } from "../../src/modules/import/cnpjws/cnpjws.types.js";
import { loadCnpjWsFixture } from "../support/cnpjws-fixtures.js";

describe("mapCnpjWsResponse: empresa ativa", () => {
  const raw = loadCnpjWsFixture("ativa");
  const { company, cnaes, codigoIbge } = mapCnpjWsResponse(raw);

  it("mapeia identificação e situação", () => {
    expect(company.cnpj).toBe("67677665000105");
    expect(company.razaoSocial).toBe("EMPRESA ATIVA EXEMPLO LTDA");
    expect(company.nomeFantasia).toBe("ATIVA EXEMPLO");
    expect(company.tipo).toBe("MATRIZ");
    expect(company.situacaoCadastral).toBe("ATIVA");
    expect(company.dataSituacaoCadastral).toEqual(new Date("2026-06-24T00:00:00.000Z"));
    expect(company.ativa).toBe(true);
    expect(company.meiOptante).toBe(false);
  });

  it("mapeia endereço, cidade e estado", () => {
    expect(company.tipoLogradouro).toBe("RUA");
    expect(company.logradouro).toBe("RUA EXEMPLO");
    expect(company.numero).toBe("100");
    expect(company.complemento).toBe(
      "CONJ  909                 ANDAR 09                  COND  UNIVERSE LIFE SQUAREBLOCO COM.",
    );
    expect(company.bairro).toBe("CENTRO");
    expect(company.cep).toBe("80420210");
    expect(codigoIbge).toBe("4106902");
    expect(company.cidadeNome).toBe("Curitiba");
    expect(company.estadoSigla).toBe("PR");
  });

  it("junta DDD e número e descarta telefone preenchido com zeros", () => {
    expect(company.telefone1).toBe("4199990000");
    expect(company.telefone2).toBeNull();
  });

  it("mapeia contato, responsável e datas da fonte", () => {
    expect(company.email).toBe("contato@exemplo.com.br");
    expect(company.responsavelQualificacao).toBe("Sócio-Administrador");
    expect(company.atualizadoEmFonte).toEqual(new Date("2026-11-14T03:00:00.000Z"));
  });

  it("não leva os sócios para dadosApi e mantém o restante da resposta", () => {
    const { socios, ...semSocios } = raw;
    expect(socios).toHaveLength(1);
    expect(company.dadosApi).toEqual(semSocios);
    expect(JSON.stringify(company.dadosApi)).not.toMatch(/FULANO DE TAL|cpf/i);
  });

  it("gera um CNAE principal e as secundárias", () => {
    expect(cnaes[0]).toEqual({
      codigo: "6201501",
      descricao: raw.estabelecimento.atividade_principal?.descricao,
      principal: true,
    });
    const secundarias = raw.estabelecimento.atividades_secundarias ?? [];
    expect(cnaes.slice(1)).toEqual(
      secundarias.map((a) => ({ codigo: a.id, descricao: a.descricao, principal: false })),
    );
  });
});

describe("mapCnpjWsResponse: empresa inativa", () => {
  const { company, cnaes, codigoIbge } = mapCnpjWsResponse(loadCnpjWsFixture("inativa"));

  it("marca situação BAIXADA como não ativa", () => {
    expect(company.cnpj).toBe("43475205000136");
    expect(company.situacaoCadastral).toBe("BAIXADA");
    expect(company.dataSituacaoCadastral).toEqual(new Date("2022-09-06T00:00:00.000Z"));
    expect(company.ativa).toBe(false);
    expect(company.meiOptante).toBe(false);
  });

  it("converte campos nulos e mapeia o município", () => {
    expect(company.complemento).toBeNull();
    expect(company.telefone1).toBe("7999990000");
    expect(company.telefone2).toBeNull();
    expect(codigoIbge).toBe("2800308");
    expect(company.cidadeNome).toBe("Aracaju");
    expect(company.estadoSigla).toBe("SE");
    expect(cnaes.filter((c) => c.principal)).toHaveLength(1);
  });
});

describe("mapCnpjWsResponse: MEI", () => {
  const { company, cnaes, codigoIbge } = mapCnpjWsResponse(loadCnpjWsFixture("mei"));

  it('marca mei_optante quando simples.mei é "Sim"', () => {
    expect(company.cnpj).toBe("60519978000196");
    expect(company.meiOptante).toBe(true);
    expect(company.situacaoCadastral).toBe("ATIVA");
    expect(company.ativa).toBe(true);
  });

  it("mapeia empresa sem nome fantasia nem CNAEs secundários", () => {
    expect(company.razaoSocial).toBe("60.519.978 FULANA DE TAL");
    expect(company.nomeFantasia).toBeNull();
    expect(company.responsavelQualificacao).toBe("Empresário");
    expect(company.telefone1).toBe("7599990000");
    expect(company.cep).toBe("49032490");
    expect(codigoIbge).toBe("2800308");
    expect(cnaes).toEqual([
      {
        codigo: "4781400",
        descricao: "Comércio varejista de artigos do vestuário e acessórios",
        principal: true,
      },
    ]);
  });
});

describe("mapCnpjWsResponse: regras de conversão", () => {
  const base = loadCnpjWsFixture("ativa");
  const withEstabelecimento = (
    patch: Partial<CnpjWsResponse["estabelecimento"]>,
  ): CnpjWsResponse => ({
    ...base,
    estabelecimento: { ...base.estabelecimento, ...patch },
  });

  it("troca string vazia por null", () => {
    const { company } = mapCnpjWsResponse(
      withEstabelecimento({ nome_fantasia: "", email: "  ", cep: "" }),
    );
    expect(company.nomeFantasia).toBeNull();
    expect(company.email).toBeNull();
    expect(company.cep).toBeNull();
  });

  it('marca MEI quando simples.mei é "Sim" e trata simples nulo como não MEI', () => {
    expect(mapCnpjWsResponse({ ...base, simples: { mei: "Sim" } }).company.meiOptante).toBe(true);
    expect(mapCnpjWsResponse({ ...base, simples: null }).company.meiOptante).toBe(false);
  });

  it("rejeita situação cadastral desconhecida", () => {
    expect(() => mapCnpjWsResponse(withEstabelecimento({ situacao_cadastral: "Extinta" }))).toThrow(
      /situacao_cadastral/,
    );
  });

  it("não repete CNAE secundário igual ao principal", () => {
    const principal = base.estabelecimento.atividade_principal!;
    const { cnaes } = mapCnpjWsResponse(
      withEstabelecimento({ atividades_secundarias: [principal] }),
    );
    expect(cnaes).toEqual([
      { codigo: principal.id, descricao: principal.descricao, principal: true },
    ]);
  });
});
