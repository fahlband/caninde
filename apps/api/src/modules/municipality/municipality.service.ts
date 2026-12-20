// Leitura de municípios (HU-08.4). Papel e município vêm só do perfil gravado em `profiles`, lido a
// cada chamada: nada do token, de cabeçalhos ou da query amplia o acesso, e uma troca de município
// no banco vale na próxima requisição. A checagem fica aqui, e não só na rota, para valer também
// para quem chama o service diretamente.
import { Inject, Injectable } from "@nestjs/common";
import {
  codigoIbgeSchema,
  municipalityIdSchema,
  type AuthenticatedUser,
  type MunicipalityResponse,
  type Papel,
} from "@caninde/shared";
import { ForbiddenError, NotFoundError, ValidationError } from "../../common/errors/index.js";
import { ProfilesService } from "../profiles/profiles.service.js";
import { MunicipalityRepository } from "./municipality.repository.js";

const ADMIN: Papel = "ADMIN_PLATAFORMA";
const GESTOR: Papel = "GESTOR_PREFEITURA";
// Mesma mensagem para município alheio e inexistente: o gestor não descobre quais existem.
const FORBIDDEN_MESSAGE = "Você não tem permissão para acessar este município.";

@Injectable()
export class MunicipalityService {
  constructor(
    @Inject(MunicipalityRepository) private readonly repository: MunicipalityRepository,
    @Inject(ProfilesService) private readonly profilesService: ProfilesService,
  ) {}

  // Admin da plataforma lê qualquer município (404 no inexistente). Gestor lê só o próprio, e
  // recebe 403 em qualquer outro id, exista ou não. Os demais papéis são recusados.
  async getMunicipality(user: AuthenticatedUser, id: string): Promise<MunicipalityResponse> {
    const parsed = municipalityIdSchema.safeParse(id);
    if (!parsed.success) throw new ValidationError("O id do município deve ser um UUID.");
    const municipalityId = parsed.data;

    const profile = await this.profilesService.getOrCreateProfile(user);
    const isAdmin = profile.papel === ADMIN;
    const isOwnMunicipality = profile.papel === GESTOR && profile.municipalityId === municipalityId;
    if (!isAdmin && !isOwnMunicipality) throw new ForbiddenError(FORBIDDEN_MESSAGE);

    const municipality = await this.repository.findById(municipalityId);
    if (municipality) return municipality;
    // Só o admin chega aqui sem o município existir; o gestor já foi recusado acima, salvo se o
    // município do perfil tiver sumido, e aí a resposta continua sendo 403.
    if (isAdmin) throw new NotFoundError("Município não encontrado.");
    throw new ForbiddenError(FORBIDDEN_MESSAGE);
  }

  // Para comandos de linha (sem usuário): acha o município pelo código IBGE.
  async findByCodigoIbge(codigoIbge: string): Promise<MunicipalityResponse> {
    const parsed = codigoIbgeSchema.safeParse(codigoIbge);
    if (!parsed.success)
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Código IBGE inválido.");
    const municipality = await this.repository.findByCodigoIbge(parsed.data);
    if (!municipality) throw new NotFoundError(`Município ${parsed.data} não cadastrado.`);
    return municipality;
  }
}
