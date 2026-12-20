// Lê os argumentos do comando `segmentos:relatorio`:
//   pnpm --filter @caninde/api segmentos:relatorio -- --codigo-ibge <codigo_ibge>
import { parseArgs } from "node:util";
import { type RelatorioSegmentosArgs, relatorioSegmentosArgsSchema } from "@caninde/shared";
import { ValidationError } from "../../common/errors/index.js";

// O pnpm repassa o separador `--` para o script; ele não é argumento do comando.
const PNPM_SEPARATOR = "--";

export const RELATORIO_SEGMENTOS_USO =
  "Uso: pnpm --filter @caninde/api segmentos:relatorio -- --codigo-ibge <codigo_ibge>";

export function parseRelatorioSegmentosArgs(argv: readonly string[]): RelatorioSegmentosArgs {
  const args = argv[0] === PNPM_SEPARATOR ? argv.slice(1) : [...argv];
  const opcoes = lerOpcoes(args);

  const resultado = relatorioSegmentosArgsSchema.safeParse({ codigoIbge: opcoes["codigo-ibge"] });
  if (!resultado.success) {
    const motivo = resultado.error.issues.map((issue) => issue.message).join(" ");
    throw new ValidationError(`${motivo} ${RELATORIO_SEGMENTOS_USO}`);
  }
  return resultado.data;
}

function lerOpcoes(args: string[]): { "codigo-ibge"?: string } {
  try {
    return parseArgs({
      args,
      strict: true,
      allowPositionals: false,
      options: { "codigo-ibge": { type: "string" } },
    }).values;
  } catch (erro) {
    // parseArgs lança TypeError para opção desconhecida, valor ausente ou posicional.
    throw new ValidationError(`Argumentos inválidos. ${RELATORIO_SEGMENTOS_USO}`, { cause: erro });
  }
}
