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

/** Version of the Research API Terms of Use that applicants accept. Bump on material changes. */
export const RESEARCH_API_TERMS_VERSION = "2026-12";
