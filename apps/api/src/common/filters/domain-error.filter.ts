// Filtro global (APP_FILTER) que traduz erros de domínio em respostas HTTP no formato fixo
// { code, message, requestId }. Erros não tratados seguem para o SentryGlobalFilter (500 genérico).
import { randomUUID } from "node:crypto";
import {
  Catch,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import {
  ConflictError,
  DomainError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../errors/index.js";

export interface ErrorResponseBody {
  code: string;
  message: string;
  requestId: string;
}

const STATUS_BY_ERROR = new Map<abstract new (...args: never[]) => DomainError, HttpStatus>([
  [NotFoundError, HttpStatus.NOT_FOUND],
  [ValidationError, HttpStatus.BAD_REQUEST],
  [UnauthorizedError, HttpStatus.UNAUTHORIZED],
  [ForbiddenError, HttpStatus.FORBIDDEN],
  [ConflictError, HttpStatus.CONFLICT],
]);

interface RequestWithId {
  id?: unknown;
}

@Catch(DomainError)
export class DomainErrorFilter implements ExceptionFilter<DomainError> {
  private readonly logger = new Logger(DomainErrorFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(error: DomainError, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const status = statusFor(error);
    const body: ErrorResponseBody = {
      code: error.code,
      message: error.message,
      requestId: requestIdOf(http.getRequest<RequestWithId>()),
    };
    // Erro de domínio é esperado: nível warn, sem a causa (pode conter dados do token).
    this.logger.warn({ code: body.code, status, requestId: body.requestId }, "Erro de domínio");

    const response: unknown = http.getResponse();
    if (status === HttpStatus.UNAUTHORIZED) {
      this.adapterHost.httpAdapter.setHeader(response, "WWW-Authenticate", "Bearer");
    }
    this.adapterHost.httpAdapter.reply(response, body, status);
  }
}

function statusFor(error: DomainError): HttpStatus {
  for (const [errorClass, status] of STATUS_BY_ERROR) {
    if (error instanceof errorClass) return status;
  }
  return HttpStatus.INTERNAL_SERVER_ERROR;
}

// O id vem do pino-http (common/logger), que também o devolve no cabeçalho x-request-id.
function requestIdOf(request: RequestWithId): string {
  const { id } = request;
  if (typeof id === "string" && id.length > 0) return id;
  if (typeof id === "number") return String(id);
  return randomUUID();
}
