// Guard global (APP_GUARD) das rotas marcadas com @Roles. Roda depois do AuthGuard, que já deixou
// o usuário do JWT em `request.user`. Lê o papel em `profiles` a cada requisição, sem cache: uma
// mudança de papel no banco vale já na próxima chamada. O primeiro acesso cria o perfil de
// consumidor pelo mesmo caminho de GET /profiles/me.
import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Papel } from "@caninde/shared";
import { ForbiddenError, UnauthorizedError } from "../../common/errors/index.js";
import type { AuthenticatedRequest } from "../auth/auth.decorators.js";
import { ProfilesService } from "./profiles.service.js";
import { ROLES_KEY } from "./roles.decorator.js";

const FORBIDDEN_MESSAGE = "Você não tem permissão para acessar este recurso.";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(ProfilesService) private readonly profilesService: ProfilesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowed = this.reflector.getAllAndOverride<readonly Papel[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!allowed) return true;

    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    // Defesa caso a ordem dos guards mude: @Roles nunca libera sem identidade validada.
    if (!user) throw new UnauthorizedError("Autenticação necessária.");

    const { papel } = await this.profilesService.getOrCreateProfile(user);
    if (!allowed.some((role) => role === papel)) throw new ForbiddenError(FORBIDDEN_MESSAGE);
    return true;
  }
}
