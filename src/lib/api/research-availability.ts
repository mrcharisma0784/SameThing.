/** Master switch for the Research API (page, workspace, applications and endpoints). */
export const RESEARCH_API_AVAILABLE = true;

export const RESEARCH_API_PAUSE_MESSAGE =
  "The Research API is temporarily unavailable. Please try again later.";

/**
 * Per-dataset switches. Things and Quotes content cannot be pulled for now; only the
 * metadata and anonymous aggregate routes are served. Flip a flag to true to reopen one.
 */
export const RESEARCH_API_DATASETS = {
  things: false,
  quotes: false,
} as const;

export const RESEARCH_API_DATASET_MESSAGE =
  "Things and Quotes data cannot be retrieved through the Research API for now. Only metadata and anonymous aggregates are available.";

/** Version of the Terms of Research API that applicants accept. Bump on material changes. */
export const RESEARCH_API_TERMS_VERSION = "2026-12";

const API_CONTACT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const API_CONTACT_PHONE = /^\+?[0-9][0-9\s().-]{5,23}[0-9]$/;

/** A Research API applicant leaves either an email address or a phone number. */
export function isValidApiContact(value: string) {
  const text = value.trim();
  return API_CONTACT_EMAIL.test(text) || API_CONTACT_PHONE.test(text);
}

export function isEmailApiContact(value: string) {
  return API_CONTACT_EMAIL.test(value.trim());
}
