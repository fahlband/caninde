// Converte a resposta do cnpj.ws nas linhas de `companies` e `company_cnaes` (HU-02.2).
// Regras: string vazia vira null, datas no formato YYYY-MM-DD, timestamps ISO 8601.
// O `municipality_id` é resolvido depois, pelo `codigoIbge`, em `municipalities`.
import type { Prisma } from "../../../generated/prisma/client.js";
import type { CnpjWsAtividade, CnpjWsResponse } from "./cnpjws.types.js";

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
  // Resposta completa, gravada como jsonb.
  dadosApi: Prisma.InputJsonObject;
}

export interface MappedCompany {
  company: CompanyData;
  cnaes: CompanyCnaeData[];
  // Código IBGE do município do estabelecimento, para buscar em `municipalities`.
  codigoIbge: string | null;
}

export function mapCnpjWsResponse(response: CnpjWsResponse): MappedCompany {
  const e = response.estabelecimento;
  const situacaoCadastral = toEnum(
    e.situacao_cadastral,
    SITUACOES_CADASTRAIS,
    "situacao_cadastral",
  );

  return {
    company: {
      cnpj: requireDigits(e.cnpj, 14, "cnpj"),
      razaoSocial: text(response.razao_social),
      nomeFantasia: text(e.nome_fantasia),
      tipo: toEnum(e.tipo, TIPOS_ESTABELECIMENTO, "tipo"),
      situacaoCadastral,
      dataSituacaoCadastral: date(e.data_situacao_cadastral),
      ativa: situacaoCadastral === "ATIVA",
      meiOptante: text(response.simples?.mei)?.toUpperCase() === "SIM",
      tipoLogradouro: text(e.tipo_logradouro),
      logradouro: text(e.logradouro),
      numero: text(e.numero),
      complemento: text(e.complemento),
      bairro: text(e.bairro),
      cep: digitsOrNull(e.cep),
      cidadeNome: text(e.cidade?.nome),
      estadoSigla: text(e.estado?.sigla),
      telefone1: phone(e.ddd1, e.telefone1),
      telefone2: phone(e.ddd2, e.telefone2),
      email: text(e.email),
      responsavelQualificacao: text(response.qualificacao_do_responsavel?.descricao),
      atualizadoEmFonte: timestamp(response.atualizado_em),
      dadosApi: response as unknown as Prisma.InputJsonObject,
    },
    cnaes: cnaes(e.atividade_principal, e.atividades_secundarias),
    codigoIbge: e.cidade?.ibge_id == null ? null : String(e.cidade.ibge_id),
  };
}

// Remove espaços nas pontas (a API devolve, por exemplo, "Diretor ") e troca vazio por null.
function text(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function digitsOrNull(value: string | null | undefined): string | null {
  const digits = value?.replace(/\D/g, "");
  return digits ? digits : null;
}

function requireDigits(value: string, length: number, field: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== length) {
    throw new Error(`cnpj.ws: ${field} inválido: "${value}"`);
  }
  return digits;
}

// DDD + número, só dígitos. A API preenche com zeros quando não há telefone.
function phone(ddd: string | null, numero: string | null): string | null {
  const digitsNumero = digitsOrNull(numero);
  if (!digitsNumero || /^0+$/.test(digitsNumero)) {
    return null;
  }
  return `${digitsOrNull(ddd) ?? ""}${digitsNumero}`;
}

// A API devolve "Ativa", "Matriz" etc.; o banco guarda em maiúsculas.
function toEnum<T extends string>(
  value: string | null,
  allowed: readonly T[],
  field: string,
): T | null {
  const normalized = text(value)?.toUpperCase();
  if (normalized == null) {
    return null;
  }
  if (!(allowed as readonly string[]).includes(normalized)) {
    throw new Error(`cnpj.ws: ${field} desconhecido: "${value}"`);
  }
  return normalized as T;
}

function date(value: string | null): Date | null {
  const normalized = text(value);
  if (normalized == null) {
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw new Error(`cnpj.ws: data fora do formato YYYY-MM-DD: "${value}"`);
  }
  return new Date(`${normalized}T00:00:00.000Z`);
}

function timestamp(value: string | null): Date | null {
  const normalized = text(value);
  if (normalized == null) {
    return null;
  }
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`cnpj.ws: timestamp inválido: "${value}"`);
  }
  return parsed;
}

// Um registro por código. Se a secundária repetir a principal, vale a principal.
function cnaes(
  principal: CnpjWsAtividade | null,
  secundarias: CnpjWsAtividade[] | null,
): CompanyCnaeData[] {
  const byCodigo = new Map<string, CompanyCnaeData>();
  const add = (atividade: CnpjWsAtividade, isPrincipal: boolean): void => {
    const codigo = digitsOrNull(atividade.id);
    if (codigo == null || byCodigo.has(codigo)) {
      return;
    }
    byCodigo.set(codigo, { codigo, descricao: text(atividade.descricao), principal: isPrincipal });
  };

  if (principal) {
    add(principal, true);
  }
  for (const atividade of secundarias ?? []) {
    add(atividade, false);
  }
  return [...byCodigo.values()];
}
