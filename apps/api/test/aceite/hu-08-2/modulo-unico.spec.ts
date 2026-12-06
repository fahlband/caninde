// HU-08.2: a validação do token e o mapeamento de claims ficam só no módulo auth,
// e a API não implementa login nem cadastro (fluxos do provedor de identidade).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(process.cwd(), "src");
const AUTH_DIR = join(SRC, "modules", "auth");
const BIBLIOTECAS_JWT = /from\s+["'](jose|jsonwebtoken|jwks-rsa|passport-jwt|@nestjs\/jwt)["']/;
const CLAIMS_DO_PROVEDOR = /realm_access|user_metadata|app_metadata/;

function listarTs(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (nome === "generated") return [];
    if (statSync(caminho).isDirectory()) return listarTs(caminho);
    return /\.ts$/.test(nome) && !/\.spec\.ts$/.test(nome) ? [caminho] : [];
  });
}

const arquivos = listarTs(SRC);
const dentroDoAuth = (f: string): boolean => f.startsWith(AUTH_DIR);

describe("Mapeamento de claims num único módulo auth", () => {
  it("a biblioteca de JWT é usada dentro de modules/auth e em nenhum outro lugar de src", () => {
    const usam = arquivos.filter((f) => BIBLIOTECAS_JWT.test(readFileSync(f, "utf8")));

    expect(usam.filter(dentroDoAuth).length).toBeGreaterThan(0);
    expect(usam.filter((f) => !dentroDoAuth(f)).map((f) => relative(SRC, f))).toEqual([]);
  });

  it("nenhum arquivo fora de modules/auth lê claims específicas do provedor", () => {
    const fora = arquivos
      .filter((f) => !dentroDoAuth(f))
      .filter((f) => CLAIMS_DO_PROVEDOR.test(readFileSync(f, "utf8")))
      .map((f) => relative(SRC, f));

    expect(arquivos.some(dentroDoAuth)).toBe(true);
    expect(fora).toEqual([]);
  });
});

describe("Login e cadastro são do provedor de identidade", () => {
  it("o módulo auth não declara rotas de login, cadastro ou senha nem guarda hash de senha", () => {
    const codigoAuth = arquivos.filter(dentroDoAuth).map((f) => readFileSync(f, "utf8"));

    expect(codigoAuth.length).toBeGreaterThan(0);
    for (const codigo of codigoAuth) {
      expect(codigo).not.toMatch(
        /@(Post|Put|Patch)\(\s*["'][^"']*(login|signup|sign-up|register|password|senha)/i,
      );
      expect(codigo).not.toMatch(/bcrypt|argon2|passwordHash|password_hash/i);
    }
  });
});
