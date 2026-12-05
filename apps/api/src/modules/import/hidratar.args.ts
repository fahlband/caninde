// Lê os argumentos do comando `hidratar`:
//   pnpm --filter @caninde/api hidratar -- --municipio <codigo_ibge> [--confirmar]
import { parseArgs } from "node:util";
import { type HidratarArgs, hidratarArgsSchema } from "@caninde/shared";
import { ValidationError } from "../../common/errors/index.js";

// O pnpm repassa o separador `--` para o script; ele não é argumento do comando.
const PNPM_SEPARATOR = "--";

export const HIDRATAR_USO =
  "Uso: pnpm --filter @caninde/api hidratar -- --municipio <codigo_ibge> [--confirmar]";

export function parseHidratarArgs(argv: readonly string[]): HidratarArgs {
  const args = argv[0] === PNPM_SEPARATOR ? argv.slice(1) : [...argv];
  const opcoes = lerOpcoes(args);

  const resultado = hidratarArgsSchema.safeParse({
    codigoIbge: opcoes.municipio,
    confirmar: opcoes.confirmar ?? false,
  });
  if (!resultado.success) {
    const motivo = resultado.error.issues.map((issue) => issue.message).join(" ");
    throw new ValidationError(`${motivo} ${HIDRATAR_USO}`);
  }
  return resultado.data;
}

function lerOpcoes(args: string[]): { municipio?: string; confirmar?: boolean } {
  try {
    return parseArgs({
      args,
      strict: true,
      allowPositionals: false,
      options: {
        municipio: { type: "string" },
        confirmar: { type: "boolean" },
      },
    }).values;
  } catch (erro) {
    // parseArgs lança TypeError para opção desconhecida, valor ausente ou posicional.
    throw new ValidationError(`Argumentos inválidos. ${HIDRATAR_USO}`, { cause: erro });
  }
}
