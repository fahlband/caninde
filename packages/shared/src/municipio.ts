// Contratos de município e da hidratação pelo cnpj.ws (HU-02.6).
import { z } from "zod";

// Código do município no IBGE: 7 dígitos, sem pontuação (ex.: 2806701, São Cristóvão/SE).
export const codigoIbgeSchema = z
  .string()
  .regex(/^\d{7}$/, "O código IBGE do município deve ter 7 dígitos.");

export const ufSchema = z.string().regex(/^[A-Z]{2}$/, "A UF deve ter 2 letras maiúsculas.");

// Formato de apps/api/prisma/seed/municipio-piloto.json.
export const municipioPilotoSchema = z
  .object({
    codigo_ibge: codigoIbgeSchema,
    uf: ufSchema,
    nome: z.string().trim().min(1),
  })
  .strict();

export type MunicipioPiloto = z.infer<typeof municipioPilotoSchema>;

// Argumentos do comando `hidratar`. Sem `confirmar`, o comando só lista e estima.
export const hidratarArgsSchema = z
  .object({
    codigoIbge: codigoIbgeSchema,
    confirmar: z.boolean(),
  })
  .strict();

export type HidratarArgs = z.infer<typeof hidratarArgsSchema>;

// Parâmetro `:id` das rotas de município (HU-08.4). Em minúsculas, para comparar com o
// `municipality_id` do perfil, que o PostgreSQL devolve assim.
export const municipalityIdSchema = z.guid().transform((id) => id.toLowerCase());

export type MunicipalityId = z.infer<typeof municipalityIdSchema>;

// Resposta de GET /api/v1/municipalities/:id. Só os campos públicos do município.
export const municipalityResponseSchema = z
  .object({
    id: z.guid(),
    codigoIbge: codigoIbgeSchema,
    nome: z.string(),
    uf: ufSchema,
  })
  .strict();

export type MunicipalityResponse = z.infer<typeof municipalityResponseSchema>;
