"use client";

// Captura erros de renderização do React em qualquer rota e os envia ao Sentry.
import * as Sentry from "@sentry/nextjs";
import NextError from "next/error";
import { useEffect, type ReactElement } from "react";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}): ReactElement {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="pt-BR">
      <body>
        {/* O App Router não expõe o status HTTP do erro; 0 mostra a mensagem genérica. */}
        <NextError statusCode={0} />
      </body>
    </html>
  );
}
