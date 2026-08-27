/*
 * Everything the backend raises is written for whoever is running the server:
 * HTTP status lines, indexing stack traces, Arabic operator strings from
 * api.py. None of that belongs in a toast.
 *
 * These helpers keep the technical detail in the console and return a
 * translation KEY, so the caller renders it in the active language rather
 * than this module hardcoding one.
 */

export function reportTechnical(context, detail) {
  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.error(`[${context}]`, detail);
  }
}

const UNSUPPORTED = /unsupported|415|صيغة غير مدعومة|غير مدعوم/i;
const EMPTY_INDEX = /الفهرس فارغ|ارفع ملف|أضف مستند|index is empty/i;
const UNREACHABLE = /failed to fetch|networkerror|load failed|offline|econnrefused|تعذّر الوصول/i;
// LLM provider quota — "Request too large … tokens per minute" comes back as 413
const RATE_LIMIT = /rate.?limit|tokens per minute|request too large|too many requests|حدّ الاستهلاك/i;
// File upload size only — must not catch the provider's 413 above
const TOO_LARGE = /larger than|أكبر من/i;

/**
 * Maps any thrown value to a translation key.
 * Returns { key } — or { text } when the message is already person-ready
 * (the composer builds those itself, already localised).
 */
export function errorKey(error, fallbackKey = "error.generic") {
  const raw =
    typeof error === "string" ? error : (error && error.message) || String(error ?? "");

  reportTechnical("backend", raw);

  if (RATE_LIMIT.test(raw)) return { key: "error.rateLimit" };
  if (TOO_LARGE.test(raw)) return { text: raw };
  if (UNSUPPORTED.test(raw)) return { key: "error.unsupported" };
  if (UNREACHABLE.test(raw)) return { key: "error.unreachable" };
  if (EMPTY_INDEX.test(raw)) return { key: "error.needDocument" };
  return { key: fallbackKey };
}

/** Convenience for callers that already hold `t`. */
export function friendlyError(t, error, fallbackKey = "error.generic") {
  const result = errorKey(error, fallbackKey);
  return result.text ?? t(result.key);
}
