// Rotas de município (HU-08.4). Só gestor da prefeitura e admin da plataforma, cada um listado
// explicitamente (sem herança entre papéis). A checagem do município fica no service.
import { Controller, Get, Inject, Param } from "@nestjs/common";
import {
  municipalityIdSchema,
  municipalityResponseSchema,
  type AuthenticatedUser,
  type MunicipalityResponse,
} from "@caninde/shared";
import { ValidationError } from "../../common/errors/index.js";
import { CurrentUser } from "../auth/auth.decorators.js";
import { Roles } from "../profiles/roles.decorator.js";
import { MunicipalityService } from "./municipality.service.js";

@Controller("municipalities")
export class MunicipalityController {
  constructor(
    @Inject(MunicipalityService) private readonly municipalityService: MunicipalityService,
  ) {}

  @Get(":id")
  @Roles("GESTOR_PREFEITURA", "ADMIN_PLATAFORMA")
  async getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
  ): Promise<MunicipalityResponse> {
    const parsed = municipalityIdSchema.safeParse(id);
    if (!parsed.success) throw new ValidationError("O id do município deve ser um UUID.");
    return municipalityResponseSchema.parse(
      await this.municipalityService.getMunicipality(user, parsed.data),
    );
  }
}
