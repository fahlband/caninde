// Respostas reais do cnpj.ws salvas em test/fixtures/cnpjws/, com dados pessoais mascarados.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { CnpjWsResponse } from "../../src/modules/import/cnpjws/cnpjws.types.js";

export type CnpjWsFixture = "ativa" | "inativa" | "mei";

export function loadCnpjWsFixture(name: CnpjWsFixture): CnpjWsResponse {
  // O Vitest roda com o diretório da API como cwd.
  const path = resolve(process.cwd(), "test/fixtures/cnpjws", `${name}.json`);
  return JSON.parse(readFileSync(path, "utf8")) as CnpjWsResponse;
}
