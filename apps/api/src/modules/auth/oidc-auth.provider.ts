// Validação de access tokens OIDC (HU-08.2), comum a todos os provedores. A assinatura é conferida
// com as chaves públicas do JWKS; iss, aud, exp e sub são obrigatórios. Este é o único lugar da API
// que conhece a biblioteca de JWT e as claims do provedor.
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { AuthenticatedUser } from "@caninde/shared";
import { UnauthorizedError } from "../../common/errors/index.js";
import { readAuthConfig, type AuthConfig } from "./auth.config.js";
import type { AuthProvider, ProviderName } from "./auth-provider.js";

// Só algoritmos assimétricos: recusa HS256 (confusão de algoritmo) e alg none.
const ALLOWED_ALGORITHMS = ["RS256", "ES256"];

const REQUIRED_CLAIMS = ["iss", "aud", "exp", "sub"];

// Um kid desconhecido força nova leitura do JWKS, para aceitar chaves recém-rotacionadas, mas no
// máximo uma vez a cada 30 segundos: sem esse intervalo, cada token com kid inventado geraria uma
// busca ao provedor (amplificação). Leituras simultâneas são agrupadas pela biblioteca e o conjunto
// fica em cache por 10 minutos.
const JWKS_COOLDOWN_MS = 30 * 1000;
const JWKS_CACHE_MAX_AGE_MS = 10 * 60 * 1000;

const INVALID_TOKEN_MESSAGE = "Sessão inválida ou expirada. Entre novamente.";

interface TokenVerifier {
  config: AuthConfig;
  jwks: ReturnType<typeof createRemoteJWKSet>;
}

export abstract class OidcAuthProvider implements AuthProvider {
  abstract readonly nome: ProviderName;
  private verifier: TokenVerifier | undefined;

  // As variáveis AUTH_* só são validadas na primeira verificação de token.
  constructor(private readonly env: NodeJS.ProcessEnv) {}

  async verifyAccessToken(token: string): Promise<AuthenticatedUser> {
    const { config, jwks } = this.getVerifier();
    const payload = await this.verifySignatureAndClaims(token, config, jwks);
    return mapClaimsToUser(payload);
  }

  private async verifySignatureAndClaims(
    token: string,
    config: AuthConfig,
    jwks: TokenVerifier["jwks"],
  ): Promise<JWTPayload> {
    try {
      const { payload } = await jwtVerify(token, jwks, {
        issuer: config.issuer,
        audience: config.audience,
        algorithms: ALLOWED_ALGORITHMS,
        requiredClaims: REQUIRED_CLAIMS,
      });
      return payload;
    } catch (error) {
      // A causa fica no erro para diagnóstico; a mensagem ao cliente é genérica.
      throw new UnauthorizedError(INVALID_TOKEN_MESSAGE, { cause: error });
    }
  }

  private getVerifier(): TokenVerifier {
    if (this.verifier) return this.verifier;
    const config = readAuthConfig(this.env);
    const jwks = createRemoteJWKSet(config.jwksUrl, {
      cooldownDuration: JWKS_COOLDOWN_MS,
      cacheMaxAge: JWKS_CACHE_MAX_AGE_MS,
    });
    this.verifier = { config, jwks };
    return this.verifier;
  }
}

// Mapeamento das claims do provedor para o usuário da API. Papéis ficam em `profiles`.
function mapClaimsToUser(payload: JWTPayload): AuthenticatedUser {
  if (typeof payload.sub !== "string" || payload.sub.length === 0) {
    throw new UnauthorizedError(INVALID_TOKEN_MESSAGE);
  }
  const email = typeof payload.email === "string" ? payload.email : null;
  return { sub: payload.sub, email };
}
