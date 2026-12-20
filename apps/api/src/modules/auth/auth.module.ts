// Módulo de autenticação (HU-08.2): validação de tokens OIDC pelo JWKS e mapeamento de claims.
// AUTH_PROVIDER escolhe a implementação do provedor de identidade (HU-08.1).
// O AuthGuard é global (APP_GUARD) e só age nas rotas marcadas com @Authenticated().
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AUTH_PROVIDER, type AuthProvider, type ProviderName } from "./auth-provider.js";
import { readProviderName } from "./auth.config.js";
import { AuthController } from "./auth.controller.js";
import { AuthGuard } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";
import { KeycloakAuthProvider } from "./keycloak-auth.provider.js";
import { SupabaseAuthProvider } from "./supabase-auth.provider.js";

const IMPLEMENTATIONS = {
  keycloak: KeycloakAuthProvider,
  supabase: SupabaseAuthProvider,
} satisfies Record<ProviderName, new (env: NodeJS.ProcessEnv) => AuthProvider>;

// O ambiente é lido ao montar o módulo, não no carregamento do arquivo.
function createAuthProvider(): AuthProvider {
  const env = { ...process.env };
  return new IMPLEMENTATIONS[readProviderName(env)](env);
}

@Module({
  controllers: [AuthController],
  providers: [
    { provide: AUTH_PROVIDER, useFactory: createAuthProvider },
    AuthService,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
