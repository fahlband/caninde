// Cliente HTTP da API Comercial do cnpj.ws (HU-02.6). Lista os CNPJs de um município
// (/v2/pesquisa, só no plano Premium) e consulta cada CNPJ (/cnpj/{cnpj}).
// Limite do fornecedor: 500 requisições por minuto. O cliente pausa entre as chamadas
// (HIDRATACAO_INTERVALO_MS, 150 ms por padrão) e, em 429, espera 60 s e tenta de novo.
import type { CnpjWsResponse } from "./cnpjws.types.js";

const BASE_URL = "https://comercial.cnpj.ws";
const TOKEN_HEADER = "x_api_token";
const LIMITE_POR_PAGINA = 100;
const INTERVALO_PADRAO_MS = 150;
// A resposta 429 não traz Retry-After: a espera é fixa.
const ESPERA_APOS_429_MS = 60_000;
const MAX_NOVAS_TENTATIVAS_429 = 5;
// Cursor inválido (400) recomeça a listagem; limita para não entrar em laço infinito.
const MAX_REINICIOS_LISTAGEM = 3;

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY_REQUESTS = 429;

export type FetchFn = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface CnpjWsClientOptions {
  // Valor de CNPJWS_TOKEN. Vazio só falha na primeira chamada, para a API subir sem ele.
  token: string;
  fetch?: FetchFn;
  // Pausa entre chamadas. Sem valor, lê HIDRATACAO_INTERVALO_MS (padrão 150 ms).
  intervaloMs?: number;
  baseUrl?: string;
}

export interface ListagemCnpjs {
  cnpjs: string[];
  paginas: number;
}

interface PaginaPesquisa {
  data: string[];
  // Pode faltar na última página.
  proximo_cursor?: string | null;
  tem_proxima_pagina: boolean;
}

// Erros do fornecedor. As mensagens nunca incluem o token.
export class CnpjWsError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class CnpjWsConfigError extends CnpjWsError {
  constructor() {
    super("CNPJWS_TOKEN não definido. Veja .env.example.");
  }
}

// 401 ou 403: token inválido ou plano sem acesso. Aborta, sem nova tentativa.
export class CnpjWsAuthError extends CnpjWsError {
  constructor(readonly status: number) {
    super(`cnpj.ws recusou o acesso (HTTP ${status}). Confira CNPJWS_TOKEN e o plano contratado.`);
  }
}

export class CnpjWsNotFoundError extends CnpjWsError {
  constructor(readonly cnpj: string) {
    super(`cnpj.ws não encontrou o CNPJ ${cnpj} (HTTP 404).`);
  }
}

export class CnpjWsRateLimitError extends CnpjWsError {
  constructor() {
    super(
      `cnpj.ws manteve o limite de requisições após ${MAX_NOVAS_TENTATIVAS_429} novas tentativas.`,
    );
  }
}

export class CnpjWsHttpError extends CnpjWsError {
  constructor(
    readonly status: number,
    caminho: string,
  ) {
    super(`cnpj.ws respondeu HTTP ${status} em ${caminho}.`);
  }
}

export class CnpjWsResponseError extends CnpjWsError {}

export class CnpjWsClient {
  private readonly token: string;
  private readonly fetchFn: FetchFn;
  private readonly intervaloMs: number;
  private readonly baseUrl: string;
  private ultimaChamadaEm: number | null = null;

  constructor(options: CnpjWsClientOptions) {
    this.token = options.token;
    this.fetchFn = options.fetch ?? ((input, init) => fetch(input, init));
    this.intervaloMs = options.intervaloMs ?? lerIntervaloDoAmbiente();
    this.baseUrl = options.baseUrl ?? BASE_URL;
  }

  // Percorre as páginas pelo cursor. CNPJs repetidos (após recomeçar) entram uma vez só.
  async listarCnpjs(codigoIbge: string): Promise<ListagemCnpjs> {
    const cnpjs = new Set<string>();
    let paginas = 0;
    let reinicios = 0;
    let cursor: string | null = null;

    for (;;) {
      const resposta = await this.requisitar(this.urlPesquisa(codigoIbge, cursor));
      if (resposta.status === HTTP_BAD_REQUEST && cursor !== null) {
        reinicios += 1;
        if (reinicios > MAX_REINICIOS_LISTAGEM) {
          throw new CnpjWsHttpError(resposta.status, "/v2/pesquisa");
        }
        await descartarCorpo(resposta);
        cursor = null;
        continue;
      }

      const pagina = await lerPagina(resposta);
      paginas += 1;
      pagina.data.forEach((cnpj) => cnpjs.add(cnpj));
      if (!pagina.tem_proxima_pagina || !pagina.proximo_cursor) {
        return { cnpjs: [...cnpjs], paginas };
      }
      cursor = pagina.proximo_cursor;
    }
  }

