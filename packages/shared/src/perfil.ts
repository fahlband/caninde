// Contratos do perfil do usuário (HU-08.1). Papel e município vêm da tabela `profiles`, nunca do
// token (ADR-0002).
import { z } from "zod";

// Mesmos valores do CHECK da coluna profiles.papel.
export const papelSchema = z.enum([
  "ADMIN_PLATAFORMA",
  "GESTOR_PREFEITURA",
  "EMPRESA",
  "CONSUMIDOR",
]);

export type Papel = z.infer<typeof papelSchema>;

// Identidade exigida para criar o perfil: `users.id` é UUID e `users.email` é obrigatório e único.
// O e-mail fica em minúsculas para que a unicidade não dependa de maiúsculas.
export const identidadePerfilSchema = z
  .object({
    sub: z.guid(),
    email: z.string().trim().toLowerCase().min(1),
  })
  .strict();

export type IdentidadePerfil = z.infer<typeof identidadePerfilSchema>;

// Resposta de GET /api/v1/profiles/me.
export const profileMeResponseSchema = z
  .object({
    sub: z.guid(),
    email: z.string(),
    papel: papelSchema,
    municipalityId: z.guid().nullable(),
  })
  .strict();

export type ProfileMeResponse = z.infer<typeof profileMeResponseSchema>;
