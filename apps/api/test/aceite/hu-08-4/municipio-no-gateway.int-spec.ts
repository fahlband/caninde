// HU-08.4: o gateway libera as rotas de município só para gestor e admin da plataforma.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { iniciarOpa, type Opa } from "./opa.js";

const ROTA = "/api/v1/municipalities/4f1c2b9e-0000-4000-8000-000000000009";

let opa: Opa;

beforeAll(async () => {
  opa = await iniciarOpa();
});

afterAll(async () => {
  await opa?.parar();
});

describe("Rotas de município no gateway", () => {
  it("leitura só para gestor e admin da plataforma; escrita para ninguém", async () => {
    expect(await opa.quemPode("GET", ROTA)).toEqual(["platform_admin", "gestor_prefeitura"]);
    expect(await opa.quemPode("DELETE", ROTA)).toEqual([]);
  });
});
