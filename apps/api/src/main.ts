// Ponto de entrada da API. Todas as rotas ficam sob o prefixo /api/v1.
// O Sentry precisa ser o primeiro import, para instrumentar os módulos carregados depois.
import "./instrument.js";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";

async function bootstrap(): Promise<void> {
  // Os logs da inicialização ficam retidos até o logger pino assumir a saída.
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.setGlobalPrefix("api/v1");

  const port = Number(process.env.API_PORT ?? 3001);
  await app.listen(port);
}

void bootstrap();
