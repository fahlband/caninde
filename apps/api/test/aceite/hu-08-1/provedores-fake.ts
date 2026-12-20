// Tokens no formato real de cada provedor para os checks da HU-08.1. O Keycloak assina com RS256 e
// envia realm_access; o Supabase assina com ES256, usa a audiência "authenticated" e envia
// user_metadata, que o próprio usuário pode editar (ADR-0002).
import { createSign, generateKeyPairSync } from "node:crypto";
import {
  assinarRs256,
  criarChave,
  type ChaveDeTeste,
  type JwksFake,
} from "../../aceite/hu-08-2/jwks-fake.js";

export type NomeProvedor = "keycloak" | "supabase";

export interface ProvedorFake {
  nome: NomeProvedor;
  issuer: string;
  audience: string;
  chave: ChaveDeTeste;
  // Mesmo kid da chave publicada, mas outra chave privada: a assinatura não confere.
  chaveFalsa: ChaveDeTeste;
  assinar(chave: ChaveDeTeste, claims: Record<string, unknown>): string;
  claimsProprias: Record<string, unknown>;
}

function criarChaveEs256(kid: string): ChaveDeTeste {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  return { kid, privateKey, publicJwk: { ...jwk, kid, alg: "ES256", use: "sig" } };
}

const b64url = (valor: unknown): string => Buffer.from(JSON.stringify(valor)).toString("base64url");

function assinarEs256(chave: ChaveDeTeste, claims: Record<string, unknown>): string {
  const corpo = `${b64url({ alg: "ES256", typ: "JWT", kid: chave.kid })}.${b64url(claims)}`;
  const assinatura = createSign("SHA256")
    .update(corpo)
    .sign({ key: chave.privateKey, dsaEncoding: "ieee-p1363" });
  return `${corpo}.${assinatura.toString("base64url")}`;
}

export const keycloak: ProvedorFake = {
  nome: "keycloak",
  issuer: "http://localhost:8080/realms/caninde",
  audience: "caninde-api",
  chave: criarChave("kc-1"),
  chaveFalsa: criarChave("kc-1"),
  assinar: assinarRs256,
  claimsProprias: { azp: "caninde-web", realm_access: { roles: ["consumidor"] } },
};

export const supabase: ProvedorFake = {
  nome: "supabase",
  issuer: "https://exemplo.supabase.co/auth/v1",
  audience: "authenticated",
  chave: criarChaveEs256("sb-1"),
  chaveFalsa: criarChaveEs256("sb-1"),
  assinar: assinarEs256,
  claimsProprias: { role: "authenticated", app_metadata: { provider: "email" }, user_metadata: {} },
};

export const PROVEDORES = [keycloak, supabase];

const agora = (): number => Math.floor(Date.now() / 1000);

export function claimsDe(
  provedor: ProvedorFake,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  const claims: Record<string, unknown> = {
    iss: provedor.issuer,
    aud: provedor.audience,
    sub: "4f1c2b9e-0000-4000-8000-000000000001",
    email: "pessoa@example.com",
    iat: agora(),
    exp: agora() + 300,
    ...provedor.claimsProprias,
    ...extra,
  };
  return Object.fromEntries(Object.entries(claims).filter(([, valor]) => valor !== undefined));
}

export const tokenDe = (provedor: ProvedorFake, extra: Record<string, unknown> = {}): string =>
  provedor.assinar(provedor.chave, claimsDe(provedor, extra));

export const expirado = (): Record<string, unknown> => ({
  iat: agora() - 3600,
  exp: agora() - 600,
});

export function configurarProvedor(provedor: ProvedorFake, jwks: JwksFake): void {
  process.env.AUTH_PROVIDER = provedor.nome;
  process.env.AUTH_ISSUER_URL = provedor.issuer;
  process.env.AUTH_JWKS_URL = jwks.url;
  process.env.AUTH_AUDIENCE = provedor.audience;
}
