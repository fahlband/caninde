// Rotas de autenticação. Login, cadastro e senha são fluxos do provedor de identidade
// (Keycloak local, Supabase em produção); a API só informa quem é o usuário do token.
import { Controller, Get } from "@nestjs/common";
import { authMeResponseSchema, type AuthenticatedUser, type AuthMeResponse } from "@caninde/shared";
import { Authenticated, CurrentUser } from "./auth.decorators.js";

@Controller("auth")
@Authenticated()
export class AuthController {
  @Get("me")
  me(@CurrentUser() user: AuthenticatedUser): AuthMeResponse {
    return authMeResponseSchema.parse(user);
  }
}
