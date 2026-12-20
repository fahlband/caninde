// Municípios e gestores. A rota GET /municipalities/:id (HU-08.4) usa o ProfilesService exportado
// para ler papel e município do perfil; o repository também serve ao seed do piloto.
import { Module } from "@nestjs/common";
import { ProfilesModule } from "../profiles/profiles.module.js";
import { MunicipalityController } from "./municipality.controller.js";
import { MunicipalityRepository } from "./municipality.repository.js";
import { MunicipalityService } from "./municipality.service.js";

@Module({
  imports: [ProfilesModule],
  controllers: [MunicipalityController],
  providers: [MunicipalityRepository, MunicipalityService],
  exports: [MunicipalityService],
})
export class MunicipalityModule {}
