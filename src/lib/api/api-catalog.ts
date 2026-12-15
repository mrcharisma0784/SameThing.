export const API_SCOPES = [
  "things:read",
  "quotes:read",
  "metadata:read",
  "aggregates:read",
] as const;
export type ApiScope = (typeof API_SCOPES)[number];

/** Scopes that can be requested right now. Things and Quotes data cannot be pulled for now. */
export const API_SCOPES_OPEN = [
  "metadata:read",
  "aggregates:read",
] as const satisfies readonly ApiScope[];
export type ApiOpenScope = (typeof API_SCOPES_OPEN)[number];

export const API_SCOPE_DETAILS: Record<ApiScope, { label: string; detail: string }> = {
  "things:read": {
    label: "Public Things",
    detail: "Not available for now.",
  },
  "quotes:read": {
    label: "Public Quotes",
    detail: "Not available for now.",
  },
  "metadata:read": {
    label: "Metadata",
    detail: "Version, limits and dataset policy.",
  },
  "aggregates:read": {
    label: "Anonymous aggregates",
    detail: "Anonymous community totals and privacy-safe metrics.",
  },
};

/** Keep in step with public.api_plan_limits() in the Research API plans migration. */
export const API_RATE_PLANS = {
  hobby: { label: "Hobby", requestsPerMinute: 20, requestsPerDay: 500, monthlyCredits: 2_000 },
  standard: {
    label: "Standard",
    requestsPerMinute: 60,
    requestsPerDay: 2_000,
    monthlyCredits: 10_000,
  },
  researcher: {
    label: "Researcher",
    requestsPerMinute: 30,
    requestsPerDay: 1_000,
    monthlyCredits: 30_000,
  },
  // Agreed per company; the values are stored on the API key.
  enterprise: {
    label: "Enterprise",
    requestsPerMinute: null,
    requestsPerDay: null,
    monthlyCredits: null,
  },
} as const;
export type ApiRatePlan = keyof typeof API_RATE_PLANS;
export const API_PLAN_KEYS = ["hobby", "standard", "researcher", "enterprise"] as const;

/** API Credits for one successful request. Larger reads cost more. */
export function apiCreditCost(rowsReturned: number, base = 0) {
  return base || Math.max(1, Math.ceil(rowsReturned / 10));
}

export const PREMIUM_MONTHLY_SAME_CREDITS = 25;

export const SAME_CREDIT_PACKS = [
  {
    key: "small",
    label: "A little more",
    credits: 25,
    amountCents: 199,
    description: "A gentle top-up for a few meaningful extras.",
  },
  {
    key: "medium",
    label: "Keep going",
    credits: 100,
    amountCents: 599,
    description: "For a longer stretch of Time Capsule, Boost and themes.",
  },
  {
    key: "large",
    label: "Make room",
    credits: 300,
    amountCents: 1_499,
    description: "A fuller balance for regular creative use.",
  },
] as const;
export type SameCreditPackKey = (typeof SAME_CREDIT_PACKS)[number]["key"];

export function formatUsdCents(amountCents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    amountCents / 100,
  );
}
