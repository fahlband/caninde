// Erros de domínio (veja .claude/rules/erros-e-logs.md). A regra de negócio lança estes
// erros; a tradução para HTTP fica num ExceptionFilter global em common/filters/.
// `message` é texto seguro para o usuário, em português.

export abstract class DomainError extends Error {
  abstract readonly code: string;

  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class NotFoundError extends DomainError {
  readonly code = "NOT_FOUND";
}

export class ValidationError extends DomainError {
  readonly code = "VALIDATION_ERROR";
}

export class UnauthorizedError extends DomainError {
  readonly code = "UNAUTHORIZED";
}

export class ForbiddenError extends DomainError {
  readonly code = "FORBIDDEN";
}

export class ConflictError extends DomainError {
  readonly code = "CONFLICT";
}
