// HU-02.6: cliente HTTP do cnpj.ws (paginação, nova tentativa em 429, aborto em 401/403).
// O tempo é simulado com os fake timers do Vitest: nenhum teste espera de verdade.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CnpjWsAuthError,
  CnpjWsClient,
  CnpjWsNotFoundError,
} from "../../../src/modules/import/cnpjws/cnpjws.client.js";
import { loadCnpjWsFixture } from "../../support/cnpjws-fixtures.js";

const TOKEN = "token-de-teste";
const SAO_CRISTOVAO = "2806701";

interface Chamada {
  url: URL;
  token: string | null;
  em: number;
}

// fetch simulado que devolve as respostas na ordem e registra URL, header e instante.
function fakeFetch(respostas: Array<{ status: number; body?: unknown }>) {
  const chamadas: Chamada[] = [];
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    await Promise.resolve();
    const url = new URL(input instanceof Request ? input.url : String(input));
    chamadas.push({ url, token: new Headers(init?.headers).get("x_api_token"), em: Date.now() });
    const resposta = respostas.shift();
    if (!resposta) {
      throw new Error(`chamada inesperada: ${url.toString()}`);
    }
    return new Response(JSON.stringify(resposta.body ?? {}), {
      status: resposta.status,
      headers: { "content-type": "application/json" },
    });
  });
  return { fetchMock, chamadas };
}

// Acesso com checagem, por causa do noUncheckedIndexedAccess.
function nth(chamadas: Chamada[], i: number): Chamada {
  const chamada = chamadas[i];
  if (!chamada) {
    throw new Error(`chamada ${i} não aconteceu`);
  }
  return chamada;
}

function intervalo(chamadas: Chamada[]): number {
  return nth(chamadas, 1).em - nth(chamadas, 0).em;
}

