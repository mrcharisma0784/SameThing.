import { effectivePlan, type PremiumState } from "@/lib/premium";

export function profileDisplayTag(profile?: PremiumState | null): "SimpleThing." | "PremiumThing." {
  return effectivePlan(profile) === "premium" ? "PremiumThing." : "SimpleThing.";
}

export function profileDisplayTags(profile?: PremiumState | null): string[] {
  return [profileDisplayTag(profile)];
}
