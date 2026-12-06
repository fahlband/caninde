// Adaptador FonteEmpresas das empresas fictícias (HU-02.7, ADR-0005). É a fonte padrão em
// desenvolvimento, nos testes e no staging: não precisa de token nem de cota.
import {
  type EstimativaFonte,
  type FonteEmpresas,
  type LeituraFonte,
  NOMES_FONTE,
  type RegistroFonte,
} from "../fonte/fonte-empresas.js";
import { gerarEmpresasFicticias, type OpcoesEmpresasFicticias } from "./empresas-ficticias.js";

export type OpcoesSeedFonte = Omit<OpcoesEmpresasFicticias, "codigoIbge">;

export class SeedFonte implements FonteEmpresas {
  readonly nome = NOMES_FONTE.SEED;

  constructor(private readonly opcoes: OpcoesSeedFonte) {}

  estimar(_codigoIbge: string): Promise<EstimativaFonte> {
    return Promise.resolve({ total: this.opcoes.quantidade, paginas: 1, consultas: 0 });
  }

  ler(codigoIbge: string): Promise<LeituraFonte> {
    return Promise.resolve({
      total: this.opcoes.quantidade,
      paginas: 1,
      registros: this.registros(codigoIbge),
    });
  }

  private async *registros(codigoIbge: string): AsyncGenerator<RegistroFonte> {
    await Promise.resolve();
    for (const { empresa } of gerarEmpresasFicticias({ ...this.opcoes, codigoIbge })) {
      yield { ok: true, empresa };
    }
  }
}
