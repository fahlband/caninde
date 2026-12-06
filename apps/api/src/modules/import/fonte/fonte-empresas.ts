// Porta de entrada dos dados de empresas (ADR-0005). Cada fonte (seed fictício, cnpj.ws,
// arquivo da prefeitura, ferramenta de big data) é um adaptador desta interface, e a
// carga (CargaEmpresasService) depende só dela.
import type { EmpresaImportada } from "./empresa-importada.js";

// Nomes gravados em `sincronizacoes.fonte`.
export const NOMES_FONTE = { SEED: "seed", CNPJWS: "cnpjws" } as const;

export interface EstimativaFonte {
  // CNPJs que a carga leria. Nulo quando a fonte não sabe sem ler tudo.
  total: number | null;
  paginas: number;
  // Chamadas pagas ou sujeitas a cota que a carga faria. Zero para fontes locais.
  consultas: number;
}

// Um item da leitura: a empresa convertida ou o erro daquele registro. Erro de um
// registro não interrompe a carga; erro fatal (credencial, cota, fonte ilegível) é
// lançado pelo iterador e aborta a carga.
export type RegistroFonte =
  { ok: true; empresa: EmpresaImportada } | { ok: false; cnpj: string; motivo: string };

export interface LeituraFonte {
  total: number | null;
  paginas: number;
  // Em streaming: a fonte nunca deve carregar tudo na memória.
  registros: AsyncIterable<RegistroFonte>;
}

export interface FonteEmpresas {
  readonly nome: string;
  // Usada na simulação (sem --confirmar). Não grava nada.
  estimar(codigoIbge: string): Promise<EstimativaFonte>;
  ler(codigoIbge: string): Promise<LeituraFonte>;
}
