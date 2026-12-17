type LogLevel = "info" | "warn" | "error";

const REDACT_KEYS = new Set([
  "authorization",
  "cookie",
  "password",
  "secret",
  "token",
  "apikey",
  "gemini_api_key",
  "auth_secret",
  "embedding",
  "content",
  "rawtext",
]);

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    const normalizedKey = key.toLowerCase();
    if (REDACT_KEYS.has(normalizedKey)) {
      clean[key] = "[REDACTED]";
      continue;
    }
    if (typeof value === "string") {
      // Mask API-key-like substrings if accidentally included in error messages
      clean[key] = value
        .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_KEY]")
        .slice(0, 300);
    } else if (typeof value === "number" || typeof value === "boolean" || value === null) {
      clean[key] = value;
    } else if (Array.isArray(value)) {
      clean[key] = `[Array(${value.length})]`;
    } else if (typeof value === "object") {
      clean[key] = "[Object]";
    }
  }
  return clean;
}

export function safeLog(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>,
): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...(meta ? { meta: sanitizeMeta(meta) } : {}),
  };

  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}
