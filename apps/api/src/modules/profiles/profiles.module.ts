// Módulo de perfis (HU-08.1): liga o sub do token ao usuário, ao papel e ao município.
import { Module } from "@nestjs/common";
import { ProfilesController } from "./profiles.controller.js";
import { ProfilesRepository } from "./profiles.repository.js";
import { ProfilesService } from "./profiles.service.js";

@Module({
  controllers: [ProfilesController],
  providers: [ProfilesService, ProfilesRepository],
  exports: [ProfilesService],
})
export class ProfilesModule {}
