// Supabase Auth de staging e produção (ADR-0002). user_metadata é editável pelo próprio usuário e
// nunca é lido.
import { OidcAuthProvider } from "./oidc-auth.provider.js";

export class SupabaseAuthProvider extends OidcAuthProvider {
  readonly nome = "supabase";
}
