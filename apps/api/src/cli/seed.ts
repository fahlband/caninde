// Seed do banco (`pnpm --filter @caninde/api db:seed`, também usado por `prisma db seed`).
// Por enquanto, só o município-piloto. Os segmentos entram por migração.
import { PrismaPg } from "@prisma/adapter-pg";
import { loadRootEnv } from "../common/config/load-root-env.js";
import { PrismaClient } from "../generated/prisma/client.js";
import { seedMunicipioPiloto } from "../modules/municipality/municipality.seed.js";

async function main(): Promise<void> {
  loadRootEnv();
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL não definida. Veja .env.example.");
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const piloto = await seedMunicipioPiloto(prisma);
    process.stdout.write(
      `Município-piloto: ${piloto.nome}/${piloto.uf} (${piloto.codigoIbge}), licenciado.\n`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((erro: unknown) => {
  const mensagem = erro instanceof Error ? erro.message : String(erro);
  process.stderr.write(`db:seed: ${mensagem}\n`);
  process.exitCode = 1;
});
