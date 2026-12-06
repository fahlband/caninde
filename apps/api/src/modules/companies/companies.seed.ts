// Perfis fictícios do seed (HU-02.7): parte das empresas ativas dos segmentos já aparece
// com opt-in, para a busca e as telas terem resultado antes da reivindicação (HU-10).
import type { PrismaClient } from "../../generated/prisma/client.js";
import type { EmpresaFicticia } from "../import/seed/empresas-ficticias.js";
import { CompaniesRepository } from "./companies.repository.js";

// Data fixa, para o seed ser determinístico.
const OPT_IN_EM = new Date("2026-12-01T12:00:00.000Z");

export interface RelatorioPerfis {
  perfis: number;
  comOptIn: number;
}

export async function seedPerfisFicticios(
  prisma: PrismaClient,
  empresas: Iterable<EmpresaFicticia>,
): Promise<RelatorioPerfis> {
  const repository = new CompaniesRepository(prisma);
  const relatorio: RelatorioPerfis = { perfis: 0, comOptIn: 0 };
  for (const { empresa, perfil } of empresas) {
    if (!perfil) {
      continue;
    }
    const criado = await repository.createPerfilSeAusente(empresa.company.cnpj, {
      descricaoCurta: perfil.descricaoCurta,
      whatsapp: perfil.whatsapp,
      horarios: perfil.horarios,
      optInPublico: perfil.optInPublico,
      optInEm: perfil.optInPublico ? OPT_IN_EM : null,
    });
    relatorio.perfis += criado ? 1 : 0;
    relatorio.comOptIn += criado && perfil.optInPublico ? 1 : 0;
  }
  return relatorio;
}
