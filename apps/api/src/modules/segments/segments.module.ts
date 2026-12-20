// Segmentos (HU-06): classifica as empresas pelos CNAEs, tendo a tabela `segments` como única
// fonte. A busca (HU-15) e o painel usam o SegmentsService exportado.
import { Module } from "@nestjs/common";
import { SegmentsRepository } from "./segments.repository.js";
import { SegmentsService } from "./segments.service.js";

@Module({
  providers: [SegmentsRepository, SegmentsService],
  exports: [SegmentsService],
})
export class SegmentsModule {}
