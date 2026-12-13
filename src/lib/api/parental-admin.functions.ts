/* eslint-disable @typescript-eslint/no-explicit-any -- new columns precede generated Supabase types. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

async function guard(action: string) {
  const { requireAdminAccess, recordAdminAudit } = await import("@/lib/admin-rbac.server");
  await requireAdminAccess("users:write");
  await recordAdminAudit({ action, permission: "users:write" });
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

export const adminListParentReviews = createServerFn({ method: "GET" }).handler(async () => {
  const db = await guard("adminListParentReviews");
  const { data, error } = await db
    .from("parental_consents")
    .select("user_id, parent_email, submitted_at")
    .eq("status", "review")
    .order("submitted_at", { ascending: true })
    .limit(50);
  if (error) throw new Error("Could not load parent reviews.");
  const ids = (data ?? []).map((r: { user_id: string }) => r.user_id);
  const { data: profiles } = ids.length
    ? await db.from("profiles").select("id, username, birth_date").in("id", ids)
    : { data: [] };
  return (data ?? []).map((r: any) => {
    const p = (profiles ?? []).find((x: any) => x.id === r.user_id);
    return {
      user_id: r.user_id as string,
      parent_email: (r.parent_email ?? null) as string | null,
      submitted_at: r.submitted_at as string,
      username: (p?.username ?? null) as string | null,
      birth_date: (p?.birth_date ?? null) as string | null,
    };
  });
});

/** The photo is sent through the server, so no shareable storage link ever exists. */
export const adminGetParentId = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ user_id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const db = await guard(`adminViewParentId:${data.user_id}`);
    const { getParentIdIfReviewing } = await import("@/lib/parental-id.server");
    return getParentIdIfReviewing(db, data.user_id);
  });

const Decision = z.object({
  user_id: z.string().uuid(),
  approve: z.boolean(),
  reason: z.string().trim().max(200).optional(),
});

export const adminDecideParentReview = createServerFn({ method: "POST" })
  .inputValidator((i) => Decision.parse(i))
  .handler(async ({ data }) => {
    const db = await guard(
      `adminParentReview:${data.approve ? "approve" : "reject"}:${data.user_id}`,
    );
    const { decideParentReview } = await import("@/lib/parental-review.server");
    return decideParentReview(db, {
      userId: data.user_id,
      approve: data.approve,
      reason: data.reason,
    });
  });
