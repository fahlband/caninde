// Lê os argumentos do comando `db:seed`:
//   pnpm --filter @caninde/api db:seed [-- --quantidade <n>] [--sem-empresas]
import { parseArgs } from "node:util";
import { SEED_QUANTIDADE_PADRAO, type SeedArgs, seedArgsSchema } from "@caninde/shared";
import { ValidationError } from "../../../common/errors/index.js";

const PNPM_SEPARATOR = "--";
const AMBIENTE_PRODUCAO = "production";

export const SEED_USO =
  "Uso: pnpm --filter @caninde/api db:seed [-- --quantidade <n>] [--sem-empresas]";

export function parseSeedArgs(argv: readonly string[]): SeedArgs {
  const args = argv[0] === PNPM_SEPARATOR ? argv.slice(1) : [...argv];
  const opcoes = lerOpcoes(args);

  const resultado = seedArgsSchema.safeParse({
    quantidade:
      opcoes.quantidade === undefined ? SEED_QUANTIDADE_PADRAO : Number(opcoes.quantidade),
    semEmpresas: opcoes["sem-empresas"] ?? false,
  });
  if (!resultado.success) {
    const motivo = resultado.error.issues.map((issue) => issue.message).join(" ");
    throw new ValidationError(`${motivo} ${SEED_USO}`);
  }
  return resultado.data;
}

// O ambiente segue a mesma regra do Sentry: SENTRY_ENVIRONMENT e, sem ele, NODE_ENV.
// Staging pode receber o seed; produção nunca.
export function assertSeedPermitido(env: NodeJS.ProcessEnv): void {
  const ambiente = env.SENTRY_ENVIRONMENT || env.NODE_ENV;
  if (ambiente === AMBIENTE_PRODUCAO) {
    throw new ValidationError("db:seed não roda em produção: os dados são fictícios.");
  }
}

function lerOpcoes(args: string[]): { quantidade?: string; "sem-empresas"?: boolean } {
  try {
    return parseArgs({
      args,
      strict: true,
      allowPositionals: false,
      options: {
        quantidade: { type: "string" },
        "sem-empresas": { type: "boolean" },
      },
    }).values;
  } catch (erro) {
    throw new ValidationError(`Argumentos inválidos. ${SEED_USO}`, { cause: erro });
  }
}
