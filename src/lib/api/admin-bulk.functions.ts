// Moderator bulk actions on Things: preview the exact count, apply, and undo.
/* eslint-disable @typescript-eslint/no-explicit-any -- new service-only tables are not in generated types yet. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const BULK_MAX_ITEMS = 500;
export const BULK_UNDO_HOURS = 24;

const BulkScope = z.object({
  ids: z.array(z.string().uuid()).max(BULK_MAX_ITEMS).optional(),
  username: z.string().trim().max(40).optional(),
  keyword: z.string().trim().max(80).optional(),
  min_reports: z.number().int().min(0).max(1000).optional(),
  within_hours: z
    .number()
    .int()
    .min(1)
    .max(24 * 365)
    .optional(),
});
const BulkAction = z.enum(["hide", "unhide", "remove"]);
type Scope = z.infer<typeof BulkScope>;
type Action = z.infer<typeof BulkAction>;

async function requireAdmin(permission: "content:read" | "content:write" | "content:delete") {
  const { requireAdminAccess, recordAdminAudit } = await import("@/lib/admin-rbac.server");
  const actor = await requireAdminAccess(permission);
  return { actor, audit: (action: string) => recordAdminAudit({ action, permission }) };
}

function permissionFor(action: Action) {
  return action === "remove" ? ("content:delete" as const) : ("content:write" as const);
}

function hasFilter(scope: Scope) {
  return Boolean(
    scope.ids?.length ||
    scope.username ||
    scope.keyword ||
    (scope.min_reports ?? 0) > 0 ||
    scope.within_hours,
  );
}

/** Finds the Things a scope + action would touch. Already-matching rows are skipped. */
async function findTargets(db: any, scope: Scope, action: Action) {
  let q = db
    .from("things")
    .select("id, user_id, title, hidden, paused_hidden, deleted_at, moderation_removed_at")
    .order("created_at", { ascending: false })
    .limit(BULK_MAX_ITEMS + 1);
  if (scope.ids?.length) q = q.in("id", scope.ids);
  if (scope.username) {
    const { data: prof } = await db
      .from("profiles")
      .select("id")
      .ilike("username", scope.username.replace(/^@/, "").replace(/[%_\\]/g, ""))
      .maybeSingle();
    if (!prof) return { rows: [] as any[], capped: false };
    q = q.eq("user_id", prof.id);
  }
  if (scope.keyword) {
    const safe = scope.keyword.replace(/[%_,()]/g, " ").trim();
    if (safe) q = q.or(`title.ilike.%${safe}%,raw_text.ilike.%${safe}%`);
  }
  if ((scope.min_reports ?? 0) > 0) q = q.gte("report_count", scope.min_reports);
  if (scope.within_hours)
    q = q.gte("created_at", new Date(Date.now() - scope.within_hours * 3600_000).toISOString());
  if (action === "hide") q = q.eq("hidden", false).is("deleted_at", null);
  if (action === "unhide") q = q.eq("hidden", true).is("deleted_at", null);
  if (action === "remove") q = q.is("deleted_at", null);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as any[];
  return { rows: rows.slice(0, BULK_MAX_ITEMS), capped: rows.length > BULK_MAX_ITEMS };
}

