import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/* eslint-disable @typescript-eslint/no-explicit-any -- migration RPC is not yet represented in generated types. */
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
    const { data: partnerId, error } = await (supabaseAdmin as any).rpc("instant_match_ping", {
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
