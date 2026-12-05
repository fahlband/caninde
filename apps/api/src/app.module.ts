// Módulo raiz. Módulos de domínio são importados aqui conforme forem criados.
import { Module } from "@nestjs/common";
import { AppController } from "./app.controller.js";
import { PrismaModule } from "./common/prisma.module.js";
import { ImportModule } from "./modules/import/import.module.js";
import { MunicipalityModule } from "./modules/municipality/municipality.module.js";

@Module({
  imports: [PrismaModule, MunicipalityModule, ImportModule],
  controllers: [AppController],
})
export class AppModule {}
