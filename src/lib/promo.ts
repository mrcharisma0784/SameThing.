export type PromoKind = "price" | "percent" | "trial_days" | "free_months" | "credits";
export type PromoPlan = "any" | "monthly" | "yearly";
export type Promo = {
  id: string;
  name: string;
  code: string;
  kind: PromoKind;
  plan: PromoPlan;
  value: number;
  max_redemptions: number | null;
  redeemed_count: number;
  starts_at: string;
  ends_at: string | null;
  active: boolean;
};

export function describePromo(p: Pick<Promo, "kind" | "value" | "plan">) {
  const v = Number(p.value);
  const plan = p.plan === "any" ? "any plan" : `the ${p.plan} plan`;
  if (p.kind === "price") return `$${v.toFixed(2)} instead of the list price on ${plan}`;
  if (p.kind === "percent") return `${v}% off ${plan}`;
  if (p.kind === "trial_days") return `${v}-day free Premium trial`;
  if (p.kind === "free_months") return `${v} month(s) of Premium, free`;
  return `${v} Same Credits`;
}
