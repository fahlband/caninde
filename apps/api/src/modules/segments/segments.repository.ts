// Classificação das empresas por segmento (HU-06), calculada na consulta a partir de
// `company_cnaes` e da tabela `segments`. Nada é gravado em `companies`: segmento novo, CNAE
// alterado na tabela ou CNAEs alterados na empresa valem na próxima consulta.
//
// Regra de desempate (uma empresa tem no máximo um segmento):
//   1. o CNAE principal vence: se ele estiver em algum segmento, é esse;
//   2. senão, vale o CNAE secundário mapeado;
//   3. entre segmentos candidatos, vence a menor `segments.ordem` (e depois o `slug`, para ser
//      determinístico), nunca a ordem de cadastro dos CNAEs;
//   4. sem CNAE mapeado, ou sem CNAE nenhum, a empresa fica sem segmento.
import { Inject, Injectable } from "@nestjs/common";
import type { CnaeSemSegmento, RelatorioSegmentos, SegmentoEmpresa } from "@caninde/shared";
import { PrismaService } from "../../common/prisma.service.js";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";

interface ContagemSegmentos {
  total: number;
  semSegmento: number;
}

// Um CNAE da empresa pertence a um segmento quando o código está no array JSONB `segments.cnaes`.
const CNAE_NO_SEGMENTO = Prisma.sql`s.cnaes @> jsonb_build_array(cc.codigo)`;

@Injectable()
export class SegmentsRepository {
  // Aceita o PrismaClient puro para rodar fora do Nest (comandos e testes).
  constructor(@Inject(PrismaService) private readonly prisma: PrismaClient) {}

  async findSegmentoDaEmpresa(companyId: string): Promise<SegmentoEmpresa | null> {
    const linhas = await this.prisma.$queryRaw<SegmentoEmpresa[]>`
      SELECT s.id::text AS id, s.slug, s.nome, s.ordem::int AS ordem
      FROM company_cnaes cc
      JOIN segments s ON ${CNAE_NO_SEGMENTO}
      WHERE cc.company_id = ${companyId}::uuid
      ORDER BY cc.principal DESC, s.ordem ASC, s.slug ASC
      LIMIT 1`;
    return linhas[0] ?? null;
  }

  // As três consultas leem o mesmo instantâneo do banco, para as contagens fecharem entre si
  // (semSegmento = soma de porCnae = quantidade de cnpjs).
  async findRelatorio(municipalityId: string): Promise<RelatorioSegmentos> {
    const [contagens, porCnae, cnpjs] = await this.prisma.$transaction(
      [
        this.countEmpresas(municipalityId),
        this.countSemSegmentoPorCnae(municipalityId),
        this.findCnpjsSemSegmento(municipalityId),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    const contagem = contagens[0] ?? { total: 0, semSegmento: 0 };
    return { ...contagem, porCnae, cnpjs: cnpjs.map(({ cnpj }) => cnpj) };
  }

  private countEmpresas(municipalityId: string): Prisma.PrismaPromise<ContagemSegmentos[]> {
    return this.prisma.$queryRaw<ContagemSegmentos[]>`
      SELECT count(*)::int AS total,
             count(*) FILTER (WHERE NOT ${this.temSegmento()})::int AS "semSegmento"
      FROM companies c
      WHERE c.municipality_id = ${municipalityId}::uuid`;
  }

  // Empresas sem segmento agrupadas pelo CNAE principal, da maior contagem para a menor.
  private countSemSegmentoPorCnae(municipalityId: string): Prisma.PrismaPromise<CnaeSemSegmento[]> {
    return this.prisma.$queryRaw<CnaeSemSegmento[]>`
      SELECT p.codigo, p.descricao, count(*)::int AS empresas
      FROM companies c
      LEFT JOIN LATERAL (
        SELECT pc.codigo, pc.descricao
        FROM company_cnaes pc
        WHERE pc.company_id = c.id AND pc.principal
        ORDER BY pc.codigo
        LIMIT 1
      ) p ON true
      WHERE c.municipality_id = ${municipalityId}::uuid AND NOT ${this.temSegmento()}
      GROUP BY p.codigo, p.descricao
      ORDER BY empresas DESC, p.codigo ASC NULLS LAST`;
  }

  private findCnpjsSemSegmento(municipalityId: string): Prisma.PrismaPromise<{ cnpj: string }[]> {
    return this.prisma.$queryRaw<{ cnpj: string }[]>`
      SELECT c.cnpj
      FROM companies c
      WHERE c.municipality_id = ${municipalityId}::uuid AND NOT ${this.temSegmento()}
      ORDER BY c.cnpj`;
  }

  // Verdadeiro quando algum CNAE da empresa `c` está em algum segmento.
  private temSegmento(): Prisma.Sql {
    return Prisma.sql`EXISTS (
      SELECT 1 FROM company_cnaes cc JOIN segments s ON ${CNAE_NO_SEGMENTO}
      WHERE cc.company_id = c.id
    )`;
  }
}
