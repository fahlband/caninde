// HU-03: erros não tratados da API vão ao Sentry, marcados com o ambiente e sem dados pessoais.
// O teste inicia o Sentry com as opções do app e intercepta cada evento depois do beforeSend
// do app, sem enviar nada pela rede.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BadRequestException, Controller, Get, Post, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import * as Sentry from "@sentry/nestjs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../../../src/app.module.js";
import { buildSentryOptions } from "../../../src/common/observability/sentry.options.js";
import { PrismaService } from "../../../src/common/prisma.service.js";

const API_ROOT = process.cwd();
const DSN_FALSO = "https://chave@o0.ingest.sentry.io/0";
const TOKEN = "tokenSecretoDoTeste123";
const COOKIE = "sessaoSecretaDoTeste456";
const CPF = "123.456.789-09";
const EMAIL = "fulana.teste@example.com";
const MENSAGEM_INTERNA = "falha inesperada do teste";

@Controller("teste-sentry")
class FalhaController {
  @Post("falha")
  falha(): never {
    throw new Error(MENSAGEM_INTERNA);
  }

  @Get("invalida")
  invalida(): never {
    throw new BadRequestException("entrada inválida");
  }
}

const eventos: Sentry.Event[] = [];
let app: INestApplication;
let baseUrl: string;

function iniciarSentryDeTeste(): void {
  const opcoes = buildSentryOptions({
    SENTRY_DSN: DSN_FALSO,
    SENTRY_ENVIRONMENT: "staging",
    SENTRY_RELEASE: "abc123",
  });
  const beforeSendDoApp = opcoes.beforeSend;
  Sentry.init({
    ...opcoes,
    beforeSend: async (evento, dica) => {
      const final = beforeSendDoApp ? await beforeSendDoApp(evento, dica) : evento;
      if (final) eventos.push(final);
      // Nada sai pela rede no teste.
      return null;
    },
  });
}

beforeAll(async () => {
  iniciarSentryDeTeste();
  const modulo = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [FalhaController],
  })
    // O teste não precisa de banco.
    .overrideProvider(PrismaService)
    .useValue({})
    .compile();
  app = modulo.createNestApplication();
  await app.listen(0);
  baseUrl = await app.getUrl();
});

afterAll(async () => {
  await app.close();
  await Sentry.close();
});

beforeEach(() => {
  eventos.length = 0;
});

async function chamarRotaQueFalha(): Promise<Response> {
  const resposta = await fetch(`${baseUrl}/teste-sentry/falha?email=${encodeURIComponent(EMAIL)}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${TOKEN}`,
      cookie: `sessao=${COOKIE}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ cpf: CPF, email: EMAIL }),
  });
  await Sentry.flush(2000);
  return resposta;
}

describe("Erros não tratados da API vão ao Sentry com o ambiente staging", () => {
  it("envia um evento com ambiente staging, release e a mensagem do erro", async () => {
    await chamarRotaQueFalha();

    expect(eventos).toHaveLength(1);
    const [evento] = eventos;
    expect(evento?.environment).toBe("staging");
    expect(evento?.release).toBe("abc123");
    expect(evento?.exception?.values?.[0]?.value).toContain(MENSAGEM_INTERNA);
  });

  it("responde 500 sem expor a mensagem interna ao cliente", async () => {
    const resposta = await chamarRotaQueFalha();

    expect(resposta.status).toBe(500);
    expect(await resposta.text()).not.toContain(MENSAGEM_INTERNA);
  });

  it("não envia ao Sentry erros esperados (4xx)", async () => {
    const resposta = await fetch(`${baseUrl}/teste-sentry/invalida`);
    await Sentry.flush(2000);

    expect(resposta.status).toBe(400);
    expect(eventos).toHaveLength(0);
  });
});

describe("Eventos do Sentry sem dados pessoais nem segredos", () => {
  it("não leva token, cookie, CPF, e-mail nem IP do usuário", async () => {
    await chamarRotaQueFalha();

    expect(eventos).toHaveLength(1);
    const serializado = JSON.stringify(eventos[0]);
    for (const valor of [TOKEN, COOKIE, CPF, EMAIL]) {
      expect(serializado, `o evento contém ${valor}`).not.toContain(valor);
    }
    expect(eventos[0]?.user?.ip_address).toBeUndefined();
  });

  it("não ativa sendDefaultPii", () => {
    const opcoes = buildSentryOptions({ SENTRY_DSN: DSN_FALSO, SENTRY_ENVIRONMENT: "staging" });

    expect(opcoes.sendDefaultPii).not.toBe(true);
  });
});

describe("Inicialização do Sentry na API", () => {
  it("fica desligado quando SENTRY_DSN não está definido", () => {
    expect(buildSentryOptions({}).dsn).toBeFalsy();
  });

  it("main.ts importa a instrumentação antes de qualquer outro módulo", () => {
    const main = readFileSync(resolve(API_ROOT, "src/main.ts"), "utf8");
    const primeiroImport = /^import\s.*$/m.exec(main)?.[0] ?? "";

    expect(primeiroImport).toMatch(/^import\s+["']\.\/instrument\.js["'];?$/);
  });

  it("instrument.ts inicia o Sentry com as opções lidas do ambiente", () => {
    const instrument = readFileSync(resolve(API_ROOT, "src/instrument.ts"), "utf8");

    expect(instrument).toMatch(/buildSentryOptions\(\s*process\.env\s*\)/);
  });
});
