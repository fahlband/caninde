// Casos de ProfilesService que dependem do banco e não estão nos checks de aceite da HU-08.1.
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ConflictError } from "../../src/common/errors/index.js";
import { PrismaClient } from "../../src/generated/prisma/client.js";
import { ProfilesRepository } from "../../src/modules/profiles/profiles.repository.js";
import { ProfilesService } from "../../src/modules/profiles/profiles.service.js";
import {
  applyMigrations,
  startPostgisContainer,
  type TestDatabase,
} from "../support/postgres-container.js";

let database: TestDatabase;
let prisma: PrismaClient;
let service: ProfilesService;

beforeAll(async () => {
  database = await startPostgisContainer();
  applyMigrations(database.databaseUrl);
  prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: database.databaseUrl }),
  });
  service = new ProfilesService(new ProfilesRepository(prisma));
});

afterAll(async () => {
  await prisma?.$disconnect();
  await database?.container.stop();
});

beforeEach(async () => {
  await prisma.user.deleteMany();
});

describe("ProfilesService.getOrCreateProfile", () => {
  it("completa o perfil de um usuário que existe sem perfil", async () => {
    const sub = randomUUID();
    await prisma.user.create({ data: { id: sub, email: "orfa@example.com" } });

    expect(await service.getOrCreateProfile({ sub, email: "orfa@example.com" })).toEqual({
      sub,
      email: "orfa@example.com",
      papel: "CONSUMIDOR",
      municipalityId: null,
    });
  });

  it("trata e-mails que só diferem em maiúsculas como o mesmo e-mail", async () => {
    await service.getOrCreateProfile({ sub: randomUUID(), email: "dona@example.com" });

    await expect(
      service.getOrCreateProfile({ sub: randomUUID(), email: "Dona@Example.com" }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(await prisma.user.count()).toBe(1);
  });

  it("subs diferentes disputando o mesmo e-mail criam uma só conta, e os demais recebem conflito", async () => {
    const resultados = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        service.getOrCreateProfile({ sub: randomUUID(), email: "disputa@example.com" }),
      ),
    );

    const recusas = resultados.filter((resultado) => resultado.status === "rejected");
    expect(recusas).toHaveLength(4);
    for (const { reason } of recusas) expect(reason).toBeInstanceOf(ConflictError);
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.profile.count()).toBe(1);
  });
});
