import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

export default withSentryConfig(nextConfig, {
  // Organização e projeto do Sentry vêm do ambiente (Vercel), como o token.
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT_WEB,
  // Envio de source maps só acontece com SENTRY_AUTH_TOKEN definido (CI/Vercel). Nunca versione o token.
  authToken: process.env.SENTRY_AUTH_TOKEN,
  widenClientFileUpload: true,
  // Mostra os logs de envio de source maps apenas no CI.
  silent: !process.env.CI,
});
