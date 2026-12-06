// HU-02.7: gerador de empresas fictícias e argumentos do `db:seed`.
import { describe, expect, it } from "vitest";
import { ValidationError } from "../../src/common/errors/index.js";
import {
  type EmpresaFicticia,
  gerarCnpj,
  gerarEmpresasFicticias,
} from "../../src/modules/import/seed/empresas-ficticias.js";
import { assertSeedPermitido, parseSeedArgs } from "../../src/modules/import/seed/seed.args.js";

const OPCOES = { codigoIbge: "2806701", cidadeNome: "São Cristóvão", uf: "SE", quantidade: 300 };
const SEGMENTOS = ["4520005", "8630504", "8121400"];

function gerar(quantidade = OPCOES.quantidade): EmpresaFicticia[] {
  return [...gerarEmpresasFicticias({ ...OPCOES, quantidade })];
}

function principal(item: EmpresaFicticia): string | undefined {
  return item.empresa.cnaes.find((c) => c.principal)?.codigo;
}

describe("gerarCnpj", () => {
  it("calcula os dígitos verificadores de um CNPJ conhecido", () => {
    expect(gerarCnpj(11_222_333)).toBe("11222333000181");
  });
});

describe("gerarEmpresasFicticias", () => {
  it("é determinístico: a mesma semente gera os mesmos dados", () => {
    expect(gerar(50)).toEqual(gerar(50));
  });

  it("gera CNPJs únicos de 14 dígitos", () => {
    const cnpjs = gerar().map((e) => e.empresa.company.cnpj);
    expect(new Set(cnpjs).size).toBe(cnpjs.length);
    expect(cnpjs.every((c) => /^\d{14}$/.test(c))).toBe(true);
  });

  it("cobre os 3 segmentos, CNAEs fora deles, as 5 situações, MEI e vários bairros", () => {
    const empresas = gerar();
    const principais = new Set(empresas.map(principal));
    for (const codigo of SEGMENTOS) {
      expect(principais).toContain(codigo);
    }
    expect([...principais].some((c) => c && !SEGMENTOS.includes(c))).toBe(true);
    expect(new Set(empresas.map((e) => e.empresa.company.situacaoCadastral)).size).toBe(5);
    expect(new Set(empresas.map((e) => e.empresa.company.meiOptante))).toEqual(
      new Set([true, false]),
    );
    expect(new Set(empresas.map((e) => e.empresa.company.bairro)).size).toBeGreaterThan(3);
  });

  it("ativa só para a situação ATIVA", () => {
    for (const { empresa } of gerar()) {
      expect(empresa.company.ativa).toBe(empresa.company.situacaoCadastral === "ATIVA");
    }
  });

  it("todas têm coordenadas perto de São Cristóvão e o código IBGE pedido", () => {
    for (const { empresa } of gerar()) {
      expect(empresa.codigoIbge).toBe("2806701");
      expect(empresa.localizacao?.latitude).toBeGreaterThan(-11.1);
      expect(empresa.localizacao?.latitude).toBeLessThan(-10.85);
      expect(empresa.localizacao?.longitude).toBeGreaterThan(-37.3);
      expect(empresa.localizacao?.longitude).toBeLessThan(-37.0);
    }
  });

  it("perfis só para ativas dos segmentos, com e sem opt-in", () => {
    const comPerfil = gerar().filter((e) => e.perfil !== null);
    expect(comPerfil.length).toBeGreaterThan(0);
    for (const item of comPerfil) {
      expect(item.empresa.company.ativa).toBe(true);
      expect(SEGMENTOS).toContain(principal(item));
    }
    expect(new Set(comPerfil.map((e) => e.perfil?.optInPublico))).toEqual(new Set([true, false]));
  });

  it("não traz dado pessoal real: e-mail em example.com e registro marcado como fictício", () => {
    for (const { empresa } of gerar()) {
      expect(empresa.company.email).toMatch(/@example\.com$/);
      expect(empresa.company.dadosApi).toMatchObject({ origem: "seed", ficticio: true });
    }
  });
});

describe("parseSeedArgs", () => {
  it("usa 300 empresas por padrão", () => {
    expect(parseSeedArgs([])).toEqual({ quantidade: 300, semEmpresas: false });
  });

  it("aceita --quantidade e --sem-empresas, com o separador do pnpm", () => {
    expect(parseSeedArgs(["--", "--quantidade", "20", "--sem-empresas"])).toEqual({
      quantidade: 20,
      semEmpresas: true,
    });
  });

  it.each([["--quantidade", "0"], ["--quantidade", "abc"], ["--outra"]])(
    "recusa argumentos inválidos: %s %s",
    (...args) => {
      expect(() => parseSeedArgs(args)).toThrow(ValidationError);
    },
  );
});

describe("assertSeedPermitido", () => {
  it("recusa produção por SENTRY_ENVIRONMENT ou NODE_ENV", () => {
    expect(() => assertSeedPermitido({ NODE_ENV: "production" })).toThrow(ValidationError);
    expect(() => assertSeedPermitido({ SENTRY_ENVIRONMENT: "production" })).toThrow(
      ValidationError,
    );
  });

  it("permite staging mesmo com NODE_ENV=production", () => {
    expect(() =>
      assertSeedPermitido({ SENTRY_ENVIRONMENT: "staging", NODE_ENV: "production" }),
    ).not.toThrow();
  });
});
