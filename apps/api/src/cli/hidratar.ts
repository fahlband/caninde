// Comando `hidratar` (HU-02.6):
//   pnpm --filter @caninde/api hidratar -- --municipio <codigo_ibge> [--confirmar]
// Sem --confirmar, só lista os CNPJs e mostra a estimativa de consultas.
import "reflect-metadata";
import { resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";
import { AppModule } from "../app.module.js";
import { loadRootEnv } from "../common/config/load-root-env.js";
import { CnpjWsConfigError } from "../modules/import/cnpjws/cnpjws.client.js";
import { parseHidratarArgs } from "../modules/import/hidratar.args.js";
import {
  HidratacaoService,
  type RelatorioHidratacao,
} from "../modules/import/hidratacao.service.js";

// Fora do Git (.gitignore). Vale tanto em src/cli quanto em dist/cli.
const ARQUIVO_ERROS = resolve(__dirname, "../../prisma/seed/erros.txt");

async function main(): Promise<void> {
  loadRootEnv();
  const args = parseHidratarArgs(process.argv.slice(2));
  // Falha antes de abrir uma sincronização que não teria como avançar.
  if (!process.env.CNPJWS_TOKEN) {
    throw new CnpjWsConfigError();
  }

  // Os logs saem pelo mesmo logger pino da API, em JSON.
  const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  try {
    const relatorio = await app
      .get(HidratacaoService)
      .hidratar({ ...args, arquivoErros: ARQUIVO_ERROS });
    process.stdout.write(formatarRelatorio(relatorio));
  } finally {
    await app.close();
  }
}

function formatarRelatorio(relatorio: RelatorioHidratacao): string {
  const linhas = [`Total de CNPJs: ${relatorio.totalCnpjs} (${relatorio.paginas} páginas)`];
  if (!relatorio.confirmado) {
    linhas.push(
      `Estimativa: ${relatorio.estimativaConsultas} consultas a /cnpj.`,
      "Simulação: nada foi gravado. Rode de novo com --confirmar para gravar.",
    );
    return `${linhas.join("\n")}\n`;
  }
  linhas.push(
    `Gravados: ${relatorio.gravados}`,
    `Erros: ${relatorio.erros}`,
    `Sem município: ${relatorio.semMunicipio}`,
  );
  if (relatorio.erros > 0) {
    linhas.push(`CNPJs com erro em ${ARQUIVO_ERROS}`);
  }
  return `${linhas.join("\n")}\n`;
}

main().catch((erro: unknown) => {
  // Só a mensagem: os erros do cnpj.ws nunca trazem o token.
  const mensagem = erro instanceof Error ? erro.message : String(erro);
  process.stderr.write(`hidratar: ${mensagem}\n`);
  process.exitCode = 1;
});
