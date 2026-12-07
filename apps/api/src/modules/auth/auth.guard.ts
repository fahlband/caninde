// Guard global (APP_GUARD) das rotas marcadas com @Authenticated(). Exige "Authorization: Bearer
// <token>", valida o token pelo AuthService e guarda o usuário na requisição. Cabeçalhos como
// X-User-Id e X-Roles são ignorados: a identidade vem só do JWT.
import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { UnauthorizedError } from "../../common/errors/index.js";
import { IS_AUTHENTICATED_KEY, type AuthenticatedRequest } from "./auth.decorators.js";
import { AuthService } from "./auth.service.js";

const BEARER_PATTERN = /^Bearer\s+(\S+)$/i;

const MISSING_TOKEN_MESSAGE = "Autenticação necessária.";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.requiresAuthentication(context)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = extractBearerToken(request.headers.authorization);
    request.user = await this.authService.verifyAccessToken(token);
    return true;
  }

  private requiresAuthentication(context: ExecutionContext): boolean {
    return (
      this.reflector.getAllAndOverride<boolean | undefined>(IS_AUTHENTICATED_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) === true
    );
  }
}

function extractBearerToken(header: string | string[] | undefined): string {
  const match = typeof header === "string" ? BEARER_PATTERN.exec(header) : null;
  const token = match?.[1];
  if (!token) throw new UnauthorizedError(MISSING_TOKEN_MESSAGE);
  return token;
}
