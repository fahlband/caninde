// Ponto único de validação de tokens da API: delega ao provedor selecionado por AUTH_PROVIDER.
import { Inject, Injectable } from "@nestjs/common";
import type { AuthenticatedUser } from "@caninde/shared";
import { AUTH_PROVIDER, type AuthProvider } from "./auth-provider.js";

@Injectable()
export class AuthService {
  constructor(@Inject(AUTH_PROVIDER) private readonly provider: AuthProvider) {}

  async verifyAccessToken(token: string): Promise<AuthenticatedUser> {
    return this.provider.verifyAccessToken(token);
  }
}
