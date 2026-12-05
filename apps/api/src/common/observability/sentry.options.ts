// Opções do Sentry da API (HU-03). Sem SENTRY_DSN o SDK fica desligado.
// LGPD: o evento enviado não leva usuário, IP, cabeçalhos, cookies, corpo nem query string.
import type { Breadcrumb, ErrorEvent, NodeOptions } from "@sentry/nestjs";

type SentryEnv = Readonly<Record<string, string | undefined>>;

// O SDK 11 trocou sendDefaultPii por dataCollection. O tipo impede que alguém volte a ligá-lo.
export type ApiSentryOptions = NodeOptions & { readonly sendDefaultPii?: never };

const DEVELOPMENT_ENVIRONMENT = "development";
// Todos os traces localmente; 10% nos demais ambientes.
const DEVELOPMENT_TRACES_SAMPLE_RATE = 1.0;
const DEFAULT_TRACES_SAMPLE_RATE = 0.1;
const DEDUPE_INTEGRATION = "Dedupe";

// Remove a query string de uma URL, onde podem vir e-mail, CPF ou tokens.
function stripQueryString(url: string): string {
  const queryStart = url.search(/[?#]/);
  return queryStart === -1 ? url : url.slice(0, queryStart);
}

// Chaves de breadcrumb que carregam a query string ou o fragmento da URL (http.query, url.query...).
const URL_PARTS_WITH_PERSONAL_DATA = /(query|fragment)$/;

function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  if (!breadcrumb.data) return breadcrumb;
  const data = Object.fromEntries(
    Object.entries(breadcrumb.data)
      .filter(([key]) => !URL_PARTS_WITH_PERSONAL_DATA.test(key))
      .map(([key, value]) => [key, typeof value === "string" ? stripQueryString(value) : value]),
  );
  return { ...breadcrumb, data };
}

// O SDK guarda a requisição bruta e o IP em sdkProcessingMetadata; nada disso deve seguir adiante.
function scrubProcessingMetadata(
  metadata: ErrorEvent["sdkProcessingMetadata"],
): ErrorEvent["sdkProcessingMetadata"] {
  if (!metadata) return metadata;
  const scrubbed = { ...metadata };
  delete scrubbed.normalizedRequest;
  delete scrubbed.ipAddress;
  return scrubbed;
}

// Segunda barreira, depois do dataCollection: mantém do request só o método e o caminho; o resto pode conter dados pessoais ou segredos.
export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  const { request, breadcrumbs } = event;
  const scrubbed: ErrorEvent = {
    ...event,
    sdkProcessingMetadata: scrubProcessingMetadata(event.sdkProcessingMetadata),
  };
  delete scrubbed.user;
  delete scrubbed.request;
  delete scrubbed.breadcrumbs;
  if (request) {
    scrubbed.request = {
      method: request.method,
      url: request.url ? stripQueryString(request.url) : undefined,
    };
  }
  if (breadcrumbs) {
    scrubbed.breadcrumbs = breadcrumbs.map(scrubBreadcrumb);
  }
  return scrubbed;
}

export function buildSentryOptions(env: SentryEnv): ApiSentryOptions {
  const environment = env.SENTRY_ENVIRONMENT || env.NODE_ENV || DEVELOPMENT_ENVIRONMENT;
  const isDevelopment = environment === DEVELOPMENT_ENVIRONMENT;
  return {
    dsn: env.SENTRY_DSN || undefined,
    environment,
    release: env.SENTRY_RELEASE || undefined,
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
    // O Dedupe descarta um erro igual ao anterior, então falhas repetidas da mesma rota sumiriam
    // do painel. A captura dupla do mesmo objeto de erro já é evitada pelo próprio SDK.
    integrations: (defaults) =>
      defaults.filter((integration) => integration.name !== DEDUPE_INTEGRATION),
    beforeSend: (event) => scrubSentryEvent(event),
  };
}
