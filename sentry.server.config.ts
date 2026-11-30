import * as Sentry from "@sentry/nextjs";
import { sentryBeforeSend } from "./src/lib/sentryScrubber";

Sentry.init({
  dsn: process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN,

  // Caldicott-compliant zero-data-retention scrubbing
  beforeSend: sentryBeforeSend,


  // Performance monitoring sample rate
  tracesSampleRate: 0.1,
});
