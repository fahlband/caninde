// Gerador de empresas fictícias para desenvolvimento, testes e staging (HU-02.7, ADR-0005).
// Determinístico: a mesma semente gera sempre os mesmos CNPJs e dados, então rodar o seed
// de novo atualiza as mesmas linhas. Nenhum dado pessoal real: sem sócios, e-mails em
// example.com, telefones fictícios e registro bruto marcado com `ficticio: true`.
// Bairros e coordenadas são aproximados; servem para a busca e o mapa, não para navegação.
import { NOMES_FONTE } from "../fonte/fonte-empresas.js";
import type {
  CompanyCnaeData,
  Coordenadas,
  EmpresaImportada,
  SituacaoCadastral,
} from "../fonte/empresa-importada.js";

export const SEMENTE_PADRAO = 2806701;

export interface OpcoesEmpresasFicticias {
  codigoIbge: string;
  cidadeNome: string;
  uf: string;
  quantidade: number;
  semente?: number;
}

export interface PerfilFicticio {
  descricaoCurta: string;
  whatsapp: string | null;
  horarios: Record<string, string[]>;
  optInPublico: boolean;
}

export interface EmpresaFicticia {
  empresa: EmpresaImportada;
  // Nulo para empresas que ainda não reivindicaram o perfil.
  perfil: PerfilFicticio | null;
}

interface Atividade {
  codigo: string;
  descricao: string;
}

interface Ramo {
  principal: Atividade;
  secundarias: Atividade[];
  nomes: string[];
  descricao: string;
  // Só os ramos dos segmentos do MVP recebem perfil (HU-02.3).
  segmento: boolean;
}

// Os 3 segmentos da migração 20261205010100_segmentos_mvp e ramos fora deles, para
// testar a classificação (HU-06) e a busca sem resultado.
const RAMOS: Ramo[] = [
  {
    principal: {
      codigo: "4520005",
      descricao: "Serviços de lavagem, lubrificação e polimento de veículos automotores",
    },
    secundarias: [
      {
        codigo: "4530703",
        descricao: "Comércio a varejo de peças e acessórios novos para veículos automotores",
      },
    ],
    nomes: ["Lava-Jato", "Auto Brilho", "Estética Automotiva", "Lava Car"],
    descricao: "Lavagem completa, polimento e higienização interna.",
    segmento: true,
  },
  {
    principal: { codigo: "8630504", descricao: "Atividade odontológica" },
    secundarias: [
      { codigo: "8630503", descricao: "Atividade médica ambulatorial restrita a consultas" },
    ],
    nomes: ["Clínica Odontológica", "Consultório Sorriso", "OdontoVida", "Dentista"],
    descricao: "Limpeza, restauração, canal e clareamento.",
    segmento: true,
  },
  {
    principal: { codigo: "8121400", descricao: "Limpeza em prédios e em domicílios" },
    secundarias: [
      { codigo: "8129000", descricao: "Atividades de limpeza não especificadas anteriormente" },
    ],
    nomes: ["Limpeza", "Brilho Lar", "Casa Limpa", "Faxina"],
    descricao: "Faxina residencial, pós-obra e condomínios.",
    segmento: true,
  },
  {
    principal: { codigo: "5611201", descricao: "Restaurantes e similares" },
    // Secundária de um segmento: a classificação deve preferir o CNAE principal.
    secundarias: [{ codigo: "8121400", descricao: "Limpeza em prédios e em domicílios" }],
    nomes: ["Restaurante", "Cantina", "Sabor"],
    descricao: "",
    segmento: false,
  },
  {
    principal: {
      codigo: "4781400",
      descricao: "Comércio varejista de artigos do vestuário e acessórios",
    },
    secundarias: [],
    nomes: ["Loja", "Moda", "Boutique"],
    descricao: "",
    segmento: false,
  },
  {
    principal: { codigo: "9602501", descricao: "Cabeleireiros, manicure e pedicure" },
    secundarias: [],
    nomes: ["Salão", "Studio Beleza", "Espaço"],
    descricao: "",
    segmento: false,
  },
];

