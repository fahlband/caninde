// Perfil do usuário autenticado. O primeiro acesso cria um consumidor sem município; papel e
// município de um perfil existente nunca mudam pelo login.
import { Inject, Injectable } from "@nestjs/common";
import { identidadePerfilSchema, type AuthenticatedUser, type Papel } from "@caninde/shared";
import { ConflictError, ValidationError } from "../../common/errors/index.js";
import { ProfilesRepository, type UserProfile } from "./profiles.repository.js";

const PAPEL_INICIAL: Papel = "CONSUMIDOR";

@Injectable()
export class ProfilesService {
  constructor(@Inject(ProfilesRepository) private readonly repository: ProfilesRepository) {}

  async getOrCreateProfile(user: AuthenticatedUser): Promise<UserProfile> {
    const identidade = identidadePerfilSchema.safeParse(user);
    if (!identidade.success) {
      throw new ValidationError("Sua conta não tem os dados necessários para criar o perfil.");
    }
    const { sub, email } = identidade.data;

    const existing = await this.repository.findBySub(sub);
    if (existing) return existing;

    const created = await this.repository.createIfAbsent({ sub, email, papel: PAPEL_INICIAL });
    // Não vincula pelo e-mail: isso entregaria a conta existente a outra identidade.
    if (!created) throw new ConflictError("Este e-mail já está em uso por outra conta.");
    return created;
  }
}
