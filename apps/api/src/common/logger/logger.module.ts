// Logs das requisições HTTP (HU-03) com o mesmo logger pino da API. Registra só o método e o
// caminho da requisição: sem cabeçalhos, cookies nem query string, onde há tokens e dados pessoais.
import type { IncomingMessage } from "node:http";
import { Module } from "@nestjs/common";
import { LoggerModule as PinoLoggerModule } from "nestjs-pino";
import { createLogger } from "./logger.js";

interface SerializedRequest {
  id?: unknown;
  method?: string;
  url?: string;
}

function stripQueryString(url: string | undefined): string | undefined {
  return url?.split(/[?#]/, 1)[0];
}

function serializeRequest(req: IncomingMessage & SerializedRequest): SerializedRequest {
  return { id: req.id, method: req.method, url: stripQueryString(req.url) };
}

function serializeResponse(res: { statusCode?: number }): { statusCode?: number } {
  return { statusCode: res.statusCode };
}

@Module({
  imports: [
    PinoLoggerModule.forRoot({
      pinoHttp: {
        logger: createLogger(),
        serializers: { req: serializeRequest, res: serializeResponse },
      },
    }),
  ],
})
export class LoggerModule {}
