// Seed do banco (`pnpm --filter @caninde/api db:seed`, também usado por `prisma db seed`).
// Cadastra o município-piloto e carrega empresas fictícias pela porta FonteEmpresas
// (ADR-0005), com perfis de exemplo. Os segmentos entram por migração.
//   pnpm --filter @caninde/api db:seed [-- --quantidade <n>] [--sem-empresas]
import { PrismaPg } from "@prisma/adapter-pg";
import { loadRootEnv } from "../common/config/load-root-env.js";
import { PrismaClient } from "../generated/prisma/client.js";
import { seedPerfisFicticios } from "../modules/companies/companies.seed.js";
import { CargaEmpresasService } from "../modules/import/carga-empresas.service.js";
import { HidratacaoRepository } from "../modules/import/hidratacao.repository.js";
import { gerarEmpresasFicticias } from "../modules/import/seed/empresas-ficticias.js";
import { assertSeedPermitido, parseSeedArgs } from "../modules/import/seed/seed.args.js";
import { SeedFonte } from "../modules/import/seed/seed.fonte.js";
import { seedMunicipioPiloto } from "../modules/municipality/municipality.seed.js";

async function main(): Promise<void> {
  loadRootEnv();
  assertSeedPermitido(process.env);
  const args = parseSeedArgs(process.argv.slice(2));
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
    if (args.semEmpresas) {
      return;
    }

    const opcoes = { cidadeNome: piloto.nome, uf: piloto.uf, quantidade: args.quantidade };
    const carga = new CargaEmpresasService(new HidratacaoRepository(prisma));
    const relatorio = await carga.carregar(new SeedFonte(opcoes), {
      codigoIbge: piloto.codigoIbge,
      confirmar: true,
    });
    const perfis = await seedPerfisFicticios(
      prisma,
      gerarEmpresasFicticias({ ...opcoes, codigoIbge: piloto.codigoIbge }),
    );
    process.stdout.write(
      `Empresas fictícias: ${relatorio.gravados} gravadas, ${relatorio.erros} erros.\n` +
        `Perfis: ${perfis.perfis}, ${perfis.comOptIn} com opt-in.\n`,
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
