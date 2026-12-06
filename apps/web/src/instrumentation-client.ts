// Inicialização do Sentry no navegador.
import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "./lib/sentry-options";

// Session Replay: 10% das sessões e todas as sessões com erro.
const REPLAYS_SESSION_SAMPLE_RATE = 0.1;
const REPLAYS_ON_ERROR_SAMPLE_RATE = 1.0;

Sentry.init({
  ...sentryOptions,
  integrations: [
    // LGPD: o replay mascara todo texto e bloqueia mídia por padrão; mantenha assim.
    Sentry.replayIntegration({ maskAllText: true, blockAllMedia: true }),
  ],
  replaysSessionSampleRate: REPLAYS_SESSION_SAMPLE_RATE,
  replaysOnErrorSampleRate: REPLAYS_ON_ERROR_SAMPLE_RATE,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
