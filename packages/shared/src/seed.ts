// Argumentos do comando `db:seed` (HU-02.7, ADR-0005).
import { z } from "zod";

export const SEED_QUANTIDADE_PADRAO = 300;
export const SEED_QUANTIDADE_MAXIMA = 5000;

export const seedArgsSchema = z
  .object({
    // Empresas fictícias do município-piloto. Ignorado com `semEmpresas`.
    quantidade: z
      .number()
      .int("A quantidade deve ser um número inteiro.")
      .min(1, "A quantidade deve ser pelo menos 1.")
      .max(SEED_QUANTIDADE_MAXIMA, `A quantidade deve ser no máximo ${SEED_QUANTIDADE_MAXIMA}.`),
    // Só cadastra o município-piloto.
    semEmpresas: z.boolean(),
  })
  .strict();

export type SeedArgs = z.infer<typeof seedArgsSchema>;
