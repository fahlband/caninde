// Configuração da validação de tokens (HU-08.2). Os nomes das variáveis estão em .env.example.
// A API conhece só o emissor, o JWKS e a audiência: nenhum segredo compartilhado com o provedor.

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
