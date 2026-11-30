/**
 * SafeSteps Caldicott-Compliant Structured Logging Helper
 *
 * Directives:
 * 1. Outputs structured JSON log records with standard keys:
 *    timestamp, level, event, route, agent, duration_ms, outcome, error_category.
 * 2. Recursively redacts sensitive health and credential fields:
 *    message, content, text, prompt, email, token, password, secret, ssn,
 *    aadhaar, phone, address, symptoms, prescription, diagnosis, etc.
 * 3. Never prints raw conversational patient text to stdout or error tracking.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntry {
  level?: LogLevel;
  event: string;
  route: string;
  agent?: string;
  duration_ms?: number;
  outcome?: string;
  error_category?: string;
  [key: string]: any;
}

export const REDACTED_PLACEHOLDER = "[REDACTED]";

export const SENSITIVE_LOG_KEYS = new Set([
  "message",
  "content",
  "text",
  "prompt",
  "email",
  "token",
  "password",
  "secret",
  "key",
  "ssn",
  "aadhaar",
  "phone",
  "address",
  "name",
  "full_name",
  "symptoms",
  "prescription",
  "diagnosis",
  "medicine_name",
  "medication",
  "dosage",
  "biomarker",
  "reading_value",
  "blood_pressure",
  "glucose",
  "user_input",
  "raw_text",
  "query_text",
  "transcript",
]);

/**
 * Deeply and recursively sanitizes any object, array, or primitive.
 * Replaces any property matching sensitive keys with "[REDACTED]".
 */
export function redactSensitiveData(data: any, depth = 0): any {
  if (data === null || data === undefined) {
    return data;
  }

  if (depth > 6) {
    return "[MAX_DEPTH_EXCEEDED]";
  }

  if (Array.isArray(data)) {
    return data.map((item) => redactSensitiveData(item, depth + 1));
  }

  if (typeof data === "object") {
    // Handle standard Error instances gracefully
    if (data instanceof Error) {
      return {
        name: data.name,
        // Error message could potentially leak user data; sanitize if it looks sensitive
        message: sanitizeString(data.message),
        stack: process.env.NODE_ENV === "production" ? undefined : data.stack,
      };
    }

    const sanitized: Record<string, any> = {};
    for (const key of Object.keys(data)) {
      const lowerKey = key.toLowerCase();
      if (SENSITIVE_LOG_KEYS.has(lowerKey)) {
        sanitized[key] = REDACTED_PLACEHOLDER;
      } else {
        sanitized[key] = redactSensitiveData(data[key], depth + 1);
      }
    }
    return sanitized;
  }

  if (typeof data === "string") {
    return sanitizeString(data);
  }

  return data;
}

/**
 * Scrubs obvious emails, Aadhaar numbers, or API key patterns from free strings.
 */
function sanitizeString(str: string): string {
  // Mask email addresses: name@domain.com -> [REDACTED_EMAIL]
  let scrubbed = str.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[REDACTED_EMAIL]");
  // Mask 12-digit numbers (e.g. Aadhaar / National ID)
  scrubbed = scrubbed.replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, "[REDACTED_ID]");
  return scrubbed;
}

/**
 * Emits a structured JSON log line to stdout / stderr.
 */
function emitLog(level: LogLevel, entry: LogEntry): string {
  const sanitized = redactSensitiveData(entry);

  const payload = {
    timestamp: new Date().toISOString(),
    level,
    event: sanitized.event || "unspecified_event",
    route: sanitized.route || "unknown_route",
    ...(sanitized.agent ? { agent: sanitized.agent } : {}),
    ...(typeof sanitized.duration_ms === "number" ? { duration_ms: sanitized.duration_ms } : {}),
    ...(sanitized.outcome ? { outcome: sanitized.outcome } : {}),
    ...(sanitized.error_category ? { error_category: sanitized.error_category } : {}),
    ...sanitized,
  };

  const jsonLine = JSON.stringify(payload);

  if (process.env.NODE_ENV !== "test") {
    switch (level) {
      case "error":
        console.error(jsonLine);
        break;
      case "warn":
        console.warn(jsonLine);
        break;
      case "debug":
        console.debug(jsonLine);
        break;
      default:
        console.log(jsonLine);
        break;
    }
  }

  return jsonLine;
}

export const logger = {
  info: (entry: LogEntry): string => emitLog("info", entry),
  warn: (entry: LogEntry): string => emitLog("warn", entry),
  error: (entry: LogEntry): string => emitLog("error", entry),
  debug: (entry: LogEntry): string => emitLog("debug", entry),
};

export default logger;
