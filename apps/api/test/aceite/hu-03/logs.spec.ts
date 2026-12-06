// HU-03: logs estruturados em JSON (pino), sem dados pessoais nem segredos.
// Em staging o contêiner coleta a saída padrão, por isso os logs HTTP vão para process.stdout.
import { Controller, Get, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../../../src/app.module.js";
import { createLogger } from "../../../src/common/logger/logger.js";
import { PrismaService } from "../../../src/common/prisma.service.js";

const TOKEN = "tokenSecretoDoTeste123";
const COOKIE = "sessaoSecretaDoTeste456";
const CPF = "123.456.789-09";
const EMAIL = "fulana.teste@example.com";
const TELEFONE = "+5579999990000";
const SENHA = "senhaSecretaDoTeste789";

function loggerCapturado(): { logger: ReturnType<typeof createLogger>; linhas: string[] } {
  const linhas: string[] = [];
  const logger = createLogger({
    write: (linha: string) => {
      linhas.push(linha);
    },
  });
  return { logger, linhas };
}

function linhasJson(saida: string): Record<string, unknown>[] {
  return saida
    .split("\n")
    .filter((linha) => linha.trim().startsWith("{"))
    .flatMap((linha) => {
      try {
        return [JSON.parse(linha) as Record<string, unknown>];
      } catch {
        return [];
      }
    });
}

describe("Logs estruturados em JSON", () => {
  it("escreve uma linha JSON por evento, com nível, horário e mensagem", () => {
    const { logger, linhas } = loggerCapturado();

    logger.info({ municipioId: "m-1" }, "busca feita");

    expect(linhas).toHaveLength(1);
    const registro = JSON.parse(linhas[0] ?? "") as Record<string, unknown>;
    expect(registro).toHaveProperty("level");
    expect(registro).toHaveProperty("time");
    expect(registro.msg).toBe("busca feita");
    expect(registro.municipioId).toBe("m-1");
  });
});

describe("Logs sem dados pessoais nem segredos", () => {
  it("omite o cabeçalho Authorization e os cookies da requisição", () => {
    const { logger, linhas } = loggerCapturado();

    logger.info(
      {
        req: {
          method: "GET",
          url: "/api/v1/health",
          headers: { authorization: `Bearer ${TOKEN}`, cookie: `sessao=${COOKIE}` },
        },
      },
      "requisição",
    );

    const saida = linhas.join("");
    expect(saida).toContain("/api/v1/health");
    expect(saida).not.toContain(TOKEN);
    expect(saida).not.toContain(COOKIE);
  });

  it("omite CPF, e-mail, telefone, senha e token, no topo ou um nível abaixo", () => {
    const { logger, linhas } = loggerCapturado();

    logger.info(
      {
        municipioId: "m-1",
        cpf: CPF,
        email: EMAIL,
        senha: SENHA,
        token: TOKEN,
        usuario: { cpf: CPF, email: EMAIL, telefone: TELEFONE, password: SENHA },
      },
      "cadastro",
    );

    const saida = linhas.join("");
    expect(saida).toContain("m-1");
    for (const valor of [CPF, EMAIL, TELEFONE, SENHA, TOKEN]) {
      expect(saida, `o log contém ${valor}`).not.toContain(valor);
    }
  });
});

@Controller("teste-logs")
class EcoController {
  @Get()
  eco(): { ok: true } {
    return { ok: true };
  }
}

describe("Requisições HTTP da API registradas em JSON", () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [EcoController],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();
    app = modulo.createNestApplication();
    await app.listen(0);
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  it("registra a requisição em JSON na saída padrão, sem token nem cookie", async () => {
    const saida: string[] = [];
    const escrita = vi
      .spyOn(process.stdout, "write")
      .mockImplementation((trecho: string | Uint8Array) => {
        saida.push(typeof trecho === "string" ? trecho : Buffer.from(trecho).toString("utf8"));
        return true;
      });

    try {
      const resposta = await fetch(`${baseUrl}/teste-logs`, {
        headers: { authorization: `Bearer ${TOKEN}`, cookie: `sessao=${COOKIE}` },
      });
      expect(resposta.status).toBe(200);
      await new Promise((resolver) => setTimeout(resolver, 50));
    } finally {
      escrita.mockRestore();
    }

    const texto = saida.join("");
    const daRequisicao = linhasJson(texto).filter((r) => JSON.stringify(r).includes("/teste-logs"));
    expect(daRequisicao.length).toBeGreaterThanOrEqual(1);
    expect(texto).not.toContain(TOKEN);
    expect(texto).not.toContain(COOKIE);
  });
});
