// Módulo raiz. Módulos de domínio são importados aqui conforme forem criados.
import { Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { SentryGlobalFilter, SentryModule } from "@sentry/nestjs/setup";
import { AppController } from "./app.controller.js";
import { LoggerModule } from "./common/logger/logger.module.js";
import { PrismaModule } from "./common/prisma.module.js";
import { ImportModule } from "./modules/import/import.module.js";
import { MunicipalityModule } from "./modules/municipality/municipality.module.js";

@Module({
  imports: [SentryModule.forRoot(), LoggerModule, PrismaModule, MunicipalityModule, ImportModule],
  controllers: [AppController],
  providers: [
    // Envia ao Sentry os erros não tratados (5xx) e responde 500 genérico. Deve vir antes de
    // outros filtros de exceção.
    // O aviso "no decorator metadata" do Nest na inicialização é esperado: o filtro recebe o
    // adaptador HTTP por injeção de propriedade (HttpAdapterHost), já resolvido na requisição.
    { provide: APP_FILTER, useClass: SentryGlobalFilter },
  ],
})
export class AppModule {}
