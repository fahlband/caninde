// Acesso à tabela municipalities.
import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../common/prisma.service.js";
import type { Municipality, PrismaClient } from "../../generated/prisma/client.js";

export interface MunicipioLicenciadoData {
  codigoIbge: string;
  nome: string;
  uf: string;
}

@Injectable()
export class MunicipalityRepository {
  // Aceita o PrismaClient puro para rodar fora do Nest (seed e testes).
  constructor(@Inject(PrismaService) private readonly prisma: PrismaClient) {}

  // Upsert por codigo_ibge: cria o município ou atualiza nome e UF, sempre licenciado.
  async upsertLicenciado(dados: MunicipioLicenciadoData): Promise<Municipality> {
    const data = { ...dados, licenciado: true };
    return this.prisma.municipality.upsert({
      where: { codigoIbge: dados.codigoIbge },
      create: data,
      update: data,
    });
  }
}
