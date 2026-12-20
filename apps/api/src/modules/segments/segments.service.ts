// Segmento de cada empresa e relatório das que ficam sem segmento (HU-06). A regra de desempate
// está documentada no SegmentsRepository, onde a classificação é calculada.
import { Inject, Injectable } from "@nestjs/common";
import {
  companyIdSchema,
  municipalityIdSchema,
  type RelatorioSegmentos,
  type SegmentoEmpresa,
} from "@caninde/shared";
import { ValidationError } from "../../common/errors/index.js";
import { SegmentsRepository } from "./segments.repository.js";

@Injectable()
export class SegmentsService {
  constructor(@Inject(SegmentsRepository) private readonly repository: SegmentsRepository) {}

  // Devolve null quando nenhum CNAE da empresa está na tabela `segments`.
  async findSegmentoDaEmpresa(companyId: string): Promise<SegmentoEmpresa | null> {
    const parsed = companyIdSchema.safeParse(companyId);
    if (!parsed.success) throw new ValidationError("O id da empresa deve ser um UUID.");
    return this.repository.findSegmentoDaEmpresa(parsed.data);
  }

  // Só empresas do município informado entram no relatório.
  async relatorio(municipalityId: string): Promise<RelatorioSegmentos> {
    const parsed = municipalityIdSchema.safeParse(municipalityId);
    if (!parsed.success) throw new ValidationError("O id do município deve ser um UUID.");
    return this.repository.findRelatorio(parsed.data);
  }
}
