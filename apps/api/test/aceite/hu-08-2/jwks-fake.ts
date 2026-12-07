// Provedor de identidade falso para os checks da HU-08.2: publica um JWKS por HTTP
// e assina tokens RS256 com node:crypto, sem depender da biblioteca escolhida pela API.
import { createHmac, createSign, generateKeyPairSync, type KeyObject } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

export const ISSUER = "http://idp.teste/realms/caninde";
export const AUDIENCE = "caninde-api";

export interface ChaveDeTeste {
  kid: string;
  privateKey: KeyObject;
  publicJwk: Record<string, unknown>;
}

export function criarChave(kid: string): ChaveDeTeste {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = publicKey.export({ format: "jwk" });
  return { kid, privateKey, publicJwk: { ...jwk, kid, alg: "RS256", use: "sig" } };
}

export interface JwksFake {
  url: string;
  publicar(chaves: ChaveDeTeste[]): void;
  // Quantas vezes o JWKS foi buscado desde o início.
  buscas(): number;
  fechar(): Promise<void>;
}

// Servidor JWKS cujo conjunto de chaves pode mudar durante o teste (rotação).
export async function iniciarJwks(chaves: ChaveDeTeste[]): Promise<JwksFake> {
  let publicadas = chaves;
  let buscas = 0;
  const server: Server = createServer((_req, res) => {
    buscas++;
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ keys: publicadas.map((c) => c.publicJwk) }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/certs`,
    buscas: () => buscas,
    publicar: (novas) => {
      publicadas = novas;
    },
    fechar: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const b64url = (valor: unknown): string =>
  Buffer.from(typeof valor === "string" ? valor : JSON.stringify(valor)).toString("base64url");

const agora = (): number => Math.floor(Date.now() / 1000);

// Claims de um token válido. Cada teste sobrescreve ou remove (undefined) o que precisar.
export function claimsValidas(extra: Record<string, unknown> = {}): Record<string, unknown> {
  const base: Record<string, unknown> = {
    iss: ISSUER,
    aud: AUDIENCE,
    sub: "4f1c2b9e-0000-4000-8000-000000000001",
    email: "consumidor@caninde.local",
    iat: agora(),
    exp: agora() + 300,
  };
  const claims = { ...base, ...extra };
  for (const [k, v] of Object.entries(claims)) if (v === undefined) delete claims[k];
  return claims;
}

export function assinarRs256(chave: ChaveDeTeste, claims: Record<string, unknown>): string {
  const header = b64url({ alg: "RS256", typ: "JWT", kid: chave.kid });
  const corpo = `${header}.${b64url(claims)}`;
  const assinatura = createSign("RSA-SHA256").update(corpo).sign(chave.privateKey);
  return `${corpo}.${assinatura.toString("base64url")}`;
}

// Ataque de confusão de algoritmo: HS256 assinado com um segredo qualquer.
export function assinarHs256(
  segredo: string,
  kid: string,
  claims: Record<string, unknown>,
): string {
  const corpo = `${b64url({ alg: "HS256", typ: "JWT", kid })}.${b64url(claims)}`;
  const assinatura = createHmac("sha256", segredo).update(corpo).digest("base64url");
  return `${corpo}.${assinatura}`;
}

export function semAssinatura(claims: Record<string, unknown>): string {
  return `${b64url({ alg: "none", typ: "JWT" })}.${b64url(claims)}.`;
}

export const expirado = (): Record<string, unknown> =>
  claimsValidas({ iat: agora() - 3600, exp: agora() - 600 });

// Configura a API para usar o provedor falso, com os nomes de .env.example.
export function configurarAmbiente(jwks: JwksFake): void {
  process.env.AUTH_ISSUER_URL = ISSUER;
  process.env.AUTH_JWKS_URL = jwks.url;
  process.env.AUTH_AUDIENCE = AUDIENCE;
}