const COMPLEMENTOS_NOME = [
  "São Cristóvão",
  "Rosa Elze",
  "do Rio",
  "Paraíso",
  "Estrela",
  "Boa Vista",
  "Primavera",
  "Sol Nascente",
  "Central",
  "Vitória",
  "Nova Era",
  "Santa Luzia",
];

const PRENOMES = [
  "Ana",
  "Bruno",
  "Carla",
  "Diego",
  "Elisa",
  "Fábio",
  "Gabriela",
  "Hugo",
  "Iara",
  "João",
];
const SOBRENOMES = [
  "Almeida",
  "Barbosa",
  "Cardoso",
  "Dias",
  "Esteves",
  "Farias",
  "Gomes",
  "Henriques",
];

const BAIRROS: { nome: string; centro: Coordenadas }[] = [
  { nome: "Centro", centro: { latitude: -11.0147, longitude: -37.2063 } },
  { nome: "Rosa Elze", centro: { latitude: -10.9285, longitude: -37.1035 } },
  { nome: "Eduardo Gomes", centro: { latitude: -10.9435, longitude: -37.1185 } },
  { nome: "Jardim Rosa Elze", centro: { latitude: -10.9225, longitude: -37.0985 } },
  { nome: "Cidade Universitária", centro: { latitude: -10.9265, longitude: -37.1045 } },
  { nome: "Lauro Rocha", centro: { latitude: -11.0055, longitude: -37.2105 } },
];

const LOGRADOUROS = [
  ["RUA", "Projetada Um"],
  ["RUA", "das Flores"],
  ["AVENIDA", "Principal"],
  ["RUA", "do Comércio"],
  ["TRAVESSA", "da Matriz"],
  ["AVENIDA", "Beira Rio"],
] as const;

// Percentuais acumulados, em centésimos: maioria ativa, com todas as situações presentes.
const SITUACOES: [SituacaoCadastral, number][] = [
  ["ATIVA", 80],
  ["SUSPENSA", 84],
  ["INAPTA", 90],
  ["BAIXADA", 98],
  ["NULA", 100],
];

const HORARIO_COMERCIAL = {
  seg: ["08:00-18:00"],
  ter: ["08:00-18:00"],
  qua: ["08:00-18:00"],
  qui: ["08:00-18:00"],
  sex: ["08:00-18:00"],
  sab: ["08:00-12:00"],
};
const HORARIO_ESTENDIDO = {
  seg: ["07:00-12:00", "14:00-20:00"],
  ter: ["07:00-12:00", "14:00-20:00"],
  qua: ["07:00-12:00", "14:00-20:00"],
  qui: ["07:00-12:00", "14:00-20:00"],
  sex: ["07:00-12:00", "14:00-20:00"],
  sab: ["07:00-14:00"],
  dom: ["08:00-12:00"],
};

const ATUALIZADO_EM_FONTE = new Date("2026-12-01T00:00:00.000Z");
// Raízes de CNPJ espaçadas a partir deste valor; o passo é primo para espalhar os dígitos.
const RAIZ_INICIAL = 11_000_000;
const PASSO_RAIZ = 3_571;

// Gera uma empresa por vez, para a fonte ler em streaming.
export function* gerarEmpresasFicticias(
  opcoes: OpcoesEmpresasFicticias,
): Generator<EmpresaFicticia> {
  const aleatorio = mulberry32(opcoes.semente ?? SEMENTE_PADRAO);
  for (let indice = 0; indice < opcoes.quantidade; indice += 1) {
    yield gerarEmpresa(indice, opcoes, aleatorio);
  }
}

