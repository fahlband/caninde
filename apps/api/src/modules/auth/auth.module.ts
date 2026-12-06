// Módulo de autenticação (HU-08.2): validação de tokens OIDC pelo JWKS e mapeamento de claims.
// O AuthGuard é global (APP_GUARD) e só age nas rotas marcadas com @Authenticated().
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthController } from "./auth.controller.js";
import { AuthGuard } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";

@Module({
  controllers: [AuthController],
  providers: [AuthService, { provide: APP_GUARD, useClass: AuthGuard }],
  exports: [AuthService],
})
export class AuthModule {}
