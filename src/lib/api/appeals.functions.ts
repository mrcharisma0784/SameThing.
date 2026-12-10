/* eslint-disable @typescript-eslint/no-explicit-any -- suspension_appeals is introduced by the paired Supabase migration. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuthAllowSuspended } from "@/integrations/supabase/auth-middleware";

type AppealRow = {
  id: string;
  message: string;
  status: "pending" | "approved" | "denied";
  admin_response: string | null;
  created_at: string;
  reviewed_at: string | null;
  suspension_started_at: string;
};

const APPEAL_COLUMNS =
  "id, message, status, admin_response, created_at, reviewed_at, suspension_started_at";

async function loadSuspension(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const { data: profile } = await db
    .from("profiles")
    .select("suspended_until, suspended_at, suspension_reason, banned_at")
    .eq("id", userId)
    .maybeSingle();
  const until: string | null = profile?.suspended_until ?? null;
  const active = !!until && new Date(until).getTime() > Date.now();
  // Older suspensions may have no start time; the end time identifies them just as well.
  const startedAt: string | null = active ? (profile?.suspended_at ?? until) : null;
  return {
    db,
    banned: Boolean(profile?.banned_at),
    active,
    until,
    startedAt,
    reason: (profile?.suspension_reason as string | null) ?? null,
  };
}

/** What the suspended person sees: the decision, its end, and where their appeal stands. */
export const getMySuspension = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuthAllowSuspended])
  .handler(async ({ context }) => {
    const s = await loadSuspension(context.userId);
    const { data: latest } = await s.db
      .from("suspension_appeals")
      .select(APPEAL_COLUMNS)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const latestAppeal = (latest as AppealRow | null) ?? null;
    const appeal =
      s.active && latestAppeal && latestAppeal.suspension_started_at === s.startedAt
        ? latestAppeal
        : null;
    return {
      suspended: s.active,
      banned: s.banned,
      until: s.active ? s.until : null,
      reason: s.active ? s.reason : null,
      // The appeal for the current suspension, if any.
      appeal,
      // After the suspension ends, the last decision is still worth showing.
      lastAppeal: s.active ? null : latestAppeal,
    };
  });

const AppealInput = z.object({ message: z.string().trim().min(20).max(1500) });

export const submitSuspensionAppeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAllowSuspended])
  .inputValidator((input) => AppealInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: appeal, error } = await (supabaseAdmin as any).rpc("submit_suspension_appeal", {
      p_user_id: context.userId,
      p_message: data.message,
    });
    if (error) {
      const message = String((error as { message?: string }).message ?? "").toLowerCase();
      if (message.includes("appeal_banned_account")) {
        return { ok: false as const, error: "Banned accounts can't appeal here." };
      }
      if (message.includes("appeal_not_active")) {
        return { ok: false as const, error: "Your account isn't suspended." };
      }
      if (message.includes("appeal_already_submitted")) {
        return { ok: false as const, error: "You already appealed this suspension." };
      }
      console.error("submitSuspensionAppeal transaction failed:", error);
      return { ok: false as const, error: "Could not send your appeal. Try again in a moment." };
    }
    if (!appeal || typeof appeal.id !== "string") {
      console.error("submitSuspensionAppeal returned no appeal:", appeal);
      return {
        ok: false as const,
        error: "Could not confirm your appeal. Please refresh and try again.",
      };
    }
    return { ok: true as const, appeal: appeal as AppealRow };
  });
