// Municípios e gestores. Por enquanto, só o repository usado pelo seed do piloto.
import { Module } from "@nestjs/common";
import { MunicipalityRepository } from "./municipality.repository.js";

@Module({
  providers: [MunicipalityRepository],
})
export class MunicipalityModule {}
