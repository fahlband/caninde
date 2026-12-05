// Inicialização do Sentry (HU-03). Deve ser o primeiro import de main.ts, para instrumentar os
// módulos carregados depois. Sem SENTRY_DSN o SDK fica desligado.
import * as Sentry from "@sentry/nestjs";
import { buildSentryOptions } from "./common/observability/sentry.options.js";

Sentry.init(buildSentryOptions(process.env));
