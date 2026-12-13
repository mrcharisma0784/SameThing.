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
      parent_email: r.parent_email as string,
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
    const { PARENT_ID_BUCKET, parentIdPath } = await import("@/lib/parental-id.server");
    const file = await db.storage.from(PARENT_ID_BUCKET).download(parentIdPath(data.user_id));
    if (file.error) return { image: null };
    const base64 = Buffer.from(await file.data.arrayBuffer()).toString("base64");
    return { image: `data:image/jpeg;base64,${base64}` };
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
    const { removeParentId } = await import("@/lib/parental-id.server");
    const fail = (error: string) => ({
      error: error as string | null,
      warning: null as string | null,
    });

    if (data.approve) {
      const { data: row } = await db
        .from("parental_consents")
        .update({ status: "approved", decided_at: new Date().toISOString(), reject_reason: null })
        .eq("user_id", data.user_id)
        .eq("status", "review")
        .select("gender")
        .maybeSingle();
      if (!row) return fail("This request was already decided.");
      const { error } = await db
        .from("profiles")
        .update({ gender: row.gender, demographics_completed_at: new Date().toISOString() })
        .eq("id", data.user_id);
      if (error) {
        await db
          .from("parental_consents")
          .update({ status: "review", decided_at: null })
          .eq("user_id", data.user_id);
        return fail("Could not activate the account.");
      }
      const removed = await removeParentId(data.user_id);
      return {
        error: null as string | null,
        warning: removed ? null : "Approved, but delete the photo from Storage by hand.",
      };
    }

    if (!data.reason) return fail("Write a short reason for the parent.");
    const { createParentToken, sendParentEmail, LINK_DAYS } =
      await import("@/lib/api/parental.server");
    const { token, hash } = await createParentToken();
    const { data: row } = await db
      .from("parental_consents")
      .update({
        status: "pending",
        reject_reason: data.reason,
        submitted_at: null,
        token_hash: hash,
        expires_at: new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString(),
      })
      .eq("user_id", data.user_id)
      .eq("status", "review")
      .select("parent_email")
      .maybeSingle();
    if (!row) return fail("This request was already decided.");
    const removed = await removeParentId(data.user_id);
    const sent = await sendParentEmail(
      row.parent_email,
      "Please send the ID photo again · SameThing.",
      `We could not verify the photo: ${data.reason}\n\nYou can try again here:`,
      token,
    );
    const problems = [
      !removed && "delete the photo from Storage by hand",
      !sent && "the email was not sent; the child can send a new link",
    ].filter(Boolean);
    return {
      error: null as string | null,
      warning: problems.length ? `Rejected, but ${problems.join(" and ")}.` : null,
    };
  });
