// Contratos da classificação de empresas por segmento (HU-06).
import { z } from "zod";
import { codigoIbgeSchema } from "./municipio.js";

// Id de uma empresa (`companies.id`), em minúsculas como o PostgreSQL devolve.
export const companyIdSchema = z.guid().transform((id) => id.toLowerCase());

export type CompanyId = z.infer<typeof companyIdSchema>;

// Segmento de uma empresa, calculado a partir dos CNAEs e da tabela `segments`.
export const segmentoEmpresaSchema = z
  .object({
    id: z.guid(),
    slug: z.string(),
    nome: z.string(),
    ordem: z.number().int(),
  })
  .strict();

export type SegmentoEmpresa = z.infer<typeof segmentoEmpresaSchema>;

// Empresas sem segmento agrupadas pelo CNAE principal. Sem CNAE principal: código e descrição nulos.
export const cnaeSemSegmentoSchema = z
  .object({
    codigo: z.string().nullable(),
    descricao: z.string().nullable(),
    empresas: z.number().int().nonnegative(),
  })
  .strict();

export type CnaeSemSegmento = z.infer<typeof cnaeSemSegmentoSchema>;

// Relatório das empresas de um município que não caem em nenhum segmento.
export const relatorioSegmentosSchema = z
  .object({
    total: z.number().int().nonnegative(),
    semSegmento: z.number().int().nonnegative(),
    porCnae: z.array(cnaeSemSegmentoSchema),
    cnpjs: z.array(z.string()),
  })
  .strict();

export type RelatorioSegmentos = z.infer<typeof relatorioSegmentosSchema>;

// Argumentos do comando `segmentos:relatorio`.
export const relatorioSegmentosArgsSchema = z
  .object({
    codigoIbge: codigoIbgeSchema,
  })
  .strict();

export type RelatorioSegmentosArgs = z.infer<typeof relatorioSegmentosArgsSchema>;
