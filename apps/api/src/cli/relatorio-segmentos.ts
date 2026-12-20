// Comando `segmentos:relatorio` (HU-06):
//   pnpm --filter @caninde/api segmentos:relatorio -- --codigo-ibge <codigo_ibge>
// Mostra quantas empresas do município ficaram sem segmento, agrupadas pelo CNAE principal, e
// lista os CNPJs delas. Só lê o banco.
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { RelatorioSegmentos } from "@caninde/shared";
import { Logger } from "nestjs-pino";
import { AppModule } from "../app.module.js";
import { loadRootEnv } from "../common/config/load-root-env.js";
import { MunicipalityService } from "../modules/municipality/municipality.service.js";
import { parseRelatorioSegmentosArgs } from "../modules/segments/relatorio-segmentos.args.js";
import { SegmentsService } from "../modules/segments/segments.service.js";

const SEM_CNAE_PRINCIPAL = "(sem CNAE principal)";

async function main(): Promise<void> {
  loadRootEnv();
  const { codigoIbge } = parseRelatorioSegmentosArgs(process.argv.slice(2));

  // Os logs saem pelo mesmo logger pino da API, em JSON.
  const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  try {
    const municipio = await app.get(MunicipalityService).findByCodigoIbge(codigoIbge);
    const relatorio = await app.get(SegmentsService).relatorio(municipio.id);
    const titulo = `Município: ${municipio.nome}/${municipio.uf} (${municipio.codigoIbge})`;
    process.stdout.write(formatarRelatorio(titulo, relatorio));
  } finally {
    await app.close();
  }
}

function formatarRelatorio(titulo: string, relatorio: RelatorioSegmentos): string {
  const linhas = [
    titulo,
    `Total de empresas: ${relatorio.total}`,
    `Sem segmento: ${relatorio.semSegmento}`,
  ];
  if (relatorio.porCnae.length > 0) {
    linhas.push("", "Sem segmento por CNAE principal:");
    for (const { codigo, descricao, empresas } of relatorio.porCnae) {
      const cnae = codigo === null ? SEM_CNAE_PRINCIPAL : `${codigo} ${descricao ?? ""}`.trim();
      linhas.push(`  ${empresas}\t${cnae}`);
    }
  }
  if (relatorio.cnpjs.length > 0) {
    linhas.push("", "CNPJs sem segmento:", ...relatorio.cnpjs.map((cnpj) => `  ${cnpj}`));
  }
  return `${linhas.join("\n")}\n`;
}

main().catch((erro: unknown) => {
  const mensagem = erro instanceof Error ? erro.message : String(erro);
  process.stderr.write(`segmentos:relatorio: ${mensagem}\n`);
  process.exitCode = 1;
});
