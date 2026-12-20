// Rotas do perfil do usuário autenticado.
import { Controller, Get, Inject } from "@nestjs/common";
import {
  profileMeResponseSchema,
  type AuthenticatedUser,
  type ProfileMeResponse,
} from "@caninde/shared";
import { Authenticated, CurrentUser } from "../auth/auth.decorators.js";
import { ProfilesService } from "./profiles.service.js";

@Controller("profiles")
@Authenticated()
export class ProfilesController {
  constructor(@Inject(ProfilesService) private readonly profilesService: ProfilesService) {}

  @Get("me")
  async me(@CurrentUser() user: AuthenticatedUser): Promise<ProfileMeResponse> {
    return profileMeResponseSchema.parse(await this.profilesService.getOrCreateProfile(user));
  }
}
