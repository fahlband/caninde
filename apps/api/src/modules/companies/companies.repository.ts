// Acesso às tabelas companies e company_profiles.
import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../common/prisma.service.js";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";

export interface PerfilData {
  descricaoCurta: string | null;
  whatsapp: string | null;
  horarios: Prisma.InputJsonObject | null;
  optInPublico: boolean;
  optInEm: Date | null;
}

@Injectable()
export class CompaniesRepository {
  // Aceita o PrismaClient puro para rodar fora do Nest (seed e testes).
  constructor(@Inject(PrismaService) private readonly prisma: PrismaClient) {}

  // Cria o perfil só se a empresa ainda não tiver um: nunca sobrescreve o que foi editado.
  // Devolve false quando o CNPJ não está em companies.
  async createPerfilSeAusente(cnpj: string, perfil: PerfilData): Promise<boolean> {
    const company = await this.prisma.company.findUnique({ where: { cnpj }, select: { id: true } });
    if (!company) {
      return false;
    }
    const { horarios, ...resto } = perfil;
    await this.prisma.companyProfile.upsert({
      where: { companyId: company.id },
      create: { companyId: company.id, ...resto, ...(horarios ? { horarios } : {}) },
      update: {},
    });
    return true;
  }
}
