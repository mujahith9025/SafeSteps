import * as Sentry from "@sentry/nextjs";
import { sentryBeforeSend } from "./src/lib/sentryScrubber";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN,

  // Caldicott-compliant zero-data-retention scrubbing
  beforeSend: sentryBeforeSend,

  // Explicitly disable session replay to prevent capturing any user UI/keystrokes
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,


  // Performance monitoring sample rate
  tracesSampleRate: 0.1,
});
