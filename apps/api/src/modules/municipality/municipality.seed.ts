// Seed do município-piloto (HU-02.6): lê prisma/seed/municipio-piloto.json e faz upsert
// por codigo_ibge, com licenciado = true. Rodar de novo não duplica a linha.
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { municipioPilotoSchema } from "@caninde/shared";
import { ValidationError } from "../../common/errors/index.js";
import type { Municipality, PrismaClient } from "../../generated/prisma/client.js";
import { MunicipalityRepository } from "./municipality.repository.js";

// Vale tanto em src/modules/municipality quanto em dist/modules/municipality.
export const MUNICIPIO_PILOTO_PATH = resolve(
  __dirname,
  "../../../prisma/seed/municipio-piloto.json",
);

export async function seedMunicipioPiloto(prisma: PrismaClient): Promise<Municipality> {
  const conteudo: unknown = JSON.parse(await readFile(MUNICIPIO_PILOTO_PATH, "utf8"));
  const resultado = municipioPilotoSchema.safeParse(conteudo);
  if (!resultado.success) {
    throw new ValidationError(`municipio-piloto.json inválido: ${resultado.error.message}`);
  }

  const { codigo_ibge: codigoIbge, nome, uf } = resultado.data;
  return new MunicipalityRepository(prisma).upsertLicenciado({ codigoIbge, nome, uf });
}
