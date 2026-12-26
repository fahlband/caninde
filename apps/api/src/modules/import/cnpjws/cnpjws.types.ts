// Formato da consulta por CNPJ da API do cnpj.ws, restrito aos campos que o app usa.
// O restante da resposta, menos `socios`, fica só em `companies.dados_api`. Tipos confirmados pelas
// fixtures em test/fixtures/cnpjws/: `simples.mei` é "Sim" ou "Não" e os ids de CNAE
// são strings de 7 dígitos.

export interface CnpjWsAtividade {
  id: string;
  descricao: string | null;
}

export interface CnpjWsEstabelecimento {
  cnpj: string;
  tipo: string | null;
  nome_fantasia: string | null;
  situacao_cadastral: string | null;
  data_situacao_cadastral: string | null;
  tipo_logradouro: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cep: string | null;
  ddd1: string | null;
  telefone1: string | null;
  ddd2: string | null;
  telefone2: string | null;
  email: string | null;
  atividade_principal: CnpjWsAtividade | null;
  atividades_secundarias: CnpjWsAtividade[] | null;
  cidade: { nome: string | null; ibge_id: number | null } | null;
  estado: { sigla: string | null } | null;
}

export interface CnpjWsResponse {
  razao_social: string | null;
  atualizado_em: string | null;
  qualificacao_do_responsavel: { descricao: string | null } | null;
  simples: { mei: string | null } | null;
  estabelecimento: CnpjWsEstabelecimento;
  // Declarado só para ser descartado pelo mapeador: dados de sócios não são gravados.
  socios?: unknown[];
}