function gerarEmpresa(
  indice: number,
  opcoes: OpcoesEmpresasFicticias,
  aleatorio: () => number,
): EmpresaFicticia {
  const escolher = <T>(lista: readonly T[]): T =>
    lista[Math.floor(aleatorio() * lista.length)] as T;
  const ramo = escolher(RAMOS);
  const bairro = escolher(BAIRROS);
  const [tipoLogradouro, logradouro] = escolher(LOGRADOUROS);
  const situacao = sortearSituacao(aleatorio());
  const mei = aleatorio() < 0.4;
  const comSecundaria = aleatorio() < 0.3;

  const cnpj = gerarCnpj(RAIZ_INICIAL + indice * PASSO_RAIZ);
  const nomeFantasia = `${escolher(ramo.nomes)} ${escolher(COMPLEMENTOS_NOME)}`;
  const razaoSocial = mei
    ? `${escolher(PRENOMES)} ${escolher(SOBRENOMES)} ${cnpj.slice(0, 8)}`.toUpperCase()
    : `${nomeFantasia} LTDA`.toUpperCase();
  const telefone = `79990${String(indice).padStart(6, "0")}`;
  const cnaes: CompanyCnaeData[] = [{ ...ramo.principal, principal: true }];
  if (comSecundaria) {
    cnaes.push(...ramo.secundarias.map((a) => ({ ...a, principal: false })));
  }

  const empresa: EmpresaImportada = {
    company: {
      cnpj,
      razaoSocial,
      nomeFantasia,
      tipo: "MATRIZ",
      situacaoCadastral: situacao,
      dataSituacaoCadastral: new Date(
        Date.UTC(2005 + Math.floor(aleatorio() * 21), Math.floor(aleatorio() * 12), 1),
      ),
      ativa: situacao === "ATIVA",
      meiOptante: mei,
      tipoLogradouro,
      logradouro,
      numero: String(1 + Math.floor(aleatorio() * 900)),
      complemento: null,
      bairro: bairro.nome,
      cep: "49100000",
      cidadeNome: opcoes.cidadeNome,
      estadoSigla: opcoes.uf,
      telefone1: telefone,
      telefone2: null,
      email: `contato${indice}@example.com`,
      responsavelQualificacao: mei ? "Empresário" : "Administrador",
      atualizadoEmFonte: ATUALIZADO_EM_FONTE,
      dadosApi: { origem: NOMES_FONTE.SEED, ficticio: true, indice },
    },
    cnaes,
    codigoIbge: opcoes.codigoIbge,
    localizacao: {
      latitude: bairro.centro.latitude + (aleatorio() - 0.5) * 0.008,
      longitude: bairro.centro.longitude + (aleatorio() - 0.5) * 0.008,
    },
  };

  return { empresa, perfil: gerarPerfil(ramo, situacao, telefone, aleatorio()) };
}

// Ativas dos segmentos: metade com opt-in, parte com perfil ainda não publicado.
function gerarPerfil(
  ramo: Ramo,
  situacao: SituacaoCadastral,
  telefone: string,
  sorteio: number,
): PerfilFicticio | null {
  if (!ramo.segmento || situacao !== "ATIVA" || sorteio >= 0.65) {
    return null;
  }
  return {
    descricaoCurta: ramo.descricao,
    whatsapp: `55${telefone}`,
    horarios: sorteio < 0.25 ? HORARIO_ESTENDIDO : HORARIO_COMERCIAL,
    optInPublico: sorteio < 0.5,
  };
}

function sortearSituacao(sorteio: number): SituacaoCadastral {
  const centesimo = sorteio * 100;
  return SITUACOES.find(([, limite]) => centesimo < limite)?.[0] ?? "ATIVA";
}

// CNPJ de matriz (0001) com dígitos verificadores válidos.
export function gerarCnpj(raiz: number): string {
  const base = `${String(raiz).padStart(8, "0")}0001`;
  const primeiro = digitoVerificador(base);
  return `${base}${primeiro}${digitoVerificador(`${base}${primeiro}`)}`;
}

function digitoVerificador(digitos: string): number {
  // Pesos de 2 a 9, da direita para a esquerda, reiniciando a cada 8 posições.
  let soma = 0;
  for (let i = 0; i < digitos.length; i += 1) {
    const peso = 2 + ((digitos.length - 1 - i) % 8);
    soma += Number(digitos[i]) * peso;
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

// PRNG pequeno e determinístico; Math.random não aceita semente.
function mulberry32(semente: number): () => number {
  let estado = semente >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
