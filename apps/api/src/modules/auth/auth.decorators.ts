// Decorators de autenticação. `@Authenticated()` marca a rota (ou o controller) que exige token;
// `@CurrentUser()` entrega ao handler o usuário extraído do JWT validado pelo AuthGuard.
import { createParamDecorator, SetMetadata, type ExecutionContext } from "@nestjs/common";
import type { AuthenticatedUser } from "@caninde/shared";
import { UnauthorizedError } from "../../common/errors/index.js";

export const IS_AUTHENTICATED_KEY = "caninde:authenticated";

export const Authenticated = (): ClassDecorator & MethodDecorator =>
  SetMetadata(IS_AUTHENTICATED_KEY, true);

// Requisição HTTP depois do AuthGuard. A identidade vem só daqui, nunca de cabeçalhos do cliente.
export interface AuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthenticatedUser;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user) throw new UnauthorizedError("Autenticação necessária.");
    return user;
  },
);