export const adminBulkPreview = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ scope: BulkScope, action: BulkAction }).parse(i))
  .handler(async ({ data }) => {
    await requireAdmin("content:read");
    if (!hasFilter(data.scope)) return { error: "Pick Things or add at least one filter." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { rows, capped } = await findTargets(supabaseAdmin as any, data.scope, data.action);
    const owners = new Set(rows.map((r) => r.user_id).filter(Boolean));
    return {
      error: null as string | null,
      count: rows.length,
      owners: owners.size,
      capped,
      sample: rows.slice(0, 5).map((r) => ({ id: r.id as string, title: r.title as string })),
    };
  });

export const adminBulkApply = createServerFn({ method: "POST" })
  .inputValidator((i) =>
    z
      .object({
        scope: BulkScope,
        action: BulkAction,
        expected_count: z.number().int().min(1).max(BULK_MAX_ITEMS),
      })
      .parse(i),
  )
  .handler(async ({ data }) => {
    const { actor, audit } = await requireAdmin(permissionFor(data.action));
    if (!hasFilter(data.scope)) return { error: "Pick Things or add at least one filter." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { rows, capped } = await findTargets(db, data.scope, data.action);
    if (rows.length === 0) return { error: "Nothing matches anymore." };
    if (capped || rows.length !== data.expected_count)
      return { error: `The match changed to ${rows.length} Things. Preview again.` };

    const before = rows.map((r) => ({
      id: r.id,
      hidden: r.hidden,
      paused_hidden: r.paused_hidden ?? false,
      deleted_at: r.deleted_at,
      moderation_removed_at: r.moderation_removed_at,
    }));
    const { data: batchId, error: applyError } = await db.rpc("admin_bulk_apply", {
      p_action: data.action,
      p_ids: rows.map((r) => r.id),
      p_before: before,
      p_actor: actor.username,
      p_description: describeScope(data.scope),
    });
    if (applyError) {
      console.error("adminBulkApply transaction failed:", applyError);
      return {
        error: "Bulk action could not be confirmed. Check Recent bulk actions before retrying.",
      };
    }
    if (typeof batchId !== "string") {
      console.error("adminBulkApply returned no batch ID:", batchId);
      return {
        error: "Bulk action could not be confirmed. Check Recent bulk actions before retrying.",
      };
    }

    // Notifications and audit are deliberately post-commit and best-effort; their failure does not roll back moderation.
    if (data.action !== "unhide") {
      const perOwner = new Map<string, number>();
      for (const r of rows)
        if (r.user_id) perOwner.set(r.user_id, (perOwner.get(r.user_id) ?? 0) + 1);
      const messages = Array.from(perOwner.entries()).map(([owner, n]) => ({
        recipient_id: owner,
        kind: "moderation",
        title:
          data.action === "hide"
            ? "Some of your Things were hidden"
            : "Some of your Things were removed",
        body: `A moderator ${data.action === "hide" ? "hid" : "removed"} ${n} of your Things after review.`,
        meta: { bulk_action_id: batchId },
      }));
      if (messages.length) {
        const { error } = await db.from("system_messages").insert(messages);
        if (error)
          console.error("Bulk moderation committed, but notifications failed:", error.message);
      }
    }
    try {
      await audit(`adminBulk:${data.action}:${rows.length}`);
    } catch (error) {
      console.error("Bulk moderation committed, but audit logging failed:", error);
    }
    return { error: null as string | null, batch_id: batchId, count: rows.length };
  });

export const adminBulkUndo = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ batch_id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: batch, error: batchReadError } = await db
      .from("admin_bulk_actions")
      .select("id, action")
      .eq("id", data.batch_id)
      .maybeSingle();
    if (batchReadError) {
      console.error("adminBulkUndo batch lookup failed:", batchReadError);
      return { error: "Could not load that bulk action." };
    }
    if (!batch) return { error: "Batch not found." };
    const { audit } = await requireAdmin(permissionFor(batch.action));
    const { data: result, error } = await db.rpc("admin_bulk_undo", { p_batch_id: data.batch_id });
    if (error) {
      console.error("adminBulkUndo transaction failed:", error);
      const message = error.message.toLowerCase();
      if (message.includes("already undone"))
        return { error: "This bulk action was already undone." };
      if (message.includes("24 hours")) return { error: "Undo is only available for 24 hours." };
      if (message.includes("state changed") || message.includes("changed or was removed"))
        return { error: "A Thing changed after this action, so the undo was not applied." };
      return { error: "Undo could not be confirmed. Check the batch status before retrying." };
    }
    if (result == null || !Number.isInteger(Number(result)) || Number(result) < 0)
      return { error: "Undo could not be confirmed. Check the batch status before retrying." };
    const count = Number(result);
    try {
      await audit(`adminBulkUndo:${batch.action}:${count}`);
    } catch (auditError) {
      console.error("Bulk undo committed, but audit logging failed:", auditError);
    }
    return { error: null as string | null, count };
  });

export const adminListBulkActions = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin("content:read");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await (supabaseAdmin as any)
    .from("admin_bulk_actions")
    .select("id, action, actor, description, item_count, created_at, undone_at")
    .order("created_at", { ascending: false })
    .limit(10);
  return {
    items: (data ?? []) as Array<{
      id: string;
      action: Action;
      actor: string;
      description: string;
      item_count: number;
      created_at: string;
      undone_at: string | null;
    }>,
    undoHours: BULK_UNDO_HOURS,
  };
});

function describeScope(scope: Scope) {
  const parts: string[] = [];
  if (scope.ids?.length) parts.push(`${scope.ids.length} selected`);
  if (scope.username) parts.push(`@${scope.username.replace(/^@/, "")}`);
  if (scope.keyword) parts.push(`“${scope.keyword}”`);
  if ((scope.min_reports ?? 0) > 0) parts.push(`${scope.min_reports}+ reports`);
  if (scope.within_hours) parts.push(`last ${scope.within_hours}h`);
  return parts.join(" · ");
}
