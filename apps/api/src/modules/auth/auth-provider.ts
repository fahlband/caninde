// Porta do provedor de identidade (HU-08.1). Cada provedor (Keycloak local, Supabase em staging e
// produção) tem uma implementação, escolhida por AUTH_PROVIDER. O resto da API usa o AuthService.
import type { AuthenticatedUser } from "@caninde/shared";

export const PROVIDER_NAMES = ["keycloak", "supabase"] as const;

export type ProviderName = (typeof PROVIDER_NAMES)[number];

export interface AuthProvider {
  readonly nome: ProviderName;
  // Devolve só sub e e-mail. O papel e o município vêm de `profiles`, nunca do token (ADR-0002).
  verifyAccessToken(token: string): Promise<AuthenticatedUser>;
}

// Token de injeção da implementação selecionada.
export const AUTH_PROVIDER = Symbol("AUTH_PROVIDER");
