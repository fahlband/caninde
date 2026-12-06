// Registra o Sentry no servidor do Next.js, conforme o runtime.
import * as Sentry from "@sentry/nextjs";

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

// Captura erros de Server Components, middleware e proxies.
export const onRequestError = Sentry.captureRequestError;
