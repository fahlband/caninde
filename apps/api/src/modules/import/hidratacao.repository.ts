// Acesso ao banco da carga de empresas (qualquer fonte, ADR-0005): municípios, empresas,
// CNAEs e sincronizações.
import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../common/prisma.service.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import type { EmpresaImportada } from "./fonte/empresa-importada.js";

export const TIPO_SINCRONIZACAO = {
  CARGA_INICIAL: "CARGA_INICIAL",
  SEMANAL: "SEMANAL",
} as const;
export type TipoSincronizacao = (typeof TIPO_SINCRONIZACAO)[keyof typeof TIPO_SINCRONIZACAO];

export const STATUS_SINCRONIZACAO = {
  EM_ANDAMENTO: "EM_ANDAMENTO",
  CONCLUIDA: "CONCLUIDA",
  FALHOU: "FALHOU",
} as const;
type StatusFinal = typeof STATUS_SINCRONIZACAO.CONCLUIDA | typeof STATUS_SINCRONIZACAO.FALHOU;

export interface MunicipioHidratacao {
  id: string;
  licenciado: boolean;
}

export interface ContadoresSincronizacao {
  totalCnpjs: number;
  gravados: number;
  erros: number;
}

@Injectable()
export class HidratacaoRepository {
  // Aceita o PrismaClient puro para rodar fora do Nest (comandos e testes).
  constructor(@Inject(PrismaService) private readonly prisma: PrismaClient) {}

  async findMunicipioByCodigoIbge(codigoIbge: string): Promise<MunicipioHidratacao | null> {
    return this.prisma.municipality.findUnique({
      where: { codigoIbge },
      select: { id: true, licenciado: true },
    });
  }

  async findMunicipioIdByCodigoIbge(codigoIbge: string): Promise<string | null> {
    const municipio = await this.prisma.municipality.findUnique({
      where: { codigoIbge },
      select: { id: true },
    });
    return municipio?.id ?? null;
  }

  // A primeira carga concluída do município é a CARGA_INICIAL; as seguintes, SEMANAL.
  async createSincronizacao(municipalityId: string, fonte: string): Promise<string> {
    const anterior = await this.prisma.sincronizacao.findFirst({
      where: { municipalityId, status: STATUS_SINCRONIZACAO.CONCLUIDA },
      select: { id: true },
    });
    const tipo: TipoSincronizacao = anterior
      ? TIPO_SINCRONIZACAO.SEMANAL
      : TIPO_SINCRONIZACAO.CARGA_INICIAL;

    const sincronizacao = await this.prisma.sincronizacao.create({
      data: { municipalityId, tipo, fonte, status: STATUS_SINCRONIZACAO.EM_ANDAMENTO },
      select: { id: true },
    });
    return sincronizacao.id;
  }

  async finishSincronizacao(
    id: string,
    status: StatusFinal,
    contadores: ContadoresSincronizacao,
  ): Promise<void> {
    await this.prisma.sincronizacao.update({
      where: { id },
      data: { status, ...contadores, concluidoEm: new Date() },
    });
  }

  // Uma transação por empresa: upsert por cnpj e troca dos CNAEs pelos da resposta.
  // Não toca em company_profiles, que guarda o que a própria empresa editou.
  // A localização só é gravada quando a fonte a traz; sem ela, a atual é mantida.
  async upsertCompany(
    mapped: EmpresaImportada,
    municipalityId: string | null,
    sincronizadoEm: Date,
  ): Promise<void> {
    const dados = { ...mapped.company, municipalityId, sincronizadoEm };
    const { localizacao } = mapped;

    await this.prisma.$transaction(async (tx) => {
      const company = await tx.company.upsert({
        where: { cnpj: mapped.company.cnpj },
        create: dados,
        update: dados,
        select: { id: true },
      });
      await tx.companyCnae.deleteMany({ where: { companyId: company.id } });
      if (mapped.cnaes.length > 0) {
        await tx.companyCnae.createMany({
          data: mapped.cnaes.map((cnae) => ({ ...cnae, companyId: company.id })),
        });
      }
      if (localizacao) {
        await tx.$executeRaw`
          UPDATE companies
             SET localizacao = ST_SetSRID(
                   ST_MakePoint(${localizacao.longitude}, ${localizacao.latitude}), 4326
                 )::geography
           WHERE id = ${company.id}::uuid`;
      }
    });
  }
}
