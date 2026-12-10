/* eslint-disable @typescript-eslint/no-explicit-any -- Service-role tables are introduced by live migrations before generated types refresh. */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getAdminSession } from "@/lib/admin-session.server";
import { isMissingPostgresColumn } from "@/lib/db-errors";
import { UserFacingError } from "@/lib/user-errors";

export const ADMIN_PERMISSIONS = [
  "admin:read",
  "users:read",
  "users:write",
  "users:delete",
  "content:read",
  "content:write",
  "content:delete",
  "reports:read",
  "reports:write",
  "support:read",
  "support:write",
  "ads:read",
  "ads:write",
  "api:read",
  "api:write",
  "maintenance:write",
  "messages:write",
  "admin:manage",
  "logs:read",
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

export type AdminActor = {
  userId: string | null;
  username: string;
  permissions: AdminPermission[];
  mode: "account";
};

function hasPermission(permissions: string[], required: AdminPermission): boolean {
  return permissions.includes(required) || permissions.includes("admin:manage");
}

async function getAccountActor(userId: string): Promise<AdminActor | null> {
  const { data: member } = await (supabaseAdmin as any)
    .from("admin_members")
    .select("user_id, username, permissions, active")
    .eq("user_id", userId)
    .maybeSingle();
  if (!member?.active) return null;
  const optionalColumns = new Set(["paused_at", "suspended_until"]);
  let profile: any = null;
  let profileError: any = null;
  while (true) {
    const columns = ["username", ...optionalColumns].join(", ");
    const result = await (supabaseAdmin as any)
      .from("profiles")
      .select(columns)
      .eq("id", userId)
      .maybeSingle();
    profile = result.data;
    profileError = result.error;
    if (!profileError) break;
    const missingColumn = Array.from(optionalColumns).find((column) =>
      isMissingPostgresColumn(profileError, column),
    );
    if (!missingColumn) return null;
    optionalColumns.delete(missingColumn);
  }
  if (profileError || !profile) return null;
  if (profile.paused_at) return null;
  if (profile.suspended_until && new Date(profile.suspended_until).getTime() > Date.now()) {
    return null;
  }
  const username = profile?.username ?? member.username;
  const permissions = (Array.isArray(member.permissions) ? member.permissions : []).filter(
    (value: string): value is AdminPermission =>
      (ADMIN_PERMISSIONS as readonly string[]).includes(value),
  );
  return {
    userId,
    username,
    permissions,
    mode: "account",
  };
}

export async function getCurrentAdminActor(): Promise<AdminActor | null> {
  const session = await getAdminSession();
  if (!session.data.unlocked || session.data.mode !== "account" || !session.data.actor_user_id)
    return null;
  return getAccountActor(session.data.actor_user_id);
}

export async function getOptionalAdminActorId(): Promise<string | null> {
  const actor = await getCurrentAdminActor();
  return actor?.userId ?? null;
}

export async function recordAdminAudit(input: {
  action: string;
  permission?: AdminPermission | null;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const actor = await getCurrentAdminActor();
  if (!actor) return;
  const metadata = Object.fromEntries(
    Object.entries(input.metadata ?? {})
      .filter(([key]) => !/(password|secret|token|authorization|api_key)/i.test(key))
      .map(([key, value]) => [
        key,
        typeof value === "string" ||
        typeof value === "number" ||
        typeof value === "boolean" ||
        value === null
          ? value
          : String(value),
      ]),
  );
  try {
    await (supabaseAdmin as any).from("admin_audit_logs").insert({
      actor_user_id: actor.userId,
      actor_username: actor.username,
      actor_mode: actor.mode,
      action: input.action.slice(0, 120),
      permission: input.permission ?? null,
      target_type: input.targetType?.slice(0, 80) ?? null,
      target_id: input.targetId?.slice(0, 200) ?? null,
      metadata,
    });
  } catch (error) {
    console.error("admin audit write failed", error);
  }
}

export async function requireAdminAccess(
  required: AdminPermission = "admin:read",
): Promise<AdminActor> {
  const actor = await getCurrentAdminActor();
  if (!actor) throw new UserFacingError("Admin account login required");
  if (!hasPermission(actor.permissions, required))
    throw new UserFacingError("Admin permission denied");
  return actor;
}

export async function getAdminStatus(): Promise<{
  unlocked: boolean;
  account: boolean;
  username: string | null;
  permissions: AdminPermission[];
  mode: "account" | null;
}> {
  const actor = await getCurrentAdminActor();
  return {
    unlocked: Boolean(actor),
    account: actor?.mode === "account",
    username: actor?.username ?? null,
    permissions: actor?.permissions ?? [],
    mode: actor?.mode ?? null,
  };
}
