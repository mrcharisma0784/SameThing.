import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { isMissingPostgresColumn } from "@/lib/db-errors";
import type { Database } from "./types";

type AuthProfile = {
  is_test_user?: boolean;
  plan?: string;
  same_credits_unlimited?: boolean;
  suspended_until?: string | null;
  paused_at?: string | null;
};

function createSupabaseAuthMiddleware(allowPausedProfileLoad: boolean, allowSuspended = false) {
  return createMiddleware({ type: "function" }).server(async ({ next }) => {
    const supabaseUrl = process.env.SUPABASE_URL;
    const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !publishableKey) {
      const missing = [
        ...(!supabaseUrl ? ["SUPABASE_URL"] : []),
        ...(!publishableKey ? ["SUPABASE_PUBLISHABLE_KEY"] : []),
      ];
      const message = `Missing server environment variable(s): ${missing.join(", ")}. Add them to Vercel server environment variables.`;
      console.error(`[Supabase] ${message}`);
      throw new Error(message);
    }

    const request = getRequest();
    const authHeader = request?.headers?.get("authorization");

    if (!authHeader) throw new Error("Unauthorized: No authorization header provided");
    if (!authHeader.startsWith("Bearer ")) {
      throw new Error("Unauthorized: Only Bearer tokens are supported");
    }

    const token = authHeader.slice("Bearer ".length).trim();
    if (!token) throw new Error("Unauthorized: No token provided");

    const supabase = createClient<Database>(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: {
        storage: undefined,
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data, error } = await supabase.auth.getClaims(token);
    if (error || !data?.claims) throw new Error("Unauthorized: Invalid token");
    if (!data.claims.sub) throw new Error("Unauthorized: No user ID found in token");

    const userId = data.claims.sub;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const readProfile = async (columns: string) =>
      (await supabaseAdmin
        .from("profiles")
        .select(columns)
        .eq("id", userId)
        .maybeSingle()) as unknown as {
        data: AuthProfile | null;
        error: unknown;
      };

    // These lifecycle columns are deployed by separate migrations. Retry only when Postgres
    // confirms the exact optional column is absent; all other errors fail closed.
    const optionalColumns = new Set(["suspended_until", "paused_at"]);
    let profile: AuthProfile | null = null;
    let profileError: unknown = null;
    while (true) {
      const columns = ["is_test_user", "plan", "same_credits_unlimited", ...optionalColumns].join(
        ", ",
      );
      const result = await readProfile(columns);
      profile = result.data;
      profileError = result.error;
      if (!profileError) break;
      const missingColumn = Array.from(optionalColumns).find((column) =>
        isMissingPostgresColumn(profileError, column),
      );
      if (!missingColumn) break;
      optionalColumns.delete(missingColumn);
    }
    if (profileError) throw new Error("Could not verify account access.");
    if (
      !allowSuspended &&
      profile?.suspended_until &&
      new Date(profile.suspended_until).getTime() > Date.now()
    ) {
      throw new Error(`ACCOUNT_SUSPENDED:${profile.suspended_until}`);
    }
    if (!allowPausedProfileLoad && profile?.paused_at) {
      throw new Error(`ACCOUNT_PAUSED:${profile.paused_at}`);
    }

    if (
      profile?.is_test_user &&
      (profile.plan === "premium" || profile.same_credits_unlimited === true)
    ) {
      const { error: revokeError } = await supabaseAdmin
        .from("profiles")
        .update({ plan: "free", premium_until: null, same_credits_unlimited: false } as never)
        .eq("id", userId)
        .eq("is_test_user" as never, true as never);
      if (revokeError) throw new Error("Could not retire legacy Test User access.");
    }

    return next({
      context: {
        supabase,
        userId,
        claims: data.claims,
      },
    });
  });
}

export const requireSupabaseAuth = createSupabaseAuthMiddleware(false);

/** Used only by getMyProfile, which must be able to restore a pause after a fresh sign-in. */
export const requireSupabaseAuthAllowPausedProfile = createSupabaseAuthMiddleware(true);

/**
 * Only for the suspension status and appeal functions: a suspended person must be able to see
 * why they are suspended and to appeal. Every other function keeps rejecting suspended accounts.
 */
export const requireSupabaseAuthAllowSuspended = createSupabaseAuthMiddleware(true, true);