  async consultarCnpj(cnpj: string): Promise<CnpjWsResponse> {
    const caminho = `/cnpj/${encodeURIComponent(cnpj)}`;
    const resposta = await this.requisitar(new URL(caminho, this.baseUrl));
    if (resposta.status === HTTP_NOT_FOUND) {
      await descartarCorpo(resposta);
      throw new CnpjWsNotFoundError(cnpj);
    }
    if (!resposta.ok) {
      await descartarCorpo(resposta);
      throw new CnpjWsHttpError(resposta.status, "/cnpj");
    }

    const corpo: unknown = await resposta.json();
    if (!isCnpjWsResponse(corpo)) {
      throw new CnpjWsResponseError(`cnpj.ws devolveu um corpo inesperado para o CNPJ ${cnpj}.`);
    }
    return corpo;
  }

  private urlPesquisa(codigoIbge: string, cursor: string | null): URL {
    const url = new URL("/v2/pesquisa", this.baseUrl);
    url.searchParams.set("cidade_id", codigoIbge);
    url.searchParams.set("limite", String(LIMITE_POR_PAGINA));
    if (cursor !== null) {
      url.searchParams.set("cursor", cursor);
    }
    return url;
  }

  // Faz a chamada respeitando a pausa e o limite: 429 espera 60 s, até 5 novas tentativas;
  // 401 e 403 abortam na hora.
  private async requisitar(url: URL): Promise<Response> {
    if (!this.token) {
      throw new CnpjWsConfigError();
    }

    for (let tentativa = 0; ; tentativa += 1) {
      await this.aguardarIntervalo();
      const resposta = await this.fetchFn(url.toString(), {
        headers: { [TOKEN_HEADER]: this.token, accept: "application/json" },
      });
      this.ultimaChamadaEm = Date.now();

      if (resposta.status === HTTP_UNAUTHORIZED || resposta.status === HTTP_FORBIDDEN) {
        await descartarCorpo(resposta);
        throw new CnpjWsAuthError(resposta.status);
      }
      if (resposta.status !== HTTP_TOO_MANY_REQUESTS) {
        return resposta;
      }
      await descartarCorpo(resposta);
      if (tentativa >= MAX_NOVAS_TENTATIVAS_429) {
        throw new CnpjWsRateLimitError();
      }
      await esperar(ESPERA_APOS_429_MS);
    }
  }

  private async aguardarIntervalo(): Promise<void> {
    if (this.ultimaChamadaEm === null || this.intervaloMs <= 0) {
      return;
    }
    const restante = this.ultimaChamadaEm + this.intervaloMs - Date.now();
    if (restante > 0) {
      await esperar(restante);
    }
  }
}

function lerIntervaloDoAmbiente(): number {
  const valor = process.env.HIDRATACAO_INTERVALO_MS;
  if (valor === undefined || valor.trim() === "") {
    return INTERVALO_PADRAO_MS;
  }
  const intervalo = Number(valor);
  if (!Number.isInteger(intervalo) || intervalo < 0) {
    throw new CnpjWsError(`HIDRATACAO_INTERVALO_MS inválido: "${valor}".`);
  }
  return intervalo;
}

// setTimeout global (e não node:timers/promises) para funcionar com os fake timers.
function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Libera a conexão quando o corpo da resposta não interessa.
async function descartarCorpo(resposta: Response): Promise<void> {
  if (resposta.body && !resposta.bodyUsed) {
    await resposta.body.cancel();
  }
}

async function lerPagina(resposta: Response): Promise<PaginaPesquisa> {
  if (!resposta.ok) {
    await descartarCorpo(resposta);
    throw new CnpjWsHttpError(resposta.status, "/v2/pesquisa");
  }
  const corpo: unknown = await resposta.json();
  if (!isPaginaPesquisa(corpo)) {
    throw new CnpjWsResponseError("cnpj.ws devolveu uma página de pesquisa inesperada.");
  }
  return corpo;
}

function isRecord(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function isPaginaPesquisa(valor: unknown): valor is PaginaPesquisa {
  return (
    isRecord(valor) &&
    Array.isArray(valor.data) &&
    valor.data.every((cnpj) => typeof cnpj === "string") &&
    (valor.proximo_cursor == null || typeof valor.proximo_cursor === "string") &&
    typeof valor.tem_proxima_pagina === "boolean"
  );
}

// Checagem mínima; o mapeador valida os campos que o app usa.
function isCnpjWsResponse(valor: unknown): valor is CnpjWsResponse {
  return isRecord(valor) && isRecord(valor.estabelecimento);
}
