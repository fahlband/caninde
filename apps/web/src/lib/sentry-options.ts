// Opções do Sentry comuns aos runtimes do Next.js (navegador, Node.js e edge). HU-03.
// Sem NEXT_PUBLIC_SENTRY_DSN o SDK fica desligado.
// LGPD: o evento não leva usuário, IP, cabeçalhos, cookies, corpo nem query string.
import type { BrowserOptions, ErrorEvent } from "@sentry/nextjs";

const DEVELOPMENT_ENVIRONMENT = "development";
// Todos os traces localmente; 10% fora do ambiente de desenvolvimento.
const DEVELOPMENT_TRACES_SAMPLE_RATE = 1.0;
const DEFAULT_TRACES_SAMPLE_RATE = 0.1;

const environment =
  process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NODE_ENV || DEVELOPMENT_ENVIRONMENT;
const isDevelopment = environment === DEVELOPMENT_ENVIRONMENT;

function stripQueryString(url: string): string {
  return url.split(/[?#]/, 1)[0] ?? url;
}

// Segunda barreira, depois do dataCollection: mantém do request só o método e o caminho e
// descarta o usuário e a requisição bruta guardada pelo SDK.
function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  const { request } = event;
  const metadata = { ...event.sdkProcessingMetadata };
  delete metadata.normalizedRequest;
  delete metadata.ipAddress;
  const scrubbed: ErrorEvent = { ...event, sdkProcessingMetadata: metadata };
  delete scrubbed.user;
  delete scrubbed.request;
  if (request) {
    scrubbed.request = {
      method: request.method,
      url: request.url ? stripQueryString(request.url) : undefined,
    };
  }
  return scrubbed;
}

export const sentryOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN || undefined,
  environment,
  tracesSampleRate: isDevelopment ? DEVELOPMENT_TRACES_SAMPLE_RATE : DEFAULT_TRACES_SAMPLE_RATE,
  // Nada de usuário, cookies, cabeçalhos, corpos, query string nem variáveis locais.
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    stackFrameVariables: false,
  },
  beforeSend: scrubSentryEvent,
} satisfies BrowserOptions;
