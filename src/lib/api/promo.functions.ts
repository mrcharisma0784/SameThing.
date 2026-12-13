/* eslint-disable @typescript-eslint/no-explicit-any -- new service-only tables are not in generated types yet. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { UserFacingError } from "@/lib/user-errors";
import type { Promo } from "@/lib/promo";

const PromoInput = z
  .object({
    name: z.string().trim().min(2).max(80),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,24}$/),
    kind: z.enum(["price", "percent", "trial_days", "free_months", "credits"]),
    plan: z.enum(["any", "monthly", "yearly"]),
    value: z.number().positive().max(100000),
    max_redemptions: z.number().int().positive().nullable(),
    starts_at: z.string().datetime(),
    ends_at: z.string().datetime().nullable(),
  })
  .refine((p) => p.kind !== "percent" || p.value <= 100, "Percent cannot exceed 100")
  .refine((p) => p.kind !== "price" || p.plan !== "any", "Pick a plan for a fixed price")
  .refine(
    (p) => ["price", "percent"].includes(p.kind) || Number.isInteger(p.value),
    "Use a whole number",
  )
  .refine((p) => !p.ends_at || p.ends_at > p.starts_at, "End must be after start");

async function admin() {
  const rbac = await import("@/lib/admin-rbac.server");
  await rbac.requireAdminAccess("admin:manage");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return { db: supabaseAdmin as any, audit: rbac.recordAdminAudit };
}

export const adminListPromos = createServerFn({ method: "GET" }).handler(async () => {
  const { db } = await admin();
  const { data, error } = await db
    .from("promo_codes")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new UserFacingError("Could not load promotions");
  return (data ?? []) as Promo[];
});

export const adminCreatePromo = createServerFn({ method: "POST" })
  .inputValidator((input) => PromoInput.parse(input))
  .handler(async ({ data }) => {
    const { db, audit } = await admin();
    const { error } = await db.from("promo_codes").insert(data);
    if (error)
      throw new UserFacingError(
        error.code === "23505" ? "That code already exists" : "Could not create promotion",
      );
    await audit({
      action: "promo.create",
      permission: "admin:manage",
      targetType: "promo",
      targetId: data.code,
    });
    return { ok: true };
  });

export const adminSetPromoActive = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), active: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    const { db, audit } = await admin();
    const { error } = await db
      .from("promo_codes")
      .update({ active: data.active })
      .eq("id", data.id);
    if (error) throw new UserFacingError("Could not update promotion");
    await audit({
      action: data.active ? "promo.resume" : "promo.pause",
      permission: "admin:manage",
      targetType: "promo",
      targetId: data.id,
    });
    return { ok: true };
  });

const REASONS: Record<string, string> = {
  invalid: "That code isn't valid.",
  not_started: "That code isn't active yet.",
  expired: "That code has expired.",
  used: "You've already used this code.",
  full: "This code has reached its limit.",
  already_premium: "This code can't be added to your current Premium.",
  trial_used: "You've already had a free trial.",
};

export const redeemPromo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ code: z.string().trim().min(3).max(24) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await (supabaseAdmin as any).rpc("redeem_promo", {
      _user_id: context.userId,
      _code: data.code,
    });
    if (error) throw new UserFacingError("Could not apply the code. Try again.");
    const r = result as {
      ok: boolean;
      reason?: string;
      kind: Promo["kind"];
      value: number;
      plan: Promo["plan"];
    };
    return r.ok ? { ...r, error: null } : { ...r, error: REASONS[r.reason ?? "invalid"] };
  });

/** Discounts the user has reserved, waiting for checkout. */
export const getMyDiscounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await (supabaseAdmin as any)
      .from("promo_redemptions")
      .select("promo_codes(kind, value, plan, ends_at)")
      .eq("user_id", context.userId);
    return ((data ?? []) as { promo_codes: Pick<Promo, "kind" | "value" | "plan" | "ends_at"> }[])
      .map((row) => row.promo_codes)
      .filter(
        (p) =>
          (p.kind === "price" || p.kind === "percent") &&
          (!p.ends_at || new Date(p.ends_at) > new Date()),
      );
  });