function pagina(data: string[], proximoCursor: string | null) {
  return {
    status: 200,
    body: {
      data,
      proximo_cursor: proximoCursor,
      tem_proxima_pagina: proximoCursor !== null,
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  delete process.env.HIDRATACAO_INTERVALO_MS;
});

afterEach(() => {
  vi.useRealTimers();
});

describe("listagem de CNPJs paginada pelo cursor", () => {
  it("percorre três páginas e junta todos os CNPJs", async () => {
    const { fetchMock, chamadas } = fakeFetch([
      pagina(["11111111000111", "22222222000122"], "c2"),
      pagina(["33333333000133"], "c3"),
      pagina(["44444444000144"], null),
    ]);
    const client = new CnpjWsClient({ token: TOKEN, fetch: fetchMock, intervaloMs: 0 });

    const promessa = client.listarCnpjs(SAO_CRISTOVAO);
    await vi.runAllTimersAsync();
    const resultado = await promessa;

    expect(resultado.cnpjs).toEqual([
      "11111111000111",
      "22222222000122",
      "33333333000133",
      "44444444000144",
    ]);
    expect(resultado.paginas).toBe(3);
    expect(chamadas).toHaveLength(3);
  });

  it("chama /v2/pesquisa com cidade_id, limite=100 e o token no header x_api_token", async () => {
    const { fetchMock, chamadas } = fakeFetch([pagina(["11111111000111"], null)]);
    const client = new CnpjWsClient({ token: TOKEN, fetch: fetchMock, intervaloMs: 0 });

    const promessa = client.listarCnpjs(SAO_CRISTOVAO);
    await vi.runAllTimersAsync();
    await promessa;

    const { url, token } = nth(chamadas, 0);
    expect(url.origin).toBe("https://comercial.cnpj.ws");
    expect(url.pathname).toBe("/v2/pesquisa");
    expect(url.searchParams.get("cidade_id")).toBe(SAO_CRISTOVAO);
    expect(url.searchParams.get("limite")).toBe("100");
    expect(token).toBe(TOKEN);
  });

  it("não envia cursor na primeira chamada e envia o proximo_cursor nas seguintes", async () => {
    const { fetchMock, chamadas } = fakeFetch([
      pagina(["11111111000111"], "c2"),
      pagina(["22222222000122"], "c3"),
      pagina(["33333333000133"], null),
    ]);
    const client = new CnpjWsClient({ token: TOKEN, fetch: fetchMock, intervaloMs: 0 });

    const promessa = client.listarCnpjs(SAO_CRISTOVAO);
    await vi.runAllTimersAsync();
    await promessa;

    expect(chamadas.map((c) => c.url.searchParams.get("cursor"))).toEqual([null, "c2", "c3"]);
  });

  it("recomeça a listagem do início quando o cursor é inválido (400), sem repetir CNPJs", async () => {
    const { fetchMock, chamadas } = fakeFetch([
      pagina(["11111111000111"], "c2"),
      { status: 400, body: { message: "cursor inválido" } },
      pagina(["11111111000111"], "c2b"),
      pagina(["22222222000122"], null),
    ]);
    const client = new CnpjWsClient({ token: TOKEN, fetch: fetchMock, intervaloMs: 0 });

    const promessa = client.listarCnpjs(SAO_CRISTOVAO);
    await vi.runAllTimersAsync();
    const resultado = await promessa;

    expect(chamadas.map((c) => c.url.searchParams.get("cursor"))).toEqual([
      null,
      "c2",
      null,
      "c2b",
    ]);
    expect(resultado.cnpjs).toEqual(["11111111000111", "22222222000122"]);
  });
});

describe("consulta de um CNPJ", () => {
  it("chama /cnpj/{cnpj} com o token e devolve a resposta", async () => {
    const empresa = loadCnpjWsFixture("ativa");
    const { fetchMock, chamadas } = fakeFetch([{ status: 200, body: empresa }]);
    const client = new CnpjWsClient({ token: TOKEN, fetch: fetchMock, intervaloMs: 0 });

    const promessa = client.consultarCnpj("67677665000105");
    await vi.runAllTimersAsync();

    await expect(promessa).resolves.toEqual(empresa);
    expect(nth(chamadas, 0).url.toString()).toBe("https://comercial.cnpj.ws/cnpj/67677665000105");
    expect(nth(chamadas, 0).token).toBe(TOKEN);
  });

  it("lança CnpjWsNotFoundError em 404", async () => {
    const { fetchMock } = fakeFetch([{ status: 404, body: { message: "não encontrado" } }]);
    const client = new CnpjWsClient({ token: TOKEN, fetch: fetchMock, intervaloMs: 0 });

    const promessa = client.consultarCnpj("67677665000105");
    const verificacao = expect(promessa).rejects.toBeInstanceOf(CnpjWsNotFoundError);
    await vi.runAllTimersAsync();
    await verificacao;
  });
});

describe("limite do fornecedor: 429 espera 60 s e tenta de novo", () => {
  it("após 429 seguido de 200, só tenta de novo depois de 60 s e devolve a resposta", async () => {
    const empresa = loadCnpjWsFixture("ativa");
    const { fetchMock, chamadas } = fakeFetch([
      { status: 429, body: { message: "limite" } },
      { status: 200, body: empresa },
    ]);
    const client = new CnpjWsClient({ token: TOKEN, fetch: fetchMock, intervaloMs: 0 });

    const promessa = client.consultarCnpj("67677665000105");
    await vi.advanceTimersByTimeAsync(59_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    await vi.runAllTimersAsync();
    await expect(promessa).resolves.toEqual(empresa);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(intervalo(chamadas)).toBeGreaterThanOrEqual(60_000);
  });

  it("desiste depois de 5 novas tentativas (6 chamadas no total)", async () => {
    const { fetchMock } = fakeFetch(Array.from({ length: 6 }, () => ({ status: 429 })));
    const client = new CnpjWsClient({ token: TOKEN, fetch: fetchMock, intervaloMs: 0 });

    const promessa = client.consultarCnpj("67677665000105");
    const verificacao = expect(promessa).rejects.toThrow();
    await vi.runAllTimersAsync();
    await verificacao;
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it("também tenta de novo na listagem", async () => {
    const { fetchMock } = fakeFetch([{ status: 429 }, pagina(["11111111000111"], null)]);
    const client = new CnpjWsClient({ token: TOKEN, fetch: fetchMock, intervaloMs: 0 });

    const promessa = client.listarCnpjs(SAO_CRISTOVAO);
    await vi.runAllTimersAsync();

    await expect(promessa).resolves.toMatchObject({ cnpjs: ["11111111000111"] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("401 e 403 abortam sem nova tentativa", () => {
  it.each([401, 403])("lança CnpjWsAuthError em %i e não tenta de novo", async (status) => {
    const { fetchMock } = fakeFetch([
      { status, body: { message: "token inválido" } },
      pagina(["11111111000111"], null),
    ]);
    const client = new CnpjWsClient({ token: TOKEN, fetch: fetchMock, intervaloMs: 0 });

    const promessa = client.listarCnpjs(SAO_CRISTOVAO);
    const verificacao = expect(promessa).rejects.toBeInstanceOf(CnpjWsAuthError);
    await vi.runAllTimersAsync();
    await verificacao;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("a mensagem do erro não contém o token", async () => {
    const { fetchMock } = fakeFetch([{ status: 401, body: { message: "token inválido" } }]);
    const client = new CnpjWsClient({ token: TOKEN, fetch: fetchMock, intervaloMs: 0 });

    const promessa = client.consultarCnpj("67677665000105");
    const verificacao = promessa.catch((erro: unknown) => erro);
    await vi.runAllTimersAsync();
    const erro = await verificacao;

    expect(erro).toBeInstanceOf(CnpjWsAuthError);
    expect(String((erro as Error).message)).not.toContain(TOKEN);
  });
});

describe("pausa entre chamadas (HIDRATACAO_INTERVALO_MS)", () => {
  async function consultarDuasVezes(client: CnpjWsClient): Promise<void> {
    const promessa = (async () => {
      await client.consultarCnpj("67677665000105");
      await client.consultarCnpj("43475205000136");
    })();
    await vi.runAllTimersAsync();
    await promessa;
  }

  it("usa 150 ms por padrão", async () => {
    const empresa = loadCnpjWsFixture("ativa");
    const { fetchMock, chamadas } = fakeFetch([
      { status: 200, body: empresa },
      { status: 200, body: empresa },
    ]);
    await consultarDuasVezes(new CnpjWsClient({ token: TOKEN, fetch: fetchMock }));

    expect(intervalo(chamadas)).toBeGreaterThanOrEqual(150);
  });

  it("lê o intervalo de HIDRATACAO_INTERVALO_MS", async () => {
    process.env.HIDRATACAO_INTERVALO_MS = "500";
    const empresa = loadCnpjWsFixture("ativa");
    const { fetchMock, chamadas } = fakeFetch([
      { status: 200, body: empresa },
      { status: 200, body: empresa },
    ]);
    await consultarDuasVezes(new CnpjWsClient({ token: TOKEN, fetch: fetchMock }));

    expect(intervalo(chamadas)).toBeGreaterThanOrEqual(500);
  });
});
