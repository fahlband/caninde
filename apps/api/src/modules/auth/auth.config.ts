// Configuração da validação de tokens (HU-08.2). Os nomes das variáveis estão em .env.example.
// A API conhece só o emissor, o JWKS e a audiência: nenhum segredo compartilhado com o provedor.
import { PROVIDER_NAMES, type ProviderName } from "./auth-provider.js";

export interface AuthConfig {
  issuer: string;
  jwksUrl: URL;
  audience: string;
}

const REQUIRED_VARIABLES = ["AUTH_ISSUER_URL", "AUTH_JWKS_URL", "AUTH_AUDIENCE"] as const;

type AuthVariable = (typeof REQUIRED_VARIABLES)[number];

// Lê e valida as variáveis. Falha com o nome da variável ausente, para o erro de configuração
// ser óbvio na inicialização ou na primeira requisição autenticada.
export function readAuthConfig(env: NodeJS.ProcessEnv): AuthConfig {
  const missing = REQUIRED_VARIABLES.filter((name) => !env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(`Configuração de autenticação incompleta: defina ${missing.join(", ")}.`);
  }
  const value = (name: AuthVariable): string => (env[name] ?? "").trim();
  return {
    issuer: value("AUTH_ISSUER_URL"),
    jwksUrl: new URL(value("AUTH_JWKS_URL")),
    audience: value("AUTH_AUDIENCE"),
  };
}

const DEFAULT_PROVIDER: ProviderName = "keycloak";

// Sem AUTH_PROVIDER, vale o Keycloak do ambiente local. Um valor desconhecido impede a inicialização.
export function readProviderName(env: NodeJS.ProcessEnv): ProviderName {
  const value = env.AUTH_PROVIDER?.trim();
  if (!value) return DEFAULT_PROVIDER;
  const name = PROVIDER_NAMES.find((candidate) => candidate === value);
  if (!name) {
    throw new Error(`AUTH_PROVIDER inválido: "${value}". Use ${PROVIDER_NAMES.join(" ou ")}.`);
  }
  return name;
}
