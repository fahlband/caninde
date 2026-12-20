// Keycloak do ambiente local (ADR-0003).
import { OidcAuthProvider } from "./oidc-auth.provider.js";

export class KeycloakAuthProvider extends OidcAuthProvider {
  readonly nome = "keycloak";
}
