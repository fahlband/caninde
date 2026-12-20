// HU-08.3: o gateway (OPA) libera cada rota só para os papéis certos e nega o que não está listado.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { iniciarOpa, PAPEIS, type Opa } from "./opa.js";

const TODOS = ["sem login", ...PAPEIS];

let opa: Opa;

beforeAll(async () => {
  opa = await iniciarOpa();
});

afterAll(async () => {
  await opa?.parar();
});

describe("Papéis por rota no gateway", () => {
  it("administração é só do admin da plataforma, mesmo com o caminho disfarçado", async () => {
    expect(await opa.quemPode("GET", "/api/v1/admin/companies")).toEqual(["platform_admin"]);
    for (const caminho of ["/api/v1/ADMIN/companies", "/api/v1/%61dmin/companies"]) {
      for (const papel of ["gestor_prefeitura", "empresa", "consumidor"] as const) {
        expect(await opa.permite("GET", caminho, papel), `${papel} em ${caminho}`).toBe(false);
      }
    }
  });

  it("reivindicar empresa é de consumidor e empresa, não de gestor nem de anônimo", async () => {
    expect(await opa.quemPode("POST", "/api/v1/companies/claim")).toEqual([
      "empresa",
      "consumidor",
    ]);
  });

  it("rota que não está na política é negada para todos os papéis", async () => {
    expect(await opa.quemPode("GET", "/api/v1/rota-nao-listada")).toEqual([]);
    expect(await opa.quemPode("DELETE", "/api/v1/companies/claim")).toEqual([]);
  });

  it("identidade e perfil próprios são de qualquer pessoa logada, só para leitura", async () => {
    for (const caminho of ["/api/v1/auth/me", "/api/v1/profiles/me"]) {
      expect(await opa.quemPode("GET", caminho), caminho).toEqual([...PAPEIS]);
      expect(await opa.quemPode("POST", caminho), caminho).toEqual([]);
    }
  });
});

describe("Busca sem login", () => {
  it("a busca é liberada sem login e com qualquer papel, só para leitura", async () => {
    expect(await opa.quemPode("GET", "/api/v1/search?q=dentista")).toEqual(TODOS);
    expect(await opa.quemPode("POST", "/api/v1/search")).toEqual([]);
  });
});
