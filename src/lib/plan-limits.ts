/** Daily limits per plan. Keep in step with public.plan_limit() in the plan limits migration. */
export const PLAN_LIMITS = {
  free: {
    thingsPerDay: 5,
    thingCooldownSeconds: 60,
    boostsPerDay: 2,
    boostCooldownSeconds: 60 * 60,
    matchesPerDay: 5,
  },
  premium: {
    thingsPerDay: 10,
    thingCooldownSeconds: 30,
    boostsPerDay: 5,
    boostCooldownSeconds: 15 * 60,
    matchesPerDay: null,
  },
} as const;
