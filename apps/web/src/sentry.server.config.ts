// Inicialização do Sentry no runtime Node.js do Next.js. Carregado por instrumentation.ts.
import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "./lib/sentry-options";

Sentry.init(sentryOptions);
