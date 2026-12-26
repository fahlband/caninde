// Formato canônico de uma empresa vinda de qualquer fonte (ADR-0005). Cada adaptador de
// FonteEmpresas converte o próprio formato para este, e a carga só conhece este formato.
// Os campos seguem as linhas de `companies` e `company_cnaes` (HU-02.2).
import type { Prisma } from "../../../generated/prisma/client.js";

export const SITUACOES_CADASTRAIS = ["ATIVA", "SUSPENSA", "INAPTA", "BAIXADA", "NULA"] as const;
export type SituacaoCadastral = (typeof SITUACOES_CADASTRAIS)[number];

export const TIPOS_ESTABELECIMENTO = ["MATRIZ", "FILIAL"] as const;
export type TipoEstabelecimento = (typeof TIPOS_ESTABELECIMENTO)[number];

export interface CompanyCnaeData {
  codigo: string;
  descricao: string | null;
  principal: boolean;
}

export interface CompanyData {
  cnpj: string;
  razaoSocial: string | null;
  nomeFantasia: string | null;
  tipo: TipoEstabelecimento | null;
  situacaoCadastral: SituacaoCadastral | null;
  dataSituacaoCadastral: Date | null;
  ativa: boolean;
  meiOptante: boolean;
  tipoLogradouro: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cep: string | null;
  cidadeNome: string | null;
  estadoSigla: string | null;
  telefone1: string | null;
  telefone2: string | null;
  email: string | null;
  responsavelQualificacao: string | null;
  atualizadoEmFonte: Date | null;
  // Registro bruto da fonte, gravado como jsonb em `dados_api` para reprocessar sem
  // nova leitura. O adaptador remove antes os dados de sócios (HU-04, LGPD).
  dadosApi: Prisma.InputJsonObject;
}

export interface Coordenadas {
  latitude: number;
  longitude: number;
}

export interface EmpresaImportada {
  company: CompanyData;
  cnaes: CompanyCnaeData[];
  // Código IBGE do município do estabelecimento, para buscar em `municipalities`.
  codigoIbge: string | null;
  // Só quando a fonte já traz coordenadas. Sem valor, a carga mantém a localização
  // gravada (por exemplo, pela geocodificação da HU-14).
  localizacao?: Coordenadas;
}
