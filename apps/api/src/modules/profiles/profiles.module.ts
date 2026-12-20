// Módulo de perfis (HU-08.1): liga o sub do token ao usuário, ao papel e ao município.
// O RolesGuard (HU-08.3) é global e só age nas rotas marcadas com @Roles. Ele depende do AuthGuard,
// registrado pelo AuthModule, que o AppModule importa antes deste módulo: os guards globais rodam
// na ordem em que os módulos são registrados, então `request.user` já existe quando ele roda.
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ProfilesController } from "./profiles.controller.js";
import { ProfilesRepository } from "./profiles.repository.js";
import { ProfilesService } from "./profiles.service.js";
import { RolesGuard } from "./roles.guard.js";

@Module({
  controllers: [ProfilesController],
  providers: [ProfilesService, ProfilesRepository, { provide: APP_GUARD, useClass: RolesGuard }],
  exports: [ProfilesService],
})
export class ProfilesModule {}
