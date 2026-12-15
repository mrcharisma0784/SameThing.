import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ageFromBirthDate } from "@/lib/age";
import { getQuotaUsage } from "@/lib/anti-spam.server";
import { PLAN_LIMITS } from "@/lib/plan-limits";
import { effectivePlan } from "@/lib/premium";

export const pingInstantMatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        fresh: z.boolean(),
        gender: z.enum(["woman", "man"]).nullable(),
        minAge: z.number().int().min(13).max(120).nullable(),
        maxAge: z.number().int().min(13).max(120).nullable(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Checked only when a search starts, so a partner can still receive their last match.
    if (data.fresh) {
      const { data: planRow } = await supabaseAdmin
        .from("profiles")
        .select("plan, premium_until" as "plan")
        .eq("id", context.userId)
        .maybeSingle();
      const max = PLAN_LIMITS[effectivePlan(planRow)].matchesPerDay;
      if (max !== null) {
        const usage = await getQuotaUsage(supabaseAdmin as never, context.userId, "match");
        if (usage && usage.count >= max) {
          return {
            error: `You have used today's ${max} Instant matches. PremiumThing. has no limit.`,
            match: null,
            limit: true,
          };
        }
      }
    }
    const rpcClient = supabaseAdmin as unknown as {
      rpc: (
        fn: string,
        args: {
          _user_id: string;
          _fresh: boolean;
          _gender: "woman" | "man" | null;
          _min_age: number | null;
          _max_age: number | null;
        },
      ) => Promise<{ data: string | null; error: { message: string } | null }>;
    };
    const { data: partnerId, error } = await rpcClient.rpc("instant_match_ping", {
      _user_id: context.userId,
      _fresh: data.fresh,
      _gender: data.gender,
      _min_age: data.minAge,
      _max_age: data.maxAge,
    });
    if (error) {
      console.error("pingInstantMatch", error);
      return { error: "Instant matching is temporarily unavailable.", match: null };
    }
    if (!partnerId) return { error: null, match: null };
    const { data: match } = await supabaseAdmin
      .from("profiles")
      .select("username, emoji, avatar_url, bio")
      .eq("id", partnerId as string)
      .maybeSingle();
    return { error: null, match };
  });

/** Which side of the 18 line the signed-in account is on; decides the selectable age range. */
export const getInstantMatchGroup = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("profiles")
      .select("birth_date")
      .eq("id", context.userId)
      .maybeSingle();
    const age = ageFromBirthDate(data?.birth_date);
    return { adult: age === null ? null : age >= 18 };
  });
