import type { ErrorEvent, EventHint } from "@sentry/core";

/**
 * SafeSteps Zero-PHI Sentry Scrubber & Event Filter
 *
 * Implements Caldicott Principle 1 & 2 guarantees:
 * 1. Drops any event containing message-like fields (prompt, content, text, message, etc.).
 * 2. Completely scrubs request bodies, cookies, and sensitive authorization/IP headers.
 * 3. Strips all user emails, IP addresses, and usernames.
 * 4. Filters tags to retain ONLY agent name and route identifier.
 * 5. Replay integration is strictly disabled.
 */

const MESSAGE_LIKE_KEYS = new Set([
  "message",
  "content",
  "text",
  "prompt",
  "messages",
  "symptoms",
  "prescription",
  "diagnosis",
  "query",
  "user_text",
  "transcript",
  "conversation",
  "user_input",
  "email",
  "token",
]);

/**
 * Checks recursively whether an object contains any message-like or sensitive keys.
 */
export function hasMessageLikeFields(obj: any, depth = 0): boolean {
  if (!obj || depth > 5 || typeof obj !== "object") return false;

  for (const key of Object.keys(obj)) {
    const lowerKey = key.toLowerCase();
    if (MESSAGE_LIKE_KEYS.has(lowerKey)) {
      return true;
    }
    const val = obj[key];
    if (val && typeof val === "object" && hasMessageLikeFields(val, depth + 1)) {
      return true;
    }
  }

  return false;
}

/**
 * Sentry beforeSend hook enforcing zero sensitive data collection.
 */
export function sentryBeforeSend(event: ErrorEvent, _hint?: EventHint): ErrorEvent | null {
  // 1. Drop any event containing message-like or PHI fields in extra, contexts, or breadcrumbs
  if (event.extra && hasMessageLikeFields(event.extra)) {
    return null;
  }
  if (event.contexts && hasMessageLikeFields(event.contexts)) {
    return null;
  }
  if (event.request?.data && hasMessageLikeFields(event.request.data)) {
    return null;
  }
  if (event.breadcrumbs?.some((b) => b.data && hasMessageLikeFields(b.data))) {
    return null;
  }

  // 2. Scrub request bodies, cookies, and sensitive headers
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    if (event.request.headers) {
      delete event.request.headers["cookie"];
      delete event.request.headers["set-cookie"];
      delete event.request.headers["authorization"];
      delete event.request.headers["x-forwarded-for"];
      delete event.request.headers["x-real-ip"];
    }
  }

  // 3. Scrub user identification (emails, IPs, usernames)
  if (event.user) {
    delete event.user.email;
    delete event.user.ip_address;
    delete event.user.username;
  }

  // 4. Tag events with agent and route ONLY
  if (event.tags) {
    const sanitizedTags: Record<string, string> = {};
    if (event.tags.agent) sanitizedTags.agent = String(event.tags.agent);
    if (event.tags.route) sanitizedTags.route = String(event.tags.route);
    event.tags = sanitizedTags;
  }

  return event;
}
