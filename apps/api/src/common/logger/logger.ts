// Logger da API (HU-03): pino em JSON, uma linha por evento, com redação de dados pessoais e
// segredos. Em staging o contêiner coleta a saída padrão, por isso o destino padrão é process.stdout.
import pino, { type DestinationStream, type Logger } from "pino";

const DEFAULT_LOG_LEVEL = "info";
const REDACTED = "[REDACTED]";

// Campos que nunca podem aparecer nos logs (veja .claude/rules/erros-e-logs.md).
const SENSITIVE_FIELDS = [
  "authorization",
  "cookie",
  "cpf",
  "email",
  "telefone",
  "senha",
  "password",
  "token",
] as const;

// Cada campo é redigido no topo e um nível abaixo; os cabeçalhos HTTP ficam em req/res.headers.
export const REDACT_PATHS: readonly string[] = [
  ...SENSITIVE_FIELDS.flatMap((field) => [field, `*.${field}`]),
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
];

export function createLogger(destination: DestinationStream = process.stdout): Logger {
  return pino(
    {
      level: process.env.LOG_LEVEL ?? DEFAULT_LOG_LEVEL,
      redact: { paths: [...REDACT_PATHS], censor: REDACTED },
    },
    destination,
  );
}
