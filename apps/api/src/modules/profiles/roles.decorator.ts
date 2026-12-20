// `@Roles(...papeis)` restringe a rota (ou o controller inteiro) aos papéis listados (HU-08.3).
// Implica autenticação: marca também a rota como @Authenticated(), então sem token ou com token
// inválido a resposta é 401. O papel conferido é sempre o gravado em `profiles`, nunca um claim do
// token (ADR-0002). Não há herança entre papéis: cada rota lista todos os que aceita.
import { applyDecorators, SetMetadata } from "@nestjs/common";
import type { Papel } from "@caninde/shared";
import { Authenticated } from "../auth/auth.decorators.js";

export const ROLES_KEY = "caninde:roles";

export const Roles = (...papeis: [Papel, ...Papel[]]): ClassDecorator & MethodDecorator =>
  applyDecorators(Authenticated(), SetMetadata(ROLES_KEY, papeis));
