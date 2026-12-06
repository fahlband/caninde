// Contratos de autenticação (HU-08.2). Login e cadastro são fluxos do provedor de identidade;
// a API só valida o token e expõe a identidade extraída dele.
import { z } from "zod";

// Usuário autenticado, montado a partir das claims do JWT validado. `email` é nulo quando o
// provedor não envia a claim.
export const authenticatedUserSchema = z
  .object({
    sub: z.string().min(1),
    email: z.string().nullable(),
  })
  .strict();

export type AuthenticatedUser = z.infer<typeof authenticatedUserSchema>;

// Resposta de GET /api/v1/auth/me.
export const authMeResponseSchema = authenticatedUserSchema;

export type AuthMeResponse = z.infer<typeof authMeResponseSchema>;
