/* eslint-disable @typescript-eslint/no-explicit-any -- API service tables are service-role-only and migrations precede generated types. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  isEmailApiContact,
  isValidApiContact,
  RESEARCH_API_AVAILABLE,
  RESEARCH_API_PAUSE_MESSAGE,
  RESEARCH_API_TERMS_VERSION,
} from "@/lib/api/research-availability";
import { API_PLAN_KEYS, API_SCOPES_OPEN, type ApiScope } from "@/lib/api/api-catalog";
import { UserFacingError, userErrorMessage } from "@/lib/user-errors";

const ApiAccessRequestInput = z.object({
  applicant_name: z.string().trim().min(2).max(120),
  contact: z
    .string()
    .trim()
    .min(5)
    .max(160)
    .refine(isValidApiContact, "Enter a valid email address or phone number."),
  // Honeypot: real people never see or fill this field.
  website: z.string().max(0).optional().or(z.literal("")),
  organization: z.string().trim().max(160).optional().or(z.literal("")),
  use_case: z.string().trim().min(20).max(3000),
  requested_scopes: z.array(z.enum(API_SCOPES_OPEN)).min(1).max(API_SCOPES_OPEN.length),
  expected_volume: z.enum(API_PLAN_KEYS),
  // Applicants must accept the Terms of Research API.
  accepted_terms: z.literal(true),
});

const PROCESSED_APPLICATION_STATUSES = ["approved", "waitlist", "declined"] as const;

async function encryptionKey() {
  const { createHash } = await import("node:crypto");
  const secret = process.env.API_KEY_ENCRYPTION_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("API key encryption is not configured.");
  return createHash("sha256").update(secret, "utf8").digest();
}

async function hashApiKey(value: string) {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(value, "utf8").digest("hex");
}

async function encryptApiKey(value: string) {
  const { createCipheriv, randomBytes } = await import("node:crypto");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ciphertext].map((part) => part.toString("base64url")).join(".");
}

async function decryptApiKey(value: string) {
  try {
    const { createDecipheriv } = await import("node:crypto");
    const [ivText, tagText, ciphertextText] = value.split(".");
    if (!ivText || !tagText || !ciphertextText) return null;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      await encryptionKey(),
      Buffer.from(ivText, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tagText, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextText, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

async function safeKey(row: any) {
  return {
    id: row.id,
    request_id: row.request_id,
    name: row.name,
    key_prefix: row.key_prefix,
    scopes: Array.isArray(row.scopes) ? row.scopes : [],
    rate_plan: row.rate_plan,
    created_at: row.created_at,
    last_used_at: row.last_used_at,
    expires_at: row.expires_at,
    revoked_at: row.revoked_at,
    api_key: row.secret_ciphertext ? await decryptApiKey(row.secret_ciphertext) : null,
  };
}

/** Issues one encrypted, owner-readable key after an approved request. Admin never calls this directly. */
export async function issueApiKeyForApprovedRequest(requestId: string) {
  if (!RESEARCH_API_AVAILABLE) return { ok: false as const, error: RESEARCH_API_PAUSE_MESSAGE };

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const { data: request, error: requestError } = await db
    .from("api_access_requests")
    .select("id, user_id, applicant_name, organization, requested_scopes, expected_volume, status")
    .eq("id", requestId)
    .maybeSingle();
  if (requestError || !request) return { ok: false as const, error: "Request not found." };
  if (request.status !== "approved")
    return { ok: false as const, error: "Approve the application before issuing access." };
  if (!request.user_id)
    return {
      ok: false as const,
      error:
        "This applicant has no SameThing. account yet. Reach them at their contact; the key is issued when they sign in with the same email.",
    };

  const { data: existing } = await db
    .from("api_keys")
    .select("id, secret_ciphertext")
    .eq("request_id", request.id)
    .is("revoked_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing) return { ok: true as const, created: false as const, key_id: existing.id };

  const { randomBytes } = await import("node:crypto");
  const token = `st_live_${randomBytes(32).toString("base64url")}`;
  const { data: authUser } = await db.auth.admin.getUserById(request.user_id);
  const workspaceEmail = authUser?.user?.email ?? "workspace-account";
  const { data: key, error } = await db
    .from("api_keys")
    .insert({
      request_id: request.id,
      user_id: request.user_id,
      name: `${request.organization || request.applicant_name} API`,
      applicant_name: request.applicant_name,
      email: workspaceEmail,
      organization: request.organization ?? null,
      key_prefix: token.slice(0, 20),
      secret_hash: await hashApiKey(token),
      secret_ciphertext: await encryptApiKey(token),
      // Things and Quotes scopes are not served for now; issue only the open scopes.
      scopes: (() => {
        const open = (request.requested_scopes as string[]).filter((scope) =>
          (API_SCOPES_OPEN as readonly string[]).includes(scope),
        );
        return Array.from(new Set(open.length ? open : ["metadata:read"]));
      })(),
      rate_plan: request.expected_volume,
      expires_at: null,
      created_by: null,
    })
    .select("id")
    .single();
  if (error || !key)
    return {
      ok: false as const,
      error: error ? userErrorMessage(error) : "Could not issue access.",
    };

  const { error: grantError } = await db.rpc("api_grant_monthly_credits", {
    _user_id: request.user_id,
  });
  if (grantError) {
    await db.from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", key.id);
    return { ok: false as const, error: "Could not initialize the API workspace allowance." };
  }

  return { ok: true as const, created: true as const, key_id: key.id };
}

/** Applications are open to everyone; if the applicant happens to be signed in, link the account. */
async function optionalSignedInUser() {
  try {
    const { getRequest } = await import("@tanstack/react-start/server");
    const header = getRequest()?.headers?.get("authorization");
    if (!header?.startsWith("Bearer ")) return null;
    const token = header.slice("Bearer ".length).trim();
    if (!token) return null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.auth.getUser(token);
    if (!data.user) return null;
    return { id: data.user.id, email: data.user.email?.toLowerCase() ?? null };
  } catch {
    return null;
  }
}

export const submitApiAccessRequest = createServerFn({ method: "POST" })
  .inputValidator((input) => ApiAccessRequestInput.parse(input))
  .handler(async ({ data }) => {
    if (!RESEARCH_API_AVAILABLE) return { ok: false as const, error: RESEARCH_API_PAUSE_MESSAGE };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const signedIn = await optionalSignedInUser();
    const contact = isEmailApiContact(data.contact) ? data.contact.toLowerCase() : data.contact;

    // Light flood guard for open applications.
    const { count: lastHour } = await db
      .from("api_access_requests")
      .select("id", { count: "exact", head: true })
      .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
    if ((lastHour ?? 0) >= 30)
      return {
        ok: false as const,
        error: "We are receiving many applications right now. Please try again later.",
      };

    const select = "id, status, created_at, retry_after";
    const [{ data: byContact }, byUser] = await Promise.all([
      db
        .from("api_access_requests")
        .select(select)
        .eq("contact", contact)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      signedIn
        ? db
            .from("api_access_requests")
            .select(select)
            .eq("user_id", signedIn.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const recent = [byContact, byUser.data]
      .filter(Boolean)
      .sort((a: any, b: any) => (a.created_at < b.created_at ? 1 : -1))[0] as any;

    if (recent && ["pending", "reviewing", "approved"].includes(recent.status)) {
      return {
        ok: true as const,
        duplicate: true as const,
        signed_in: Boolean(signedIn),
        message: "There is already an active API access request for this contact.",
        request: recent,
      };
    }
    if (recent?.retry_after && new Date(recent.retry_after).getTime() > Date.now()) {
      const waitDays = Math.max(
        1,
        Math.ceil((new Date(recent.retry_after).getTime() - Date.now()) / (24 * 60 * 60 * 1000)),
      );
      return {
        ok: false as const,
        cooldown: true as const,
        error: `Please wait ${waitDays} more day${waitDays === 1 ? "" : "s"} before re-applying.`,
        retry_after: recent.retry_after,
      };
    }

    const { data: request, error } = await db
      .from("api_access_requests")
      .insert({
        user_id: signedIn?.id ?? null,
        applicant_name: data.applicant_name,
        email: isEmailApiContact(contact) ? contact : (signedIn?.email ?? null),
        contact,
        organization: data.organization?.trim() || null,
        use_case: data.use_case,
        requested_scopes: [...new Set(data.requested_scopes)],
        expected_volume: data.expected_volume,
        terms_version: RESEARCH_API_TERMS_VERSION,
        terms_accepted_at: new Date().toISOString(),
        application_notice_seen_at: null,
        retry_after: null,
      })
      .select("id, status, created_at, requested_scopes, expected_volume")
      .single();
    if (error || !request)
      return { ok: false as const, error: "We could not save your API access request." };
    return {
      ok: true as const,
      duplicate: false as const,
      signed_in: Boolean(signedIn),
      message: "Request received. We will review the scope before access is enabled.",
      request,
    };
  });

export const getMyApiDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!RESEARCH_API_AVAILABLE) throw new UserFacingError(RESEARCH_API_PAUSE_MESSAGE);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    // An application sent without signing in joins this workspace once the same email signs in.
    const accountEmail =
      typeof context.claims.email === "string" ? context.claims.email.toLowerCase() : null;
    if (accountEmail) {
      const { data: joined } = await db
        .from("api_access_requests")
        .update({ user_id: context.userId })
        .is("user_id", null)
        .eq("contact", accountEmail)
        .select("id, status");
      for (const row of joined ?? []) {
        if (row.status === "approved") await issueApiKeyForApprovedRequest(row.id);
      }
    }

    const [{ data: requests, error: requestError }, { data: profile, error: profileError }] =
      await Promise.all([
        db
          .from("api_access_requests")
          .select(
            "id, applicant_name, organization, use_case, requested_scopes, expected_volume, status, admin_note, reviewed_at, created_at, updated_at, application_notice_seen_at, retry_after",
          )
          .eq("user_id", context.userId)
          .order("created_at", { ascending: false })
          .limit(10),
        db
          .from("profiles")
          .select("api_credits, plan, premium_until")
          .eq("id", context.userId)
          .maybeSingle(),
      ]);
    if (requestError || profileError)
      throw new UserFacingError("The API workspace is temporarily unavailable.");

    const activeRequest = (requests ?? [])[0] ?? null;
    let applicationNotice = null;
    if (
      activeRequest &&
      PROCESSED_APPLICATION_STATUSES.includes(
        activeRequest.status as (typeof PROCESSED_APPLICATION_STATUSES)[number],
      ) &&
      !activeRequest.application_notice_seen_at
    ) {
      const { data: claimed } = await db.rpc("claim_api_application_notice", {
        _user_id: context.userId,
        _request_id: activeRequest.id,
      });
      if (claimed) applicationNotice = activeRequest;
    }
    if (activeRequest?.status === "approved") {
      await db.rpc("api_grant_monthly_credits", { _user_id: context.userId });
    }

    const { data: ledger, error: ledgerError } = await db
      .from("api_credit_ledger")
      .select("id, amount, reason, request_id, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(40);
    if (ledgerError) throw new UserFacingError("The API workspace is temporarily unavailable.");

    const { data: keys, error: keyError } = await db
      .from("api_keys")
      .select(
        "id, request_id, name, key_prefix, scopes, rate_plan, created_at, last_used_at, expires_at, revoked_at, secret_ciphertext",
      )
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(10);
    if (keyError) throw new UserFacingError("The API workspace is temporarily unavailable.");

    const { data: refreshedProfile } = await db
      .from("profiles")
      .select("api_credits, plan, premium_until")
      .eq("id", context.userId)
      .maybeSingle();
    return {
      requests: requests ?? [],
      active_request: activeRequest,
      application_notice: applicationNotice,
      keys: await Promise.all((keys ?? []).map(safeKey)),
      api_credits: Number(refreshedProfile?.api_credits ?? profile?.api_credits ?? 0),
      ledger: ledger ?? [],
    };
  });

/** The owner revokes their own key; it stops working immediately. */
export const revokeMyApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ key_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: revoked, error } = await db
      .from("api_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.key_id)
      .eq("user_id", context.userId)
      .is("revoked_at", null)
      .select("id");
    if (error) throw new UserFacingError("Could not revoke the key. Please try again.");
    if (!revoked?.length) throw new UserFacingError("This key is already revoked.");
    return { ok: true as const };
  });

export type ApiDashboardData = Awaited<ReturnType<typeof getMyApiDashboard>>;
export type ApiDashboardScope = ApiScope;
