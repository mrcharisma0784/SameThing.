import { PromotionsPanel } from "@/components/PromotionsPanel";
import { ParentReviewPanel } from "@/components/ParentReviewPanel";
import { createFileRoute } from "@tanstack/react-router";
import {
  adminBulkApply,
  adminBulkPreview,
  adminBulkUndo,
  adminListBulkActions,
} from "@/lib/api/admin-bulk.functions";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { displayBio } from "@/lib/profile-display";
import { AVATARS } from "@/lib/avatars";
import { ProfileGlyph } from "@/components/ProfileGlyph";
import {
  adminAccountLogin,
  adminStatus,
  adminLogout,
  adminOverview,
  adminListUsers,
  adminUserDetail,
  adminBanUser,
  adminSuspendUser,
  adminListSuspensionAppeals,
  adminResolveSuspensionAppeal,
  adminSetPremiumAccess,
  adminWarnUser,
  adminListThings,
  adminHideThing,
  adminDeleteThing,
  adminListReports,
  adminResolveReport,
  adminSendReportMessage,
  adminClearAccountDataRequests,
  adminListSupportRequests,
  adminUpdateSupportRequest,
  adminListFeedback,
  adminReplyFeedback,
  adminListFeedbackPrompts,
  adminListFeedbackPromptResponses,
  adminDeleteFeedbackPrompt,
  adminUpsertFeedbackPrompt,
  adminListApiAccessRequests,
  adminUpdateApiAccessRequest,
  adminListApiKeys,
  adminRevokeApiKey,
  adminListAuditLogs,
  adminListAdminMembers,
  adminUpsertAdminMember,
  adminSendSystemMessage,
  adminListBannedWords,
  adminAddBannedWord,
  adminDeleteBannedWord,
} from "@/lib/api/admin.functions";
import {
  adminGetMaintenanceStatus,
  adminSetMaintenanceMode,
  adminSetMaintenanceTargets,
} from "@/lib/api/maintenance.functions";
import {
  Check,
  ChevronRight,
  CircleAlert,
  FlaskConical,
  LockKeyhole,
  Settings2,
  Wrench,
} from "lucide-react";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Admin · SameThing." }, { name: "robots", content: "noindex,nofollow" }],
  }),
  component: AdminPage,
});

type Tab =
  | "overview"
  | "users"
  | "appeals"
  | "parents"
  | "things"
  | "reports"
  | "support"
  | "feedback"
  | "api"
  | "promotions"
  | "messages"
  | "banned"
  | "maintenance"
  | "logs"
  | "access";

type AdminStatus = {
  unlocked: boolean;
  account: boolean;
  username: string | null;
  permissions: string[];
  mode: "account" | null;
};

const ADMIN_PERMISSION_OPTIONS = [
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
  "logs:read",
  "admin:manage",
] as const;

const ADMIN_TAB_REQUIREMENTS: Record<Tab, string> = {
  overview: "admin:read",
  users: "users:read",
  appeals: "users:read",
  parents: "users:write",
  things: "content:read",
  reports: "reports:read",
  support: "support:read",
  feedback: "support:read",
  api: "api:read",
  promotions: "admin:manage",
  messages: "messages:write",
  banned: "content:read",
  maintenance: "maintenance:write",
  logs: "logs:read",
  access: "admin:manage",
};

function canAccessAdminTab(state: AdminStatus, tab: Tab) {
  return (
    state.permissions.includes("admin:manage") ||
    state.permissions.includes(ADMIN_TAB_REQUIREMENTS[tab])
  );
}

function AdminPage() {
  const [adminState, setAdminState] = useState<AdminStatus | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const statusFn = useServerFn(adminStatus);
  const logoutFn = useServerFn(adminLogout);

  const refreshStatus = () =>
    statusFn()
      .then((result) => setAdminState(result as AdminStatus))
      .catch(() =>
        setAdminState({
          unlocked: false,
          account: false,
          username: null,
          permissions: [],
          mode: null,
        }),
      );

  useEffect(() => {
    refreshStatus(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [statusFn]);

  if (adminState === null) return <div className="p-8 text-sm text-muted-foreground">Loading…</div>;
  if (!adminState.unlocked) return <LoginScreen onOk={() => void refreshStatus()} />;

  const allTabs: Tab[] = [
    "overview",
    "users",
    "appeals",
    "parents",
    "things",
    "reports",
    "support",
    "feedback",
    "api",
    "promotions",
    "messages",
    "banned",
    "maintenance",
    "logs",
  ];
  const visibleTabs = allTabs.filter((item) => canAccessAdminTab(adminState, item));
  const activeTab = canAccessAdminTab(adminState, tab) ? tab : (visibleTabs[0] ?? "overview");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <h1 className="brand-mark text-xl text-foreground">
            SameThing · Admin<span className="dot">.</span>
          </h1>
          <div className="flex items-center gap-3">
            <button
              className="rounded-full border border-border px-3 py-1 text-xs hover:bg-secondary"
              onClick={async () => {
                await logoutFn();
                setAdminState({
                  unlocked: false,
                  account: false,
                  username: null,
                  permissions: [],
                  mode: null,
                });
              }}
            >
              Sign out
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2 pb-2 text-sm">
          {visibleTabs.map((t) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                if (t !== "reports") setReportTargetId(null);
              }}
              className={
                "whitespace-nowrap rounded-full px-3 py-1.5 text-xs uppercase tracking-widest transition-colors " +
                (activeTab === t
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground")
              }
            >
              {t === "messages"
                ? "Broadcasting"
                : t === "api"
                  ? "API Access"
                  : t === "logs"
                    ? "Admin Logs"
                    : t === "access"
                      ? "Admin Access"
                      : t === "banned"
                        ? "Filter"
                        : t}
            </button>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        {activeTab === "overview" && <Overview />}
        {activeTab === "users" && <UsersPanel />}
        {activeTab === "appeals" && <AppealsPanel />}
        {activeTab === "parents" && <ParentReviewPanel />}
        {activeTab === "things" && <ThingsPanel />}
        {activeTab === "reports" && <ReportsPanel targetId={reportTargetId} />}
        {activeTab === "support" && <SupportPanel />}
        {activeTab === "feedback" && <FeedbackPanel />}
        {activeTab === "api" && <ApiAccessPanel />}
        {activeTab === "promotions" && <PromotionsPanel />}
        {activeTab === "messages" && <MessagesPanel />}
        {activeTab === "banned" && <BannedPanel />}
        {activeTab === "maintenance" && <MaintenancePanel />}
        {activeTab === "logs" && <AdminLogsPanel />}
        {activeTab === "access" && <AdminAccessPanel />}
      </main>
    </div>
  );
}

const ADMIN_GOOGLE_KEY = "samething:admin-google-login";

function LoginScreen({ onOk }: { onOk: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const accountLogin = useServerFn(adminAccountLogin);
  const returnedFromGoogle = useRef(false);

  const verifySession = async (): Promise<boolean> => {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) {
      setErr("Sign in to your SameThing. account first, then return here.");
      return false;
    }
    const result = await accountLogin({ data: { accessToken: data.session.access_token } });
    if (result.ok) {
      onOk();
      return true;
    }
    setErr(result.error ?? "Admin account sign-in failed.");
    return false;
  };

  const loginWithAccount = async () => {
    setBusy(true);
    setErr(null);
    try {
      await verifySession();
    } catch {
      setErr("Admin account sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  /** Opens Google's account chooser; we come back to /admin and verify admin access. */
  const loginWithGoogle = async () => {
    setBusy(true);
    setErr(null);
    try {
      try {
        window.localStorage.setItem(ADMIN_GOOGLE_KEY, String(Date.now()));
      } catch {
        setErr("Your browser blocked storage, so Google sign-in can't continue.");
        setBusy(false);
        return;
      }
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: new URL("/admin", window.location.origin).toString(),
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) throw error;
      if (data.url) window.location.assign(data.url);
    } catch {
      try {
        window.localStorage.removeItem(ADMIN_GOOGLE_KEY);
      } catch {
        // ignore
      }
      setErr("Google sign-in could not start. Please try again.");
      setBusy(false);
    }
  };

  // Back from the Google account chooser: sign in as admin if this account has access.
  useEffect(() => {
    if (returnedFromGoogle.current) return;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(ADMIN_GOOGLE_KEY);
    } catch {
      return;
    }
    if (!raw) return;
    returnedFromGoogle.current = true;
    try {
      window.localStorage.removeItem(ADMIN_GOOGLE_KEY);
    } catch {
      // ignore
    }
    const startedAt = Number(raw);
    if (!Number.isFinite(startedAt) || Date.now() - startedAt > 10 * 60 * 1000) return;
    setBusy(true);
    void verifySession()
      .catch(() => setErr("Admin account sign-in failed. Please try again."))
      .finally(() => setBusy(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-5 sm:p-8">
      <div className="pointer-events-none absolute inset-0 opacity-60" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 h-[32rem] w-[32rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-accent/10" />
        <div className="absolute left-1/2 top-1/2 h-[23rem] w-[23rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-accent/10" />
      </div>
      <div className="relative w-full max-w-md space-y-5 rounded-[2rem] border border-accent/20 bg-card/95 p-6 shadow-lg backdrop-blur sm:p-7">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-accent/35 bg-accent/10 text-accent">
            <LockKeyhole className="h-5 w-5" strokeWidth={1.6} />
          </span>
          <div>
            <p className="font-serif text-xl italic text-foreground">SameThing.</p>
            <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              private control room
            </p>
          </div>
        </div>
        <div>
          <h1 className="text-lg font-medium text-foreground">Admin access</h1>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Choose your Google account. Only accounts with active admin access can continue.
          </p>
        </div>
        {err && (
          <p className="rounded-xl border border-destructive/25 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {err}
          </p>
        )}
        <button
          disabled={busy}
          type="button"
          onClick={() => void loginWithGoogle()}
          className="h-11 w-full rounded-xl border border-border bg-background text-sm font-medium text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-45"
        >
          {busy ? "Verifying…" : "Continue with Google account"}
        </button>
        <button
          disabled={busy}
          type="button"
          onClick={() => void loginWithAccount()}
          className="w-full text-center text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-45"
        >
          Use the account I'm already signed in with
        </button>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6 rounded-2xl border border-border bg-card p-5 shadow-sm">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

function AdminAccessPanel() {
  const list = useServerFn(adminListAdminMembers);
  const upsert = useServerFn(adminUpsertAdminMember);
  const [members, setMembers] = useState<
    Array<{
      user_id: string;
      username: string;
      permissions: string[];
      active: boolean;
      created_at: string;
      updated_at: string;
    }>
  >([]);
  const [username, setUsername] = useState("");
  const [permissions, setPermissions] = useState<string[]>(["admin:read"]);
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const result = await list();
    if (result.error) toast.error(result.error);
    else setMembers(result.items as typeof members);
  };

  useEffect(() => {
    void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  const save = async () => {
    if (!username.trim() || permissions.length === 0) return;
    setBusy(true);
    const result = await upsert({ data: { username: username.trim(), permissions, active } });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`Admin access saved for @${result.item.username}.`);
    setUsername("");
    setPermissions(["admin:read"]);
    setActive(true);
    load();
  };

  return (
    <div className="space-y-4">
      <Card title="Account-based admin access">
        <p className="text-sm leading-6 text-muted-foreground">
          Enter an existing SameThing. username. No password is collected here; the person must
          first sign in through the normal account flow. The server verifies the account ID behind
          that username before granting access.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="@username"
            className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
          <label className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
            />{" "}
            Active
          </label>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {ADMIN_PERMISSION_OPTIONS.map((permission) => {
            const checked = permissions.includes(permission);
            return (
              <label
                key={permission}
                className="flex items-center gap-2 rounded-xl border border-border bg-background/40 px-3 py-2 text-xs text-muted-foreground"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setPermissions((current) =>
                      checked
                        ? current.filter((item) => item !== permission)
                        : [...current, permission],
                    )
                  }
                />
                {permission}
              </label>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy || !username.trim() || permissions.length === 0}
          className="mt-4 rounded-full bg-accent px-4 py-2 text-xs text-accent-foreground disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save admin access"}
        </button>
      </Card>
      <Card title={`Admin members · ${members.length}`}>
        <div className="space-y-2">
          {members.map((member) => (
            <div
              key={member.user_id}
              className="rounded-2xl border border-border bg-background/40 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-foreground">@{member.username}</span>
                <span
                  className={`rounded-full px-2 py-1 text-[11px] uppercase tracking-widest ${member.active ? "bg-accent/10 text-accent" : "bg-muted text-muted-foreground"}`}
                >
                  {member.active ? "active" : "inactive"}
                </span>
              </div>
              <p className="mt-2 text-[12px] leading-5 text-muted-foreground">
                {member.permissions.join(" · ")}
              </p>
            </div>
          ))}
          {!members.length && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No account-based admin members yet.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}

function AdminLogsPanel() {
  const list = useServerFn(adminListAuditLogs);
  const [items, setItems] = useState<
    Array<{
      id: string;
      actor_mode: string;
      action: string;
      permission: string | null;
      target_type: string | null;
      target_id: string | null;
      metadata: Record<string, unknown>;
      created_at: string;
    }>
  >([]);
  const [action, setAction] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setBusy(true);
    const result = await list({ data: { limit: 100, offset: 0, action, fromDate, toDate } });
    setBusy(false);
    if (result.error) toast.error(result.error);
    else setItems(result.items as typeof items);
  };

  useEffect(() => {
    void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  return (
    <Card title={`Admin Logs · ${items.length}`}>
      <p className="mb-4 text-sm leading-6 text-muted-foreground">
        Append-only record of admin actions. Secrets, tokens and authorization headers are excluded
        from metadata.
      </p>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <input
          type="date"
          value={fromDate}
          onChange={(event) => setFromDate(event.target.value)}
          aria-label="From date"
          className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
        />
        <input
          type="date"
          value={toDate}
          onChange={(event) => setToDate(event.target.value)}
          aria-label="To date"
          className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
        />
        <input
          value={action}
          onChange={(event) => setAction(event.target.value)}
          placeholder="Filter by action"
          className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
        />
        <button
          type="button"
          onClick={() => void load()}
          disabled={busy}
          className="rounded-full bg-accent px-4 py-2 text-xs text-accent-foreground disabled:opacity-50"
        >
          {busy ? "Loading…" : "Refresh"}
        </button>
      </div>
      <div className="mt-4 space-y-2">
        {items.map((item) => (
          <div key={item.id} className="rounded-2xl border border-border bg-background/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-sm text-foreground">
                <span>{item.action}</span>
              </div>
              <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                {new Date(item.created_at).toLocaleString("en-US")}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-muted-foreground">
              {item.actor_mode} · {item.permission ?? "no permission label"}
              {item.target_type
                ? ` · ${item.target_type}${item.target_id ? `:${item.target_id}` : ""}`
                : ""}
            </p>
            {Object.keys(item.metadata ?? {}).length > 0 && (
              <p className="mt-2 break-words font-mono text-[11px] text-muted-foreground/80">
                {JSON.stringify(item.metadata)}
              </p>
            )}
          </div>
        ))}
        {!items.length && (
          <p className="py-6 text-center text-sm text-muted-foreground">No audit entries yet.</p>
        )}
      </div>
    </Card>
  );
}

// ---------- Overview ----------
function Overview() {
  const fn = useServerFn(adminOverview);
  const [d, setD] = useState<Awaited<ReturnType<typeof adminOverview>> | null>(null);
  useEffect(() => {
    fn()
      .then(setD)
      .catch(() => {});
  }, [fn]);
  if (!d) return <div className="text-sm text-muted-foreground">Loading…</div>;
  const items: Array<[string, number]> = [
    ["Users", d.users],
    ["Premium", d.premium],
    ["Banned", d.banned],
    ["Things", d.things],
    ["Quotes", d.quotes],
    ["Comments", d.comments],
    ["Votes", d.votes],
    ["Follows", d.follows],
    ["Open reports", d.openReports],
    ["Feedback", d.feedback],
    ["Prompts", d.prompts],
    ["Active API keys", d.activeApiKeys],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
      {items.map(([label, val]) => (
        <div key={label} className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
          <div className="mt-1 text-2xl font-bold">{val}</div>
        </div>
      ))}
    </div>
  );
}

// ---------- Users ----------
type UserRow = {
  id: string;
  username: string;
  emoji: string;
  avatar_url?: string | null;
  plan: string;
  language: string;
  created_at: string;
  warnings_count: number;
  banned_at: string | null;
  rare_thing_count: number;
  gender: string | null;
  age_range: string | null;
};

function UsersPanel() {
  const list = useServerFn(adminListUsers);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const reload = () => {
    list({ data: { q: q.trim() || undefined, limit: 50, offset: 0 } }).then((r) => {
      setRows(r.items as UserRow[]);
      setTotal(r.total);
    });
  };
  useEffect(() => {
    reload(); /* eslint-disable-next-line */
  }, []);
  return (
    <>
      <Card title={`Users (${total})`}>
        <div className="mb-3 flex gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search username…"
            className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
            onKeyDown={(e) => {
              if (e.key === "Enter") reload();
            }}
          />
          <button
            onClick={reload}
            className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground"
          >
            Search
          </button>
        </div>
        <div className="overflow-x-auto">
          <div className="min-w-[520px] text-sm">
            <div className="grid grid-cols-[minmax(0,1fr)_110px_76px_76px] items-center gap-4 border-b border-border px-3 py-2 text-[11px] uppercase tracking-widest text-muted-foreground">
              <span>User</span>
              <span>Plan</span>
              <span className="text-right">Warn</span>
              <span className="text-right">Rare</span>
            </div>
            <div className="space-y-2">
              {rows.map((u) => (
                <div
                  key={u.id}
                  className={`grid grid-cols-[minmax(0,1fr)_110px_76px_76px] items-center gap-4 rounded-xl border border-border bg-card px-3 py-3 shadow-sm transition-colors hover:border-accent/40 ${u.banned_at ? "border-destructive/35 bg-destructive/10" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => setSelected(u.id)}
                    className="flex min-w-0 items-center gap-2 text-left hover:text-accent hover:underline"
                  >
                    <ProfileGlyph
                      value={u.emoji}
                      photoUrl={u.avatar_url}
                      className="h-4 w-4 shrink-0"
                    />
                    <span className="truncate">@{u.username}</span>
                  </button>
                  <span className="truncate text-muted-foreground">{u.plan}</span>
                  <span className="text-right tabular-nums">{u.warnings_count}</span>
                  <span className="text-right tabular-nums">{u.rare_thing_count}</span>
                </div>
              ))}
              {!rows.length && (
                <div className="py-6 text-center text-muted-foreground">No users.</div>
              )}
            </div>
          </div>
        </div>
      </Card>
      {selected && (
        <UserDetail
          id={selected}
          onClose={() => {
            setSelected(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function UserDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const fn = useServerFn(adminUserDetail);
  const banFn = useServerFn(adminBanUser);
  const suspendFn = useServerFn(adminSuspendUser);
  const premiumFn = useServerFn(adminSetPremiumAccess);

  const warnFn = useServerFn(adminWarnUser);
  const [d, setD] = useState<Awaited<ReturnType<typeof adminUserDetail>> | null>(null);
  const [warnNote, setWarnNote] = useState("");
  const [premiumPanelOpen, setPremiumPanelOpen] = useState(false);
  const [premiumSelection, setPremiumSelection] = useState<7 | 14 | 30 | 90 | "forever">(30);
  const [customPremiumDays, setCustomPremiumDays] = useState("");
  const [premiumBusy, setPremiumBusy] = useState(false);
  const [premiumUndo, setPremiumUndo] = useState<{
    grant: boolean;
    duration_days: "forever" | number;
  } | null>(null);
  const [banPanelOpen, setBanPanelOpen] = useState(false);
  const [banReason, setBanReason] = useState("");
  const [banBusy, setBanBusy] = useState(false);
  const [suspendPanelOpen, setSuspendPanelOpen] = useState(false);
  const [suspendDays, setSuspendDays] = useState<1 | 3 | 7 | 14 | 30>(7);
  const [customSuspendDays, setCustomSuspendDays] = useState("");
  const [suspendReason, setSuspendReason] = useState("");
  const [suspendBusy, setSuspendBusy] = useState(false);
  const load = () => fn({ data: { id } }).then(setD);
  useEffect(() => {
    load(); /* eslint-disable-next-line */
  }, [id]);
  if (!d) return <Card title="User detail">Loading…</Card>;
  const p = d.profile as Record<string, unknown> | null;
  const premiumUntil = typeof p?.premium_until === "string" ? p.premium_until : null;
  const isPremium =
    p?.plan === "premium" && (!premiumUntil || new Date(premiumUntil).getTime() > Date.now());
  const selectedPremiumDays = customPremiumDays
    ? Number.parseInt(customPremiumDays, 10)
    : premiumSelection;
  const isBanned = !!p?.banned_at;
  const suspendedUntil = typeof p?.suspended_until === "string" ? p.suspended_until : null;
  const isSuspended = !!suspendedUntil && new Date(suspendedUntil).getTime() > Date.now();
  const selectedSuspendDays = customSuspendDays
    ? Number.parseInt(customSuspendDays, 10)
    : suspendDays;
  const submitSuspend = async () => {
    if (!(selectedSuspendDays >= 1 && selectedSuspendDays <= 365)) {
      toast.error("Choose 1–365 days.");
      return;
    }
    setSuspendBusy(true);
    const result = await suspendFn({
      data: { id, days: selectedSuspendDays, reason: suspendReason.trim() },
    });
    setSuspendBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setSuspendPanelOpen(false);
    setSuspendReason("");
    setCustomSuspendDays("");
    toast.success("Account suspended.");
    load();
  };
  const liftSuspension = async () => {
    setSuspendBusy(true);
    const result = await suspendFn({ data: { id, days: null } });
    setSuspendBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Suspension lifted.");
    load();
  };
  const updatePremium = async (grant: boolean) => {
    if (
      grant &&
      (selectedPremiumDays === "forever" || (selectedPremiumDays >= 1 && selectedPremiumDays <= 90))
    ) {
      setPremiumBusy(true);
      const result = await premiumFn({
        data: {
          id,
          grant: true,
          duration_days: selectedPremiumDays as "forever" | number,
        },
      });
      setPremiumBusy(false);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("PremiumThing. access updated.");
      setPremiumUndo({
        grant: isPremium,
        duration_days:
          isPremium && premiumUntil
            ? Math.max(1, Math.ceil((new Date(premiumUntil).getTime() - Date.now()) / 86400000))
            : "forever",
      });
      setPremiumPanelOpen(false);
      load();
      return;
    }
    if (grant) {
      toast.error("Choose 1–90 days or Forever.");
      return;
    }
    setPremiumBusy(true);
    const result = await premiumFn({ data: { id, grant: false, duration_days: "forever" } });
    setPremiumBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("PremiumThing. removed.");
    setPremiumPanelOpen(false);
    load();
  };
  const submitBan = async () => {
    setBanBusy(true);
    await banFn({ data: { id, reason: banReason.trim(), ban: true } });
    setBanBusy(false);
    setBanPanelOpen(false);
    setBanReason("");
    toast.success("Banned.");
    load();
  };
  return (
    <Card title="User detail">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-border bg-background/50 p-4 sm:p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Profile
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <DetailField label="Icon">
              <ProfileGlyph
                value={p?.emoji as string}
                photoUrl={p?.avatar_url as string | null}
                className="inline-block h-4 w-4 align-[-0.2em]"
              />
            </DetailField>
            <DetailField label="Username">@{(p?.username as string) ?? "—"}</DetailField>
            <DetailField label="Plan">{(p?.plan as string) ?? "—"}</DetailField>
            <DetailField label="Gender">{(p?.gender as string) ?? "—"}</DetailField>
            <DetailField label="Age">{(p?.age_range as string) ?? "—"}</DetailField>
            <DetailField label="Language">{(p?.language as string) ?? "—"}</DetailField>
            <DetailField label="Warnings">{String(p?.warnings_count ?? 0)}</DetailField>
            <DetailField label="Rare Things">{String(p?.rare_thing_count ?? 0)}</DetailField>
            <div className="col-span-2 rounded-xl border border-border/70 bg-background/60 px-3 py-2">
              <p className="text-[11px] uppercase tracking-widest text-muted-foreground">Bio</p>
              <p className="mt-1 break-words text-sm leading-5 text-foreground">
                {displayBio(p?.bio as string | null | undefined)}
              </p>
            </div>
            {isSuspended && (
              <div className="col-span-2 rounded-xl border border-border/70 bg-background/60 px-3 py-2">
                <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  Suspended until
                </p>
                <p className="mt-1 break-words text-sm leading-5 text-foreground">
                  {new Date(suspendedUntil as string).toLocaleString()}
                  {typeof p?.suspension_reason === "string" && p.suspension_reason
                    ? ` — ${p.suspension_reason}`
                    : ""}
                </p>
              </div>
            )}
            {isBanned && (
              <div className="col-span-2 rounded-xl border border-border/70 bg-background/60 px-3 py-2">
                <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  Banned
                </p>
                <p className="mt-1 break-words text-sm leading-5 text-foreground">
                  {new Date(p!.banned_at as string).toLocaleString()} —{" "}
                  {(p?.ban_reason as string) ?? ""}
                </p>
              </div>
            )}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-background/50 p-4 sm:p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Auth
          </h3>
          <div className="grid gap-2.5">
            <DetailField label="Email">{d.auth?.email ?? "—"}</DetailField>
            {d.auth?.phone && <DetailField label="Phone">{d.auth.phone}</DetailField>}
            <DetailField label="Provider">{d.auth?.provider ?? "—"}</DetailField>
            <DetailField label="Signed up">
              {d.auth ? new Date(d.auth.created_at).toLocaleString() : "—"}
            </DetailField>
            <DetailField label="Last sign-in">
              {d.auth?.last_sign_in_at ? new Date(d.auth.last_sign_in_at).toLocaleString() : "—"}
            </DetailField>
          </div>
        </div>
      </div>

      <div className="flex flex-col">
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-background/30 p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Top tags used
            </h3>
            <div className="flex flex-wrap gap-2">
              {d.tags.length ? (
                d.tags.slice(0, 20).map((t) => (
                  <span key={t.tag} className="text-xs text-foreground">
                    #{t.tag}({t.count})
                  </span>
                ))
              ) : (
                <span className="text-xs text-muted-foreground">None.</span>
              )}
            </div>
          </div>
        </div>

        <section className="order-last mt-5 rounded-2xl border border-border bg-background/50 p-4 sm:p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Send warning
          </h3>
          <textarea
            value={warnNote}
            onChange={(e) => setWarnNote(e.target.value)}
            rows={2}
            placeholder="Reason / note (goes to their inbox)"
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-5"
          />
          <button
            disabled={!warnNote.trim()}
            onClick={async () => {
              await warnFn({ data: { id, note: warnNote.trim() } });
              toast.success("Warning sent.");
              setWarnNote("");
              load();
            }}
            className="mt-3 rounded-xl bg-amber-500 px-4 py-2.5 text-sm text-accent-foreground disabled:opacity-50"
          >
            Send warning
          </button>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-border/70 pt-4">
            <button
              type="button"
              onClick={() => setPremiumPanelOpen((value) => !value)}
              className="rounded-xl border border-[color:var(--rare)]/50 px-4 py-2.5 text-sm text-[color:var(--rare)]"
            >
              {isPremium ? "Manage Premium" : "Grant Premium"}
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!isBanned) {
                  setBanPanelOpen(true);
                  return;
                }
                await banFn({ data: { id, reason: "", ban: false } });
                toast.success("Unbanned.");
                load();
              }}
              className={
                "rounded-xl px-4 py-2.5 text-sm " +
                (isBanned ? "border border-border" : "bg-destructive text-accent-foreground")
              }
            >
              {isBanned ? "Unban" : "Ban"}
            </button>
            <button
              type="button"
              disabled={suspendBusy}
              onClick={() => (isSuspended ? void liftSuspension() : setSuspendPanelOpen(true))}
              className="rounded-xl border border-border px-4 py-2.5 text-sm text-foreground disabled:opacity-50"
            >
              {isSuspended ? "Lift suspension" : "Suspend"}
            </button>
          </div>
          {premiumPanelOpen && (
            <section className="mt-4 rounded-2xl border border-[color:var(--rare)]/60 bg-background/30 p-4 shadow-[0_0_20px_color-mix(in_srgb,var(--rare)_10%,transparent)]">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-serif text-lg text-foreground">PREMIUMTHING. ACCESS</h3>
                <span className="text-right text-xs text-muted-foreground">
                  {isPremium
                    ? premiumUntil
                      ? `Active · ends ${new Date(premiumUntil).toLocaleDateString()}`
                      : "Active · no end date"
                    : "Inactive"}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {([7, 14, 30, 90] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => {
                      setPremiumSelection(days);
                      setCustomPremiumDays("");
                    }}
                    className={`rounded-full border px-3 py-1.5 text-xs ${!customPremiumDays && premiumSelection === days ? "border-[color:var(--rare)] text-[color:var(--rare)]" : "border-border text-muted-foreground"}`}
                  >
                    {days} days
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setPremiumSelection("forever");
                    setCustomPremiumDays("");
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs ${!customPremiumDays && premiumSelection === "forever" ? "border-[color:var(--rare)] text-[color:var(--rare)]" : "border-border text-muted-foreground"}`}
                >
                  Forever
                </button>
              </div>
              <label className="mt-4 block text-xs uppercase tracking-widest text-muted-foreground">
                Custom length (1–90 days)
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={customPremiumDays}
                  onChange={(event) => setCustomPremiumDays(event.target.value.slice(0, 2))}
                  placeholder="e.g. 45"
                  className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm normal-case tracking-normal text-foreground outline-none focus:border-[color:var(--rare)]"
                />
              </label>
              <p className="mt-3 text-sm text-muted-foreground">
                Granting:{" "}
                <strong className="text-foreground">
                  {selectedPremiumDays === "forever"
                    ? "Forever"
                    : `${selectedPremiumDays || "—"} day(s)`}
                </strong>
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={premiumBusy}
                  onClick={() => void updatePremium(true)}
                  className="rounded-xl bg-[color:var(--rare)] px-3 py-2.5 text-sm text-background disabled:opacity-50"
                >
                  Update gift
                </button>
                {isPremium && (
                  <button
                    type="button"
                    disabled={premiumBusy}
                    onClick={() => void updatePremium(false)}
                    className="rounded-xl border border-border px-3 py-2.5 text-sm text-foreground disabled:opacity-50"
                  >
                    Remove premium
                  </button>
                )}
                {premiumUndo && (
                  <button
                    type="button"
                    disabled={premiumBusy}
                    onClick={async () => {
                      setPremiumBusy(true);
                      const result = await premiumFn({ data: { id, ...premiumUndo } });
                      setPremiumBusy(false);
                      if (!result.ok) {
                        toast.error(result.error);
                        return;
                      }
                      setPremiumUndo(null);
                      toast.success("Premium access undone.");
                      setPremiumPanelOpen(false);
                      load();
                    }}
                    className="rounded-xl border border-amber-500/60 px-3 py-2.5 text-sm text-amber-700 dark:text-amber-300 disabled:opacity-50"
                  >
                    Undo premium
                  </button>
                )}
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                Gifts are timed by default (max 90 days); Forever keeps PremiumThing. active until
                manually removed.
              </p>
            </section>
          )}
        </section>

        <div className="mt-5 rounded-2xl border border-border bg-background/50 p-4 sm:p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Things ({d.things.length})
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {d.things
              .slice(0, 20)
              .map(
                (t: {
                  id: string;
                  title: string;
                  created_at: string;
                  hidden: boolean;
                  same_count: number;
                  nah_count: number;
                }) => (
                  <div
                    key={t.id}
                    className={`rounded-xl border border-border/80 bg-background/60 p-3 transition-colors hover:border-accent/40 ${t.hidden ? "opacity-60" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`line-clamp-2 min-w-0 text-sm leading-5 ${t.hidden ? "text-muted-foreground line-through" : "text-foreground"}`}
                      >
                        {t.title}
                      </p>
                      {t.hidden && (
                        <span className="shrink-0 rounded-full border border-destructive/40 px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-destructive">
                          Hidden
                        </span>
                      )}
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-1.5 text-[11px]">
                      <div className="rounded-lg border border-border/70 px-2 py-1.5">
                        <span className="block uppercase tracking-widest text-muted-foreground">
                          Same
                        </span>
                        <span className="mt-0.5 block text-xs text-emerald-300">
                          {t.same_count}
                        </span>
                      </div>
                      <div className="rounded-lg border border-border/70 px-2 py-1.5">
                        <span className="block uppercase tracking-widest text-muted-foreground">
                          Nah
                        </span>
                        <span className="mt-0.5 block text-xs text-rose-300">{t.nah_count}</span>
                      </div>
                      <div className="rounded-lg border border-border/70 px-2 py-1.5">
                        <span className="block uppercase tracking-widest text-muted-foreground">
                          Dropped
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-foreground">
                          {new Date(t.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>
                ),
              )}
            {!d.things.length && <p className="text-sm text-muted-foreground">None.</p>}
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-border bg-background/50 p-4 sm:p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Recent comments ({d.comments.length})
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {d.comments
              .slice(0, 20)
              .map((c: { id: string; text: string; created_at: string; hidden: boolean }) => (
                <div
                  key={c.id}
                  className={
                    "rounded-xl border border-border/80 bg-background/60 p-3 " +
                    (c.hidden ? "text-muted-foreground line-through" : "")
                  }
                >
                  <p className="line-clamp-4 text-sm leading-5">{c.text}</p>
                  <span className="mt-2 block text-xs text-muted-foreground">
                    {new Date(c.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            {!d.comments.length && <p className="text-sm text-muted-foreground">None.</p>}
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-background/30 p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Vote history ({d.votes.length})
            </h3>
            <div className="grid gap-2">
              {d.votes
                .slice(0, 20)
                .map(
                  (v: { id: string; vote_type: string; thing_id: string; created_at: string }) => (
                    <div
                      key={v.id}
                      className="rounded-xl border border-border/80 bg-background/60 px-3 py-2 text-sm text-foreground"
                    >
                      {v.vote_type === "same" ? "Same" : "Nah"} on {v.thing_id.slice(0, 8)}… ·{" "}
                      <span className="text-xs text-muted-foreground">
                        {new Date(v.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  ),
                )}
              {!d.votes.length && <p className="text-sm text-muted-foreground">None.</p>}
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-background/30 p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Feedback sent ({d.feedback.length})
            </h3>
            <div className="grid gap-2">
              {d.feedback
                .slice(0, 10)
                .map(
                  (f: {
                    id: string;
                    message: string;
                    created_at: string;
                    replied_at: string | null;
                  }) => (
                    <div
                      key={f.id}
                      className="rounded-xl border border-border/80 bg-background/60 p-3"
                    >
                      <p className="line-clamp-4 text-sm leading-5 text-foreground">{f.message}</p>
                      <span className="mt-2 block text-xs text-muted-foreground">
                        {new Date(f.created_at).toLocaleDateString()}{" "}
                        {f.replied_at ? "· replied" : ""}
                      </span>
                    </div>
                  ),
                )}
              {!d.feedback.length && <p className="text-sm text-muted-foreground">None.</p>}
            </div>
          </div>
        </div>
      </div>
      {banPanelOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  Moderation
                </p>
                <h2 className="mt-1 font-serif text-2xl text-foreground">Ban this user?</h2>
              </div>
              <button
                type="button"
                onClick={() => setBanPanelOpen(false)}
                className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-secondary"
              >
                Close
              </button>
            </div>
            <p className="mt-3 text-sm leading-5 text-muted-foreground">
              Add an optional reason. It will be stored with the moderation action.
            </p>
            <textarea
              autoFocus
              value={banReason}
              onChange={(event) => setBanReason(event.target.value)}
              rows={4}
              placeholder="Reason for the ban…"
              className="mt-4 w-full rounded-xl border border-border bg-background px-3 py-3 text-sm leading-5 text-foreground outline-none focus:border-destructive"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBanPanelOpen(false)}
                className="rounded-xl border border-border px-4 py-2.5 text-sm text-muted-foreground hover:bg-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={banBusy}
                onClick={() => void submitBan()}
                className="rounded-xl bg-destructive px-4 py-2.5 text-sm text-accent-foreground disabled:opacity-50"
              >
                {banBusy ? "Banning…" : "Confirm ban"}
              </button>
            </div>
          </div>
        </div>
      )}
      {suspendPanelOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  Moderation
                </p>
                <h2 className="mt-1 font-serif text-2xl text-foreground">Suspend account</h2>
              </div>
              <button
                type="button"
                onClick={() => setSuspendPanelOpen(false)}
                className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-secondary"
              >
                Close
              </button>
            </div>
            <p className="mt-3 text-sm leading-5 text-muted-foreground">
              The user is signed out and cannot sign in until the suspension ends. Nothing is
              deleted.
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {([1, 3, 7, 14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => {
                    setSuspendDays(days);
                    setCustomSuspendDays("");
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs ${!customSuspendDays && suspendDays === days ? "border-accent text-accent" : "border-border text-muted-foreground"}`}
                >
                  {days} {days === 1 ? "day" : "days"}
                </button>
              ))}
            </div>
            <label className="mt-4 block text-xs uppercase tracking-widest text-muted-foreground">
              Custom length (1–365 days)
              <input
                type="number"
                min={1}
                max={365}
                value={customSuspendDays}
                onChange={(event) => setCustomSuspendDays(event.target.value.slice(0, 3))}
                placeholder="e.g. 45"
                className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm normal-case tracking-normal text-foreground outline-none focus:border-accent"
              />
            </label>
            <textarea
              value={suspendReason}
              onChange={(event) => setSuspendReason(event.target.value)}
              rows={3}
              placeholder="Reason (shown to the user in their Inbox)…"
              className="mt-4 w-full rounded-xl border border-border bg-background px-3 py-3 text-sm leading-5 text-foreground outline-none focus:border-accent"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuspendPanelOpen(false)}
                className="rounded-xl border border-border px-4 py-2.5 text-sm text-muted-foreground hover:bg-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={suspendBusy}
                onClick={() => void submitSuspend()}
                className="rounded-xl bg-destructive px-4 py-2.5 text-sm text-accent-foreground disabled:opacity-50"
              >
                {suspendBusy ? "Suspending…" : `Suspend for ${selectedSuspendDays || "—"} day(s)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function DetailField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-border/70 bg-background/60 px-3 py-2">
      <p className="text-[11px] uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm leading-5 text-foreground">{children}</p>
    </div>
  );
}

// ---------- Things ----------
function ThingsPanel() {
  const list = useServerFn(adminListThings);
  const hide = useServerFn(adminHideThing);
  const del = useServerFn(adminDeleteThing);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<
    Array<{
      id: string;
      title: string;
      user_id: string;
      tags: string[];
      created_at: string;
      hidden: boolean;
      same_count: number;
      nah_count: number;
      report_count: number;
      comment_count: number;
      is_anonymous: boolean;
      raw_text: string;
    }>
  >([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggleSelected = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const reload = () => {
    list({ data: { q: q.trim() || undefined, limit: 50, offset: 0 } }).then((r) => {
      setRows(r.items as never);
      setTotal(r.total);
    });
  };
  useEffect(() => {
    reload(); /* eslint-disable-next-line */
  }, []);
  return (
    <Card title={`Things (${total})`}>
      <div className="mb-3 flex flex-wrap gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search title…"
          className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
          onKeyDown={(e) => {
            if (e.key === "Enter") reload();
          }}
        />
        <button
          onClick={reload}
          className="rounded-xl bg-accent px-4 py-2 text-sm text-accent-foreground"
        >
          Search
        </button>
      </div>
      <BulkActionsBox
        selectedIds={Array.from(selected)}
        onClearSelection={() => setSelected(new Set())}
        onDone={reload}
      />
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.map((t) => (
          <li
            key={t.id}
            className={
              "rounded-2xl border bg-background/40 p-4 transition-colors hover:border-accent/40 sm:p-5 " +
              (selected.has(t.id) ? "border-accent" : "border-border")
            }
          >
            <div className="min-w-0">
              <label className="mb-2 flex w-fit cursor-pointer items-center gap-2 text-[11px] uppercase tracking-widest text-muted-foreground">
                <input
                  type="checkbox"
                  checked={selected.has(t.id)}
                  onChange={() => toggleSelected(t.id)}
                  className="h-4 w-4 accent-[color:var(--accent)]"
                />
                Select
              </label>
              <div className="flex items-start justify-between gap-3">
                <div
                  className={
                    "font-serif text-lg leading-6 " +
                    (t.hidden ? "text-muted-foreground line-through" : "")
                  }
                >
                  {t.title}
                </div>
                {t.hidden && (
                  <span className="shrink-0 rounded-full border border-destructive/40 px-2 py-1 text-[11px] uppercase tracking-widest text-destructive">
                    Hidden
                  </span>
                )}
              </div>
              <p className="mt-2 line-clamp-3 text-sm leading-5 text-muted-foreground">
                {t.raw_text}
              </p>
              <div className="mt-4 rounded-xl border border-border/70 bg-background/60 px-3 py-2.5">
                <div className="flex items-center gap-3">
                  <p className="shrink-0 text-[11px] uppercase tracking-widest text-muted-foreground">
                    Tags
                  </p>
                  <div className="flex min-w-0 flex-wrap gap-2">
                    {t.tags?.length ? (
                      t.tags.map((tag) => (
                        <span key={tag} className="text-sm text-foreground">
                          #{tag}{" "}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">No tags</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-border/70 bg-background/60 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    Votes
                  </p>
                  <p className="mt-1 text-sm text-foreground">
                    <span className="text-emerald-300">{t.same_count} Same</span>
                    <span className="mx-1 text-muted-foreground">/</span>
                    <span className="text-rose-300">{t.nah_count} Nah</span>
                  </p>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/60 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    Comments
                  </p>
                  <p className="mt-1 text-sm text-foreground">{t.comment_count}</p>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/60 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    Reports
                  </p>
                  <p
                    className={`mt-1 text-sm ${t.report_count ? "text-amber-300" : "text-foreground"}`}
                  >
                    {t.report_count}
                  </p>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/60 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    Dropped
                  </p>
                  <p className="mt-1 text-sm text-foreground">
                    {new Date(t.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex gap-2 border-t border-border/70 pt-4">
                <button
                  onClick={async () => {
                    await hide({ data: { id: t.id, hidden: !t.hidden } });
                    reload();
                  }}
                  className="flex-1 rounded-xl border border-border px-3 py-2.5 text-sm hover:bg-secondary"
                >
                  {t.hidden ? "Unhide" : "Hide"}
                </button>
                <button
                  onClick={async () => {
                    if (!confirm("Delete this thing and its comments/votes? Cannot be undone."))
                      return;
                    await del({ data: { id: t.id } });
                    toast.success("Deleted.");
                    reload();
                  }}
                  className="flex-1 rounded-xl bg-destructive px-3 py-2.5 text-sm text-accent-foreground"
                >
                  Delete
                </button>
              </div>
            </div>
          </li>
        ))}
        {!rows.length && (
          <li className="py-6 text-center text-sm text-muted-foreground">No things.</li>
        )}
      </ul>
    </Card>
  );
}

// ---------- Bulk moderation ----------------------------------------
type BulkAction = "hide" | "unhide" | "remove";
type BulkPreview = {
  count: number;
  owners: number;
  capped: boolean;
  sample: Array<{ id: string; title: string }>;
};

const BULK_ACTION_LABEL: Record<BulkAction, string> = {
  hide: "Hide",
  unhide: "Unhide",
  remove: "Remove",
};

function BulkActionsBox({
  selectedIds,
  onClearSelection,
  onDone,
}: {
  selectedIds: string[];
  onClearSelection: () => void;
  onDone: () => void;
}) {
  const preview = useServerFn(adminBulkPreview);
  const apply = useServerFn(adminBulkApply);
  const undo = useServerFn(adminBulkUndo);
  const listBatches = useServerFn(adminListBulkActions);
  const [open, setOpen] = useState(false);
  const [useSelection, setUseSelection] = useState(true);
  const [username, setUsername] = useState("");
  const [keyword, setKeyword] = useState("");
  const [minReports, setMinReports] = useState("");
  const [withinHours, setWithinHours] = useState("");
  const [action, setAction] = useState<BulkAction>("hide");
  const [result, setResult] = useState<BulkPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [batches, setBatches] = useState<Awaited<ReturnType<typeof adminListBulkActions>>["items"]>(
    [],
  );
  const [undoHours, setUndoHours] = useState(24);

  const loadBatches = () =>
    listBatches().then((r) => {
      setBatches(r.items);
      setUndoHours(r.undoHours);
    });
  useEffect(() => {
    if (open) void loadBatches(); /* eslint-disable-next-line */
  }, [open]);
  useEffect(() => {
    if (selectedIds.length) setOpen(true);
    setResult(null);
  }, [selectedIds.length]);

  const scope = () => ({
    ids: useSelection && selectedIds.length ? selectedIds : undefined,
    username: username.trim() || undefined,
    keyword: keyword.trim() || undefined,
    min_reports: Number(minReports) > 0 ? Number(minReports) : undefined,
    within_hours: Number(withinHours) > 0 ? Number(withinHours) : undefined,
  });

  const runPreview = async (nextAction = action) => {
    setBusy(true);
    const r = await preview({ data: { scope: scope(), action: nextAction } });
    setBusy(false);
    if (r.error) {
      toast.error(r.error);
      setResult(null);
      return;
    }
    setResult(r as BulkPreview);
  };

  const undoBatch = async (id: string) => {
    const r = await undo({ data: { batch_id: id } });
    if (r.error) return toast.error(r.error);
    toast.success(`Undone · ${r.count} Things restored to their previous state.`);
    void loadBatches();
    onDone();
  };

  const runApply = async () => {
    if (!result?.count) return;
    setBusy(true);
    const r = await apply({ data: { scope: scope(), action, expected_count: result.count } });
    setBusy(false);
    if (r.error) {
      toast.error(r.error);
      return;
    }
    setResult(null);
    onClearSelection();
    onDone();
    void loadBatches();
    toast.success(`${BULK_ACTION_LABEL[action]} applied to ${r.count} Things.`, {
      duration: 15000,
      action: r.batch_id
        ? { label: "Undo", onClick: () => void undoBatch(r.batch_id as string) }
        : undefined,
    });
  };

  const fieldClass = "rounded-md border border-border bg-background px-3 py-2 text-sm";

  return (
    <div className="mb-4 rounded-2xl border border-border bg-background/40 p-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left text-sm"
      >
        <span className="font-semibold uppercase tracking-wide text-muted-foreground">
          Bulk actions
        </span>
        <span className="text-xs text-muted-foreground">
          {selectedIds.length ? `${selectedIds.length} selected · ` : ""}
          {open ? "Close" : "Open"}
        </span>
      </button>

      {open && (
        <div className="mt-4 space-y-3">
          {selectedIds.length > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={useSelection}
                onChange={(e) => {
                  setUseSelection(e.target.checked);
                  setResult(null);
                }}
              />
              Only the {selectedIds.length} selected Things
              <button
                type="button"
                onClick={onClearSelection}
                className="ml-auto text-xs text-muted-foreground underline-offset-2 hover:underline"
              >
                Clear selection
              </button>
            </label>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setResult(null);
              }}
              placeholder="Author @username"
              className={fieldClass}
            />
            <input
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setResult(null);
              }}
              placeholder="Word in title or text"
              className={fieldClass}
            />
            <input
              value={minReports}
              onChange={(e) => {
                setMinReports(e.target.value.replace(/\D/g, ""));
                setResult(null);
              }}
              inputMode="numeric"
              placeholder="Min. reports"
              className={fieldClass}
            />
            <input
              value={withinHours}
              onChange={(e) => {
                setWithinHours(e.target.value.replace(/\D/g, ""));
                setResult(null);
              }}
              inputMode="numeric"
              placeholder="Dropped in last … hours"
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(BULK_ACTION_LABEL) as BulkAction[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setAction(key);
                  setResult(null);
                }}
                className={
                  "rounded-xl border px-3 py-2 text-sm transition-colors " +
                  (action === key
                    ? key === "remove"
                      ? "border-destructive bg-destructive/10 text-destructive"
                      : "border-accent bg-accent/10 text-foreground"
                    : "border-border text-muted-foreground hover:bg-secondary")
                }
              >
                {BULK_ACTION_LABEL[key]}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runPreview()}
            className="w-full rounded-xl border border-border px-3 py-2.5 text-sm hover:bg-secondary disabled:opacity-50"
          >
            {busy && !result ? "Counting…" : "Preview"}
          </button>

          {result && (
            <div className="rounded-xl border border-border/70 bg-background/60 p-3">
              <p className="text-sm text-foreground">
                {result.count === 0 ? (
                  "No Things match. Nothing will change."
                ) : (
                  <>
                    <strong>{result.count}</strong> Things from <strong>{result.owners}</strong>{" "}
                    {result.owners === 1 ? "account" : "accounts"} will be{" "}
                    {action === "hide" ? "hidden" : action === "unhide" ? "unhidden" : "removed"}.
                  </>
                )}
              </p>
              {result.capped && (
                <p className="mt-1 text-xs text-amber-300">
                  Capped at {result.count}. Narrow the filter to reach the rest.
                </p>
              )}
              {result.sample.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                  {result.sample.map((s) => (
                    <li key={s.id} className="truncate">
                      · {s.title}
                    </li>
                  ))}
                  {result.count > result.sample.length && (
                    <li>…and {result.count - result.sample.length} more</li>
                  )}
                </ul>
              )}
              {result.count > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runApply()}
                  className={
                    "mt-3 w-full rounded-xl px-3 py-2.5 text-sm disabled:opacity-50 " +
                    (action === "remove"
                      ? "bg-destructive text-accent-foreground"
                      : "bg-accent text-accent-foreground")
                  }
                >
                  {busy ? "Applying…" : `${BULK_ACTION_LABEL[action]} ${result.count} Things`}
                </button>
              )}
              <p className="mt-2 text-[11px] text-muted-foreground">
                Owners get one message each. You can undo for {undoHours} hours.
              </p>
            </div>
          )}

          {batches.length > 0 && (
            <div className="border-t border-border/70 pt-3">
              <p className="mb-2 text-[11px] uppercase tracking-widest text-muted-foreground">
                Recent bulk actions
              </p>
              <ul className="space-y-1.5">
                {batches.map((b) => {
                  const canUndo =
                    !b.undone_at &&
                    Date.now() - new Date(b.created_at).getTime() < undoHours * 3600_000;
                  return (
                    <li key={b.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate text-muted-foreground">
                        <span className="text-foreground">
                          {BULK_ACTION_LABEL[b.action]} {b.item_count}
                        </span>{" "}
                        · {b.description || "—"} · {b.actor} ·{" "}
                        {new Date(b.created_at).toLocaleString()}
                      </span>
                      {b.undone_at ? (
                        <span className="shrink-0 text-muted-foreground">Undone</span>
                      ) : canUndo ? (
                        <button
                          type="button"
                          onClick={() => void undoBatch(b.id)}
                          className="shrink-0 rounded-full border border-border px-2.5 py-1 hover:bg-secondary"
                        >
                          Undo
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- Reports & privacy --------------------------------------
type ReportItem = {
  id: string;
  target_type: "thing" | "comment" | "quote" | "user";
  target_id: string;
  reporter?: { username?: string; emoji?: string } | null;
  owner?: {
    username?: string;
    emoji?: string;
    warnings_count?: number;
    banned_at?: string | null;
  } | null;
  target_user?: { username?: string; emoji?: string } | null;
  target?: {
    id?: string;
    title?: string;
    simplified_text?: string;
    text?: string;
    hidden?: boolean;
    thing_id?: string | null;
  } | null;
  reason: string;
  status: string;
  created_at: string;
};

function ReportsPanel({ targetId }: { targetId: string | null }) {
  const list = useServerFn(adminListReports);
  const resolve = useServerFn(adminResolveReport);
  const sendReportMessage = useServerFn(adminSendReportMessage);
  const clearAccountDataRequests = useServerFn(adminClearAccountDataRequests);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [messageReportId, setMessageReportId] = useState<string | null>(null);
  const [messageTitle, setMessageTitle] = useState("Message from SameThing moderators");
  const [messageBody, setMessageBody] = useState("");
  const reload = async () => {
    const reportResult = await list({
      data: { status: "open", limit: 100, offset: 0, target_id: targetId ?? undefined },
    });
    setReports(reportResult.items as ReportItem[]);
  };
  useEffect(() => {
    void reload();
    void clearAccountDataRequests();
    // reload is a stable local loader for this admin-only panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId]);

  const resolveOne = async (report: ReportItem, action: "none" | "hide" | "delete") => {
    setBusy(report.id);
    const result = await resolve({
      data: { report_id: report.id, status: "resolved", action, admin_note: "" },
    });
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else toast.success("Report resolved.");
    await reload();
  };
  const sendMessage = async (report: ReportItem) => {
    if (!messageBody.trim()) return;
    setBusy(report.id);
    const result = await sendReportMessage({
      data: { report_id: report.id, title: messageTitle.trim(), body: messageBody.trim() },
    });
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success("System message sent.");
      setMessageBody("");
      setMessageReportId(null);
    }
  };
  return (
    <div className="space-y-6">
      <Card title={`Reports · ${reports.length} open`}>
        <div className="space-y-3">
          {reports.map((report) => {
            const content =
              report.target_type === "user"
                ? `@${report.target_user?.username ?? report.target_id}`
                : (report.target?.title ??
                  report.target?.text ??
                  report.target?.simplified_text ??
                  "Content unavailable");
            const targetHref =
              report.target_type === "thing"
                ? `/thing/${report.target_id}`
                : report.target_type === "quote"
                  ? `/quote/${report.target_id}`
                  : report.target_type === "comment" && report.target?.thing_id
                    ? `/thing/${report.target.thing_id}`
                    : null;
            return (
              <article
                key={report.id}
                className="rounded-xl border border-border bg-background/40 p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-muted-foreground">
                      {report.target_type} · {report.reason}
                    </p>
                    {targetHref ? (
                      <a
                        href={targetHref}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 block line-clamp-2 text-sm text-foreground hover:text-accent hover:underline"
                      >
                        {content} <span className="text-xs text-accent">Open full content ↗</span>
                      </a>
                    ) : (
                      <p className="mt-1 line-clamp-2 text-sm text-foreground">{content}</p>
                    )}
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      <div className="rounded-xl border border-border/70 bg-background/50 px-3 py-2">
                        <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                          Owner
                        </p>
                        <p className="mt-1 truncate text-xs text-foreground">
                          @{report.owner?.username ?? report.target_user?.username ?? "unknown"}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/70 bg-background/50 px-3 py-2">
                        <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                          Reported by
                        </p>
                        <p className="mt-1 truncate text-xs text-foreground">
                          @{report.reporter?.username ?? "unknown"}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/70 bg-background/50 px-3 py-2">
                        <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                          Reported at
                        </p>
                        <p className="mt-1 text-xs text-foreground">
                          {new Date(report.created_at).toLocaleString("tr-TR")}
                        </p>
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-amber-500/10 px-2 py-1 text-[11px] uppercase tracking-widest text-amber-700 dark:text-amber-300">
                    {report.status}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy === report.id}
                    onClick={() => void resolveOne(report, "none")}
                    className="rounded-full border border-border px-3 py-1.5 text-xs hover:bg-secondary disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                  {report.target_type !== "user" && (
                    <button
                      type="button"
                      disabled={busy === report.id}
                      onClick={() => void resolveOne(report, "hide")}
                      className="rounded-full border border-border px-3 py-1.5 text-xs hover:bg-secondary disabled:opacity-50"
                    >
                      Hide
                    </button>
                  )}
                  {report.target_type !== "user" && (
                    <button
                      type="button"
                      disabled={busy === report.id}
                      onClick={() => void resolveOne(report, "delete")}
                      className="rounded-full border border-destructive/50 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy === report.id || !report.owner}
                    onClick={() =>
                      setMessageReportId((current) => (current === report.id ? null : report.id))
                    }
                    className="rounded-full border border-accent/50 px-3 py-1.5 text-xs text-accent disabled:opacity-50"
                  >
                    Message owner
                  </button>
                </div>
                {messageReportId === report.id && (
                  <div className="mt-3 space-y-2 rounded-xl border border-accent/30 bg-card p-3">
                    <input
                      value={messageTitle}
                      onChange={(event) => setMessageTitle(event.target.value.slice(0, 120))}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                      placeholder="Message title"
                    />
                    <textarea
                      value={messageBody}
                      onChange={(event) => setMessageBody(event.target.value.slice(0, 2000))}
                      rows={3}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                      placeholder="Write a system message to the content owner…"
                    />
                    <button
                      type="button"
                      disabled={busy === report.id || !messageBody.trim()}
                      onClick={() => void sendMessage(report)}
                      className="rounded-full bg-accent px-3 py-1.5 text-xs text-accent-foreground disabled:opacity-50"
                    >
                      Send system message
                    </button>
                  </div>
                )}
              </article>
            );
          })}
          {!reports.length && (
            <p className="py-6 text-center text-sm text-muted-foreground">No open reports.</p>
          )}
        </div>
      </Card>
    </div>
  );
}

// ---------- Support --------------------------------------------------
type SupportItem = {
  id: string;
  subject: string;
  message: string;
  reply_to_email?: string | null;
  screenshot_name?: string | null;
  status: string;
  created_at: string;
  profile?: {
    username?: string;
    emoji?: string;
    plan?: string | null;
    premium_until?: string | null;
    is_test_user?: boolean | null;
    test_user_until?: string | null;
  } | null;
};

function isSupportPremium(profile?: SupportItem["profile"] | null) {
  if (!profile) return false;
  const premiumUntil = profile.premium_until ? new Date(profile.premium_until).getTime() : 0;
  const premiumActive = profile.plan === "premium" && (!premiumUntil || premiumUntil > Date.now());
  return premiumActive;
}

// ---------- Suspension appeals ----------
type AppealItem = {
  id: string;
  message: string;
  status: "pending" | "approved" | "denied";
  admin_response: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  suspended_until_snapshot: string | null;
  suspension_reason_snapshot: string | null;
  profile: { username: string; emoji: string } | null;
};

function AppealsPanel() {
  const list = useServerFn(adminListSuspensionAppeals);
  const resolve = useServerFn(adminResolveSuspensionAppeal);
  const [items, setItems] = useState<AppealItem[]>([]);
  const [status, setStatus] = useState<"pending" | "all">("pending");
  const [busy, setBusy] = useState<string | null>(null);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const reload = async () => {
    const result = await list({ data: { status } });
    setItems(result.items as AppealItem[]);
  };
  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const decide = async (item: AppealItem, decision: "approved" | "denied") => {
    setBusy(item.id);
    const result = await resolve({
      data: { id: item.id, decision, response: (responses[item.id] ?? "").trim() },
    });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (result.notificationSent === false) {
      toast.warning("Appeal decision saved, but the user's inbox notification could not be sent.");
    } else {
      toast.success(
        decision === "approved" ? "Appeal accepted, suspension lifted." : "Appeal denied.",
      );
    }
    await reload();
  };

  return (
    <Card
      title={`Suspension appeals · ${items.length} ${status === "pending" ? "pending" : "shown"}`}
    >
      <div className="mb-4 flex gap-2">
        {(["pending", "all"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setStatus(value)}
            className={`rounded-full border px-3 py-1.5 text-xs ${status === value ? "border-accent text-accent" : "border-border text-muted-foreground"}`}
          >
            {value}
          </button>
        ))}
      </div>
      <div className="space-y-3">
        {items.map((item) => (
          <article key={item.id} className="rounded-xl border border-border bg-background/40 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="text-sm text-foreground">
                {item.profile?.emoji} @{item.profile?.username ?? "unknown"}
              </p>
              <span className="rounded-full bg-amber-500/10 px-2 py-1 text-[11px] uppercase tracking-widest text-amber-700 dark:text-amber-300">
                {item.status}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-muted-foreground">
              Suspended until{" "}
              {item.suspended_until_snapshot
                ? new Date(item.suspended_until_snapshot).toLocaleString()
                : "—"}
              {item.suspension_reason_snapshot ? ` · ${item.suspension_reason_snapshot}` : ""}
            </p>
            <p className="mt-3 whitespace-pre-wrap text-sm text-foreground">{item.message}</p>
            <p className="mt-2 text-[12px] text-muted-foreground">
              Sent {new Date(item.created_at).toLocaleString()}
            </p>
            {item.status === "pending" ? (
              <div className="mt-3 space-y-2">
                <textarea
                  value={responses[item.id] ?? ""}
                  onChange={(event) =>
                    setResponses((current) => ({
                      ...current,
                      [item.id]: event.target.value.slice(0, 1000),
                    }))
                  }
                  rows={2}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  placeholder="Reply the user will see (required to deny)…"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy === item.id}
                    onClick={() => void decide(item, "approved")}
                    className="rounded-full bg-accent px-3 py-1.5 text-xs text-accent-foreground disabled:opacity-50"
                  >
                    Accept & lift suspension
                  </button>
                  <button
                    type="button"
                    disabled={busy === item.id}
                    onClick={() => void decide(item, "denied")}
                    className="rounded-full border border-destructive/50 px-3 py-1.5 text-xs text-destructive disabled:opacity-50"
                  >
                    Deny
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-[12px] text-muted-foreground">
                Decided by {item.reviewed_by ?? "a moderator"}
                {item.reviewed_at ? ` · ${new Date(item.reviewed_at).toLocaleString()}` : ""}
                {item.admin_response ? ` · “${item.admin_response}”` : ""}
              </p>
            )}
          </article>
        ))}
        {!items.length && (
          <p className="py-6 text-center text-sm text-muted-foreground">No appeals.</p>
        )}
      </div>
    </Card>
  );
}

function SupportPanel() {
  const list = useServerFn(adminListSupportRequests);
  const update = useServerFn(adminUpdateSupportRequest);
  const [items, setItems] = useState<SupportItem[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [replyId, setReplyId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  const reload = async () => {
    const result = await list({ data: { status: "open" } });
    setItems(result.items as SupportItem[]);
  };
  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateOne = async (item: SupportItem, status: "in_progress" | "resolved") => {
    if (status === "resolved" && item.reply_to_email && !emailSent) {
      toast.error("Send the reply to the contact email first, then confirm it below.");
      return;
    }
    setBusy(item.id);
    const result = await update({
      data: {
        request_id: item.id,
        status,
        title: "Reply from SameThing Support",
        body: status === "resolved" && reply.trim() ? reply.trim() : "",
        email_sent: status === "resolved" && emailSent,
      },
    });
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(
        status === "resolved" ? "Support request resolved." : "Support request started.",
      );
      setReply("");
      setEmailSent(false);
      setReplyId(null);
      await reload();
    }
  };

  return (
    <Card title={`Support · ${items.length} open`}>
      <div className="space-y-3">
        {items.map((item) => (
          <article key={item.id} className="rounded-xl border border-border bg-background/40 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-widest text-accent">{item.subject}</p>
                <p className="mt-1 text-sm text-foreground">{item.message}</p>
                {item.reply_to_email && (
                  <a
                    href={`mailto:${encodeURIComponent(item.reply_to_email)}?subject=${encodeURIComponent(`SameThing support: ${item.subject}`)}`}
                    className="mt-2 inline-flex text-xs text-accent underline underline-offset-4"
                  >
                    Reply by email: {item.reply_to_email}
                  </a>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                  <span>
                    @{item.profile?.username ?? "unknown"} ·{" "}
                    {new Date(item.created_at).toLocaleString()}
                    {item.screenshot_name ? ` · screenshot: ${item.screenshot_name}` : ""}
                  </span>
                  {isSupportPremium(item.profile) && (
                    <span className="rounded-full bg-[color:var(--rare)]/15 px-2 py-0.5 text-[11px] uppercase tracking-widest text-[color:var(--rare)]">
                      {item.profile?.is_test_user ? "LabThing." : "PremiumThing."}
                    </span>
                  )}
                </div>
              </div>
              <span className="rounded-full bg-amber-500/10 px-2 py-1 text-[11px] uppercase tracking-widest text-amber-700 dark:text-amber-300">
                {item.status}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {item.status === "open" && (
                <button
                  type="button"
                  disabled={busy === item.id}
                  onClick={() => void updateOne(item, "in_progress")}
                  className="rounded-full border border-border px-3 py-1.5 text-xs disabled:opacity-50"
                >
                  Start
                </button>
              )}
              <button
                type="button"
                disabled={busy === item.id}
                onClick={() => {
                  setReplyId((current) => (current === item.id ? null : item.id));
                  setReply("");
                  setEmailSent(false);
                }}
                className="rounded-full border border-accent/50 px-3 py-1.5 text-xs text-accent disabled:opacity-50"
              >
                Reply & resolve
              </button>
            </div>
            {replyId === item.id && (
              <div className="mt-3 space-y-2 rounded-xl border border-accent/30 bg-card p-3">
                <textarea
                  value={reply}
                  onChange={(event) => setReply(event.target.value.slice(0, 2000))}
                  rows={3}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  placeholder={
                    item.reply_to_email
                      ? "Write the reply you will send by email…"
                      : "Write a reply for the user's inbox…"
                  }
                />
                {item.reply_to_email && (
                  <>
                    <a
                      href={`mailto:${encodeURIComponent(item.reply_to_email)}?subject=${encodeURIComponent(`SameThing support: ${item.subject}`)}&body=${encodeURIComponent(reply)}`}
                      className="inline-flex rounded-full border border-border px-3 py-1.5 text-xs text-foreground hover:border-accent"
                    >
                      Open email draft
                    </a>
                    <label className="flex items-start gap-2 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={emailSent}
                        onChange={(event) => setEmailSent(event.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[color:var(--accent)]"
                      />
                      I sent this reply to the contact email above.
                    </label>
                  </>
                )}
                <button
                  type="button"
                  disabled={
                    busy === item.id || !reply.trim() || Boolean(item.reply_to_email && !emailSent)
                  }
                  onClick={() => void updateOne(item, "resolved")}
                  className="rounded-full bg-accent px-3 py-1.5 text-xs text-accent-foreground disabled:opacity-50"
                >
                  {item.reply_to_email
                    ? "Confirm email & notify inbox"
                    : "Resolve and notify inbox"}
                </button>
              </div>
            )}
          </article>
        ))}
        {!items.length && (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No open Support requests.
          </p>
        )}
      </div>
    </Card>
  );
}

// ---------- Feedback ----------
function FeedbackPanel() {
  const list = useServerFn(adminListFeedback);
  const reply = useServerFn(adminReplyFeedback);
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [items, setItems] = useState<
    Array<{
      id: string;
      message: string;
      user_id: string | null;
      created_at: string;
      replied_at: string | null;
      user: { username: string; emoji: string } | null;
    }>
  >([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const reload = () =>
    list({ data: { onlyOpen, limit: 50, offset: 0 } }).then((r) => setItems(r.items as never));
  useEffect(() => {
    reload(); /* eslint-disable-next-line */
  }, [onlyOpen]);
  return (
    <div className="space-y-4">
      <Card title="User feedback">
        <label className="mb-3 flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={onlyOpen}
            onChange={(e) => setOnlyOpen(e.target.checked)}
          />
          Only unanswered
        </label>
        <ul className="divide-y">
          {items.map((f) => (
            <li key={f.id} className="py-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {f.user ? `${f.user.emoji} @${f.user.username}` : "Anonymous"} ·{" "}
                  {new Date(f.created_at).toLocaleString()}
                </span>
                {f.replied_at && (
                  <span className="text-green-600">
                    Replied {new Date(f.replied_at).toLocaleDateString()}
                  </span>
                )}
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm">{f.message}</p>
              {f.user_id && (
                <div className="mt-2 flex gap-2">
                  <input
                    value={drafts[f.id] ?? ""}
                    onChange={(e) => setDrafts((d) => ({ ...d, [f.id]: e.target.value }))}
                    placeholder="Reply as system message…"
                    className="flex-1 rounded-md border border-border bg-background px-2 py-1 text-sm"
                  />
                  <button
                    disabled={!drafts[f.id]?.trim()}
                    onClick={async () => {
                      const r = await reply({
                        data: { feedback_id: f.id, message: drafts[f.id].trim() },
                      });
                      if (r.ok) {
                        toast.success("Reply sent.");
                        setDrafts((d) => ({ ...d, [f.id]: "" }));
                        reload();
                      } else toast.error(r.error ?? "Failed.");
                    }}
                    className="rounded-md bg-accent px-3 py-1 text-xs text-accent-foreground disabled:opacity-50"
                  >
                    Send reply
                  </button>
                </div>
              )}
            </li>
          ))}
          {!items.length && (
            <li className="py-6 text-center text-sm text-muted-foreground">No feedback.</li>
          )}
        </ul>
      </Card>
      <AdsPanel />
    </div>
  );
}

// ---------- In-app feedback prompt ----------
type FeedbackPromptItem = {
  id: string;
  title: string;
  body: string;
  button_label: string;
  active: boolean;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  response_count: number;
  average_rating: number | null;
};

function AdsPanel() {
  const list = useServerFn(adminListFeedbackPrompts);
  const listResponses = useServerFn(adminListFeedbackPromptResponses);
  const remove = useServerFn(adminDeleteFeedbackPrompt);
  const save = useServerFn(adminUpsertFeedbackPrompt);
  const [items, setItems] = useState<FeedbackPromptItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [buttonLabel, setButtonLabel] = useState("Send feedback");
  const [customDurationValue, setCustomDurationValue] = useState(1);
  const [customDurationUnit, setCustomDurationUnit] = useState<
    "minutes" | "hours" | "days" | "weeks" | "months"
  >("hours");
  const [busy, setBusy] = useState(false);
  const [responsesFor, setResponsesFor] = useState<string | null>(null);
  const [responses, setResponses] = useState<
    Array<{
      id: string;
      rating: number;
      comment: string | null;
      username: string | null;
      created_at: string;
    }>
  >([]);
  const [responsesBusy, setResponsesBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = async () => {
    try {
      const result = await list();
      if (result.error) toast.error(result.error);
      let next = result.items as FeedbackPromptItem[];
      const legacyPrompt = next.find((item) => item.title === "Siteyi nasıl buldunuz??");
      if (legacyPrompt) {
        await remove({ data: { id: legacyPrompt.id } });
        next = next.filter((item) => item.id !== legacyPrompt.id);
      }
      setItems(next);
    } catch {
      toast.error("Ads could not be loaded.");
    }
  };

  useEffect(() => {
    load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setTitle("");
    setBody("");
    setButtonLabel("Send feedback");
    setCustomDurationValue(1);
    setCustomDurationUnit("hours");
  };

  const edit = (item: FeedbackPromptItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setBody(item.body);
    setButtonLabel(item.button_label);
    const remaining = item.expires_at ? new Date(item.expires_at).getTime() - Date.now() : 0;
    if (item.expires_at && remaining > 0) {
      const days = Math.max(1, Math.ceil(remaining / (24 * 60 * 60 * 1000)));
      if (days % 30 === 0) {
        setCustomDurationValue(days / 30);
        setCustomDurationUnit("months");
      } else if (days % 7 === 0) {
        setCustomDurationValue(days / 7);
        setCustomDurationUnit("weeks");
      } else {
        setCustomDurationValue(days);
        setCustomDurationUnit("days");
      }
    }
  };

  const showResponses = async (item: FeedbackPromptItem) => {
    setResponsesFor(item.id);
    setResponsesBusy(true);
    const result = await listResponses({ data: { prompt_id: item.id } });
    setResponsesBusy(false);
    if (result.error) {
      toast.error(result.error);
      setResponses([]);
      return;
    }
    setResponses(result.items as typeof responses);
  };

  const deletePrompt = async (item: FeedbackPromptItem) => {
    if (!window.confirm(`Delete “${item.title}” and its responses?`)) return;
    setDeletingId(item.id);
    const result = await remove({ data: { id: item.id } });
    setDeletingId(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (editingId === item.id) clearForm();
    if (responsesFor === item.id) {
      setResponsesFor(null);
      setResponses([]);
    }
    toast.success("Feedback prompt deleted.");
    load();
  };

  const submit = async (nextActive: boolean) => {
    setBusy(true);
    const result = await save({
      data: {
        id: editingId,
        title,
        body,
        button_label: buttonLabel,
        active: nextActive,
        duration: "custom",
        custom_duration_value: customDurationValue,
        custom_duration_unit: customDurationUnit,
      },
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(nextActive ? "Feedback prompt is live." : "Feedback prompt saved as draft.");
    clearForm();
    load();
  };

  return (
    <div className="space-y-4">
      <Card title="In-app feedback prompts">
        <p className="mb-4 max-w-2xl text-sm leading-6 text-muted-foreground">
          Manage the small feedback form shown at the bottom of the app. Users can choose one to
          five stars and leave an optional comment. Only one prompt can be live at a time, and you
          can choose when it stops appearing.
        </p>
        <div className="grid gap-3">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value.slice(0, 120))}
            placeholder="Prompt title"
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
          />
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value.slice(0, 1000))}
            placeholder="What should users see?"
            rows={4}
            className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
          />
          <div className="grid gap-3">
            <input
              value={buttonLabel}
              onChange={(event) => setButtonLabel(event.target.value.slice(0, 40))}
              placeholder="Button label"
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-2">
            <input
              type="number"
              min={1}
              max={525600}
              value={customDurationValue}
              onChange={(event) =>
                setCustomDurationValue(Math.max(1, Number.parseInt(event.target.value, 10) || 1))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
              aria-label="Custom duration amount"
            />
            <select
              value={customDurationUnit}
              onChange={(event) =>
                setCustomDurationUnit(
                  event.target.value as "minutes" | "hours" | "days" | "weeks" | "months",
                )
              }
              className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground"
              aria-label="Custom duration unit"
            >
              <option value="minutes">minutes</option>
              <option value="hours">hours</option>
              <option value="days">days</option>
              <option value="weeks">weeks</option>
              <option value="months">months</option>
            </select>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={busy || title.trim().length < 3 || body.trim().length < 3}
              onClick={() => void submit(true)}
              className="rounded-full bg-accent px-4 py-2 text-xs font-medium text-accent-foreground disabled:opacity-50"
            >
              {busy ? "Saving…" : editingId ? "Update & publish" : "Publish prompt"}
            </button>
            <button
              type="button"
              disabled={busy || title.trim().length < 3 || body.trim().length < 3}
              onClick={() => void submit(false)}
              className="rounded-full border border-border px-4 py-2 text-xs text-muted-foreground hover:border-accent/50 hover:text-foreground disabled:opacity-50"
            >
              Save as draft
            </button>
            {editingId && (
              <button
                type="button"
                onClick={clearForm}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Cancel edit
              </button>
            )}
          </div>
        </div>
      </Card>

      <Card title={`Prompt archive · ${items.length}`}>
        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-border bg-background/40 p-4 transition-colors hover:border-accent/50"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${item.active ? "bg-accent" : "bg-muted-foreground/40"}`}
                    />
                    <span className="font-serif text-lg text-foreground">{item.title}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-foreground/90">
                    {item.body}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] uppercase tracking-widest ${item.active ? "bg-accent/10 text-accent" : "bg-muted text-muted-foreground"}`}
                >
                  {item.active ? "Live" : "Draft / stopped"}
                </span>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                <div className="rounded-xl border border-border/70 bg-background/50 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    Responses
                  </p>
                  <p className="mt-1 text-sm text-foreground">{item.response_count}</p>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/50 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    Average rating
                  </p>
                  <p className="mt-1 text-sm text-foreground">
                    {item.average_rating ? `${item.average_rating.toFixed(1)} / 5` : "—"}
                  </p>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/50 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    Visibility
                  </p>
                  <p className="mt-1 text-xs text-foreground">
                    {item.active
                      ? item.expires_at
                        ? `Until ${new Date(item.expires_at).toLocaleString()}`
                        : "Until stopped"
                      : "Not shown"}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                <button
                  type="button"
                  onClick={() => edit(item)}
                  className="rounded-full border border-border px-3 py-1.5 text-[12px] text-muted-foreground hover:border-accent/50 hover:text-foreground"
                >
                  Edit prompt
                </button>
                <button
                  type="button"
                  onClick={() => void showResponses(item)}
                  className="rounded-full border border-border px-3 py-1.5 text-[12px] text-muted-foreground hover:border-accent/50 hover:text-foreground"
                >
                  View responses
                </button>
                <button
                  type="button"
                  disabled={deletingId === item.id}
                  onClick={() => void deletePrompt(item)}
                  className="rounded-full border border-destructive/40 px-3 py-1.5 text-[12px] text-destructive hover:bg-destructive/10 disabled:opacity-50"
                >
                  {deletingId === item.id ? "Deleting…" : "Delete"}
                </button>
                <span className="ml-auto text-[11px] uppercase tracking-widest text-muted-foreground/70">
                  Updated {new Date(item.updated_at).toLocaleDateString("en-US")}
                </span>
              </div>
            </div>
          ))}
          {!items.length && (
            <p className="py-5 text-center text-sm text-muted-foreground">No prompts yet.</p>
          )}
        </div>
      </Card>

      {responsesFor && (
        <Card title={`Responses · ${responses.length}`}>
          {responsesBusy ? (
            <p className="py-5 text-sm text-muted-foreground">Loading responses…</p>
          ) : responses.length ? (
            <div className="space-y-2">
              {responses.map((response) => (
                <div
                  key={response.id}
                  className="rounded-2xl border border-border bg-background/40 p-3"
                >
                  <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                    <span>{response.username ? `@${response.username}` : "Deleted account"}</span>
                    <span>
                      {"★".repeat(response.rating)}
                      {"☆".repeat(5 - response.rating)}
                    </span>
                  </div>
                  {response.comment && (
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-foreground">
                      {response.comment}
                    </p>
                  )}
                  <p className="mt-2 text-[11px] uppercase tracking-widest text-muted-foreground/70">
                    {new Date(response.created_at).toLocaleString("en-US")}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-5 text-sm text-muted-foreground">No responses yet.</p>
          )}
        </Card>
      )}
    </div>
  );
}

// ---------- Research API access requests ----------
type ApiAccessRequestItem = {
  id: string;
  applicant_name: string;
  email: string;
  organization: string | null;
  use_case: string;
  requested_scopes: string[];
  expected_volume: "pilot" | "standard" | "bulk";
  status: "pending" | "reviewing" | "approved" | "waitlist" | "declined";
  admin_note: string | null;
  reviewed_at: string | null;
  created_at: string;
};

type ApiKeyItem = {
  id: string;
  request_id: string;
  name: string;
  applicant_name: string;
  email: string;
  organization: string | null;
  key_prefix: string;
  scopes: string[];
  rate_plan: "pilot" | "standard" | "bulk";
  created_at: string;
  last_used_at?: string | null;
  expires_at?: string | null;
  revoked_at?: string | null;
  usage: {
    request_count: number;
    success_count: number;
    error_count: number;
    rows_returned: number;
    last_request_at: string | null;
  };
};

function ApiAccessPanel() {
  const list = useServerFn(adminListApiAccessRequests);
  const update = useServerFn(adminUpdateApiAccessRequest);
  const listKeys = useServerFn(adminListApiKeys);
  const revokeKey = useServerFn(adminRevokeApiKey);
  const [items, setItems] = useState<ApiAccessRequestItem[]>([]);
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [drafts, setDrafts] = useState<
    Record<string, { status: ApiAccessRequestItem["status"]; admin_note: string }>
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadKeys = () =>
    listKeys()
      .then((result) => {
        if (result.error) toast.error(result.error);
        setKeys(result.items as ApiKeyItem[]);
      })
      .catch(() => toast.error("API keys could not be loaded."));

  const load = () =>
    list()
      .then((result) => {
        if (result.error) toast.error(result.error);
        const next = result.items as ApiAccessRequestItem[];
        setItems(next);
        setDrafts(
          Object.fromEntries(
            next.map((item) => [
              item.id,
              { status: item.status, admin_note: item.admin_note ?? "" },
            ]),
          ),
        );
      })
      .catch(() => toast.error("API access requests could not be loaded."));

  useEffect(() => {
    load();
    loadKeys(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  const save = async (item: ApiAccessRequestItem) => {
    const draft = drafts[item.id];
    if (!draft) return;
    setBusyId(item.id);
    const result = await update({
      data: { id: item.id, status: draft.status, admin_note: draft.admin_note },
    });
    setBusyId(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("API access request updated.");
    load();
    loadKeys();
  };

  const revokeKeyFromPanel = async (item: ApiKeyItem) => {
    if (!window.confirm(`Revoke ${item.key_prefix}? Existing requests will stop working.`)) return;
    setBusyId(`revoke:${item.id}`);
    const result = await revokeKey({ data: { id: item.id } });
    setBusyId(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success("API key revoked.");
      loadKeys();
    }
  };

  return (
    <div className="space-y-4">
      <Card title={`API access requests · ${items.length}`}>
        <p className="mb-4 max-w-2xl text-sm leading-6 text-muted-foreground">
          Review researcher applications. Approving a signed-in workspace request automatically
          issues its scoped key to that workspace; the secret is never shown in Admin. Keep the
          first pilot read-only and limited to approved public projections.
        </p>
        <div className="space-y-3">
          {items.map((item) => {
            const draft = drafts[item.id] ?? {
              status: item.status,
              admin_note: item.admin_note ?? "",
            };
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-border bg-background/40 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-foreground">{item.applicant_name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.email}
                      {item.organization ? ` · ${item.organization}` : ""}
                    </p>
                  </div>
                  <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    {item.expected_volume} · {new Date(item.created_at).toLocaleDateString("en-US")}
                  </span>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-foreground">
                  {item.use_case}
                </p>
                <p className="mt-3 text-[11px] uppercase tracking-widest text-muted-foreground">
                  Scope: {item.requested_scopes.join(" · ")}
                </p>
                <div className="mt-4 grid gap-2 sm:grid-cols-[auto_1fr_auto] sm:items-start">
                  <select
                    value={draft.status}
                    onChange={(event) =>
                      setDrafts((current) => ({
                        ...current,
                        [item.id]: {
                          ...draft,
                          status: event.target.value as ApiAccessRequestItem["status"],
                        },
                      }))
                    }
                    className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    {(["pending", "reviewing", "approved", "waitlist", "declined"] as const).map(
                      (status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ),
                    )}
                  </select>
                  <textarea
                    value={draft.admin_note}
                    onChange={(event) =>
                      setDrafts((current) => ({
                        ...current,
                        [item.id]: { ...draft, admin_note: event.target.value.slice(0, 2000) },
                      }))
                    }
                    rows={2}
                    placeholder="Internal note"
                    className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void save(item)}
                      className="rounded-full bg-accent px-3 py-2 text-xs font-medium text-accent-foreground disabled:opacity-50"
                    >
                      {busyId === item.id ? "Saving…" : "Save"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
          {!items.length && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No API access requests yet.
            </p>
          )}
        </div>
      </Card>
      <Card title={`Issued API keys · ${keys.length}`}>
        <p className="mb-4 text-sm leading-6 text-muted-foreground">
          Secrets are never stored in readable form. This table shows only safe metadata; revoke a
          key immediately if the company loses control of it.
        </p>
        <div className="space-y-2">
          {keys.map((item) => (
            <div key={item.id} className="rounded-2xl border border-border bg-background/40 p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-foreground">{item.name}</p>
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                    {item.key_prefix}… · {item.applicant_name}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-1 text-[11px] uppercase tracking-widest ${item.revoked_at ? "bg-destructive/10 text-destructive" : "bg-accent/10 text-accent"}`}
                >
                  {item.revoked_at ? "revoked" : item.rate_plan}
                </span>
              </div>
              <p className="mt-2 text-[12px] text-muted-foreground">{item.scopes.join(" · ")}</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-border/70 bg-background/50 px-2.5 py-2">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    Requests
                  </p>
                  <p className="mt-1 text-sm text-foreground">{item.usage.request_count}</p>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/50 px-2.5 py-2">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    Success
                  </p>
                  <p className="mt-1 text-sm text-foreground">{item.usage.success_count}</p>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/50 px-2.5 py-2">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    Errors
                  </p>
                  <p className="mt-1 text-sm text-foreground">{item.usage.error_count}</p>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/50 px-2.5 py-2">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    Last request
                  </p>
                  <p className="mt-1 truncate text-xs text-foreground">
                    {item.usage.last_request_at
                      ? new Date(item.usage.last_request_at).toLocaleString("en-US")
                      : "Never"}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 text-[11px] uppercase tracking-widest text-muted-foreground">
                <span>
                  Created {new Date(item.created_at).toLocaleDateString("en-US")}
                  {item.last_used_at
                    ? ` · Last used ${new Date(item.last_used_at).toLocaleDateString("en-US")}`
                    : ""}
                </span>
                {!item.revoked_at && (
                  <button
                    type="button"
                    disabled={busyId === `revoke:${item.id}`}
                    onClick={() => void revokeKeyFromPanel(item)}
                    className="rounded-full border border-destructive/40 px-3 py-1.5 text-destructive hover:bg-destructive/10 disabled:opacity-50"
                  >
                    {busyId === `revoke:${item.id}` ? "Revoking…" : "Revoke"}
                  </button>
                )}
              </div>
            </div>
          ))}
          {!keys.length && (
            <p className="py-6 text-center text-sm text-muted-foreground">No issued keys yet.</p>
          )}
        </div>
      </Card>
    </div>
  );
}

// ---------- system messages ----------
function MessagesPanel() {
  const send = useServerFn(adminSendSystemMessage);
  const [mode, setMode] = useState<"user" | "broadcast">("user");
  const [username, setUsername] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Card title="Broadcasting">
      <div className="mb-3 flex gap-2 text-sm">
        <label className="flex items-center gap-1">
          <input type="radio" checked={mode === "user"} onChange={() => setMode("user")} /> To user
        </label>
        <label className="flex items-center gap-1">
          <input
            type="radio"
            checked={mode === "broadcast"}
            onChange={() => setMode("broadcast")}
          />{" "}
          Broadcast to everyone
        </label>
      </div>
      {mode === "user" && (
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="@username"
          className="mb-2 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
      )}
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Title"
        className="mb-2 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
      />
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={5}
        placeholder="Body"
        className="mb-2 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
      />
      <input
        value={link}
        onChange={(e) => setLink(e.target.value)}
        placeholder="Optional link (e.g. /faq)"
        className="mb-3 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
      />
      <button
        disabled={
          busy ||
          !title.trim() ||
          !body.trim() ||
          (mode === "user" &&
            !/^@(?=[a-z0-9_.]{2,24}$)[a-z0-9_]+(?:\.[a-z0-9_]+)*$/i.test(username.trim()))
        }
        onClick={async () => {
          setBusy(true);
          const r = await send({
            data: {
              broadcast: mode === "broadcast",
              recipient_username: mode === "user" ? username.trim() : undefined,
              title: title.trim(),
              body: body.trim(),
              link: link.trim() || undefined,
            },
          });
          setBusy(false);
          if (r.ok) {
            toast.success(`Sent to ${r.count ?? 1} user(s).`);
            setTitle("");
            setBody("");
            setLink("");
          } else toast.error(r.error ?? "Failed.");
        }}
        className="rounded-md bg-accent px-4 py-2 text-sm text-accent-foreground disabled:opacity-50"
      >
        {busy ? "Sending…" : "Send broadcast"}
      </button>
    </Card>
  );
}

// ---------- Banned words ----------
function BannedPanel() {
  const list = useServerFn(adminListBannedWords);
  const add = useServerFn(adminAddBannedWord);
  const del = useServerFn(adminDeleteBannedWord);
  const [items, setItems] = useState<Array<{ id: string; word: string; severity: string }>>([]);
  const [word, setWord] = useState("");
  const [swipeStartX, setSwipeStartX] = useState<number | null>(null);
  const [swipeId, setSwipeId] = useState<string | null>(null);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const reload = () => list().then((r) => setItems(r.items));
  useEffect(() => {
    reload(); /* eslint-disable-next-line */
  }, []);
  return (
    <Card title="Filter">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border/70 pb-4">
        <div>
          <h2 className="text-base font-medium text-foreground">Forbidden words</h2>
          <p className="mt-1 max-w-xl text-xs leading-5 text-muted-foreground">
            Every configured word is a hard stop. Matching content cannot be posted or commented;
            the author receives a warning and repeated warnings can lead to an automatic ban.
          </p>
        </div>
      </div>
      <div className="mt-4 rounded-2xl border border-border/70 bg-background/40 p-3">
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <input
            value={word}
            onChange={(e) => setWord(e.target.value)}
            placeholder="Add a word or phrase"
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-accent/60"
          />
          <button
            disabled={!word.trim()}
            onClick={async () => {
              const r = await add({ data: { word: word.trim() } });
              if (r.ok) {
                setWord("");
                reload();
              } else toast.error(r.error ?? "Failed.");
            }}
            className="rounded-xl bg-accent px-4 py-2.5 text-sm text-accent-foreground disabled:opacity-50"
          >
            Add rule
          </button>
        </div>
      </div>
      <ul className="mt-4 divide-y divide-border/70 rounded-2xl border border-border/70 bg-background/30">
        {items.map((b) => (
          <li
            key={b.id}
            onTouchStart={(event) => {
              setSwipeStartX(event.touches[0]?.clientX ?? null);
              setSwipeId(b.id);
              setSwipeOffset(0);
            }}
            onTouchMove={(event) => {
              if (swipeStartX === null || swipeId !== b.id) return;
              setSwipeOffset(Math.max(0, Math.min(140, event.touches[0].clientX - swipeStartX)));
            }}
            onTouchEnd={async () => {
              if (swipeId !== b.id) return;
              const shouldDelete = swipeOffset >= 90;
              setSwipeStartX(null);
              setSwipeId(null);
              setSwipeOffset(0);
              if (!shouldDelete) return;
              setDeletingId(b.id);
              await del({ data: { id: b.id } });
              setDeletingId(null);
              reload();
            }}
            className="flex touch-pan-y items-center justify-between gap-4 overflow-hidden px-3 py-3 text-sm transition-transform duration-150"
            style={{
              transform: swipeId === b.id ? `translateX(${swipeOffset}px)` : undefined,
              opacity: deletingId === b.id ? 0.45 : 1,
            }}
          >
            <span className="min-w-0 truncate font-medium text-foreground">{b.word}</span>
            <span className="flex shrink-0 items-center gap-3">
              <span
                className={`text-[11px] uppercase tracking-widest ${b.severity === "block" ? "text-destructive" : "text-muted-foreground"}`}
              >
                {b.severity}
              </span>
            </span>
          </li>
        ))}
        {!items.length && (
          <li className="px-3 py-8 text-center text-sm text-muted-foreground">
            No filter rules yet.
          </li>
        )}
      </ul>
    </Card>
  );
}

type MaintenanceTargetView = {
  key: string;
  target_type: "page" | "feature";
  path: string | null;
  label: string;
  description: string;
  enabled: boolean;
  note: string | null;
  updated_at: string | null;
};

function MaintenancePanel() {
  const getStatus = useServerFn(adminGetMaintenanceStatus);
  const setMode = useServerFn(adminSetMaintenanceMode);
  const setTargets = useServerFn(adminSetMaintenanceTargets);
  const [enabled, setEnabled] = useState(false);
  const [note, setNote] = useState("");
  const [targets, setTargetsState] = useState<MaintenanceTargetView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pendingTarget, setPendingTarget] = useState<MaintenanceTargetView | null>(null);
  const [targetNote, setTargetNote] = useState("");
  const [pendingGlobal, setPendingGlobal] = useState(false);

  const applyStatus = (status: {
    enabled: boolean;
    note: string | null;
    targets: MaintenanceTargetView[];
  }) => {
    setEnabled(status.enabled);
    setNote(status.note ?? "");
    setTargetsState(status.targets ?? []);
  };

  useEffect(() => {
    getStatus()
      .then(applyStatus)
      .catch(() => toast.error("Maintenance status could not be loaded."))
      .finally(() => setLoading(false));
  }, [getStatus]);

  const updateMode = async () => {
    const nextEnabled = !enabled;
    if (nextEnabled) {
      setPendingGlobal(true);
      return;
    }
    setBusy(true);
    try {
      applyStatus(await setMode({ data: { enabled: false, note: note.trim() || null } }));
      toast.success("Maintenance is off.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Maintenance could not be updated.");
    } finally {
      setBusy(false);
    }
  };

  const confirmGlobalMode = async () => {
    setBusy(true);
    try {
      applyStatus(await setMode({ data: { enabled: true, note: note.trim() || null } }));
      setPendingGlobal(false);
      toast.success("Maintenance is on for all user-facing pages.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Maintenance could not be updated.");
    } finally {
      setBusy(false);
    }
  };

  const saveTargetState = async (
    target: MaintenanceTargetView,
    nextEnabled: boolean,
    nextNote: string | null,
  ) => {
    const status = await setTargets({
      data: {
        targets: targets.map((item) => ({
          key: item.key,
          target_type: item.target_type,
          path: item.path,
          label: item.label,
          description: item.description,
          enabled: item.key === target.key ? nextEnabled : item.enabled,
          note: item.key === target.key ? nextNote : item.note,
        })),
      },
    });
    applyStatus(status);
    toast.success(`${target.label} ${nextEnabled ? "is under maintenance." : "is live again."}`);
  };

  const askTargetChange = (target: MaintenanceTargetView) => {
    if (target.enabled) {
      setBusy(true);
      void saveTargetState(target, false, null)
        .catch((error) =>
          toast.error(
            error instanceof Error
              ? error.message
              : "Page maintenance status could not be updated.",
          ),
        )
        .finally(() => setBusy(false));
      return;
    }
    setPendingTarget(target);
    setTargetNote(target.note ?? "");
  };

  const confirmTargetChange = async () => {
    if (!pendingTarget) return;
    const nextEnabled = !pendingTarget.enabled;
    setBusy(true);
    try {
      await saveTargetState(pendingTarget, nextEnabled, targetNote.trim() || null);
      setPendingTarget(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Page maintenance status could not be updated.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="relative max-w-3xl rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-accent/30 bg-[#f4efe6] p-0">
          <img src="/pp-logo.png" alt="SameThing." className="h-full w-full object-contain" />
        </div>
        <div>
          <h2 className="text-lg font-medium">Maintenance</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Pause the whole room or only the pages that need a little quiet work. The admin area
            always stays available.
          </p>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between rounded-xl border border-border bg-background/60 p-3">
        <div className="min-w-0 pr-3">
          <p className="text-sm font-medium">All user-facing pages</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {loading
              ? "Checking…"
              : enabled
                ? "Every page is paused except Admin."
                : "Site is live."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void updateMode()}
          disabled={loading || busy}
          aria-pressed={enabled}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-1 transition-colors duration-150 disabled:opacity-50 ${enabled ? "border-accent bg-accent" : "border-border bg-secondary"}`}
        >
          <span
            className={`h-5 w-5 rounded-full bg-foreground transition-transform duration-150 ${enabled ? "translate-x-5" : "translate-x-0"}`}
          />
        </button>
      </div>

      <label className="mt-4 block">
        <span className="text-xs uppercase tracking-widest text-muted-foreground">
          Visitor message (optional)
        </span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value.slice(0, 500))}
          placeholder="We’re making a few careful improvements. Please check back soon."
          className="mt-2 min-h-20 w-full resize-none rounded-xl border border-border bg-background p-3 text-sm outline-none focus:border-accent"
        />
      </label>

      <div className="mt-6 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
            Selected pages
          </p>
          <p className="mt-1 text-sm text-foreground">Settings areas you can pause one by one</p>
        </div>
      </div>

      <div className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border">
        {targets.map((target) => (
          <button
            key={target.key}
            type="button"
            onClick={() => askTargetChange(target)}
            disabled={loading || busy}
            aria-pressed={!target.enabled}
            className="flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-secondary/70 disabled:cursor-not-allowed"
          >
            <span
              className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border p-1 transition-colors ${!target.enabled ? "border-accent bg-accent" : "border-border bg-secondary"}`}
            >
              <span
                className={`h-4 w-4 rounded-full bg-foreground transition-transform ${!target.enabled ? "translate-x-4" : "translate-x-0"}`}
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-foreground">{target.label}</span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                {target.description}
              </span>
            </span>
            <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
              {target.enabled ? "paused" : "live"}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-dashed border-border bg-background/40 p-3">
        <p className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
          <Settings2 className="h-3.5 w-3.5 text-accent" /> Always open for now
        </p>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          Support / Feedback, Account & privacy, Subscription & payment, and Appearance stay live in
          this first page-by-page release.
        </p>
      </div>

      {(pendingTarget || pendingGlobal) && (
        <div className="absolute inset-0 z-20 grid place-items-center rounded-2xl bg-background/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-accent/25 bg-card p-5 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-accent/30 bg-accent/10 text-accent">
                <CircleAlert className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-medium text-foreground">
                  {pendingGlobal
                    ? "Pause the whole room?"
                    : `${pendingTarget?.label} · Maintenance`}
                </p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {pendingGlobal
                    ? "Every user-facing page will show a maintenance notice. Only authorised Admin access will remain available."
                    : `${pendingTarget?.label} will show a maintenance notice while the other selected pages stay live.`}
                </p>
              </div>
            </div>
            <label className="mt-4 block">
              <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                Message for visitors
              </span>
              <textarea
                value={pendingGlobal ? note : targetNote}
                onChange={(event) =>
                  pendingGlobal
                    ? setNote(event.target.value.slice(0, 500))
                    : setTargetNote(event.target.value.slice(0, 500))
                }
                placeholder="We’re making a few careful improvements. Please check back soon."
                className="mt-2 min-h-20 w-full resize-none rounded-xl border border-border bg-background p-3 text-sm outline-none focus:border-accent"
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingTarget(null);
                  setPendingGlobal(false);
                }}
                disabled={busy}
                className="rounded-xl border border-border px-3 py-2 text-xs text-muted-foreground hover:bg-secondary disabled:opacity-50"
              >
                Keep live
              </button>
              <button
                type="button"
                onClick={() => void (pendingGlobal ? confirmGlobalMode() : confirmTargetChange())}
                disabled={busy}
                className="rounded-xl bg-accent px-3 py-2 text-xs font-medium text-accent-foreground hover:opacity-90 disabled:opacity-50"
              >
                {busy
                  ? "Saving…"
                  : pendingGlobal
                    ? "Pause all pages"
                    : pendingTarget?.enabled
                      ? "Return page"
                      : "Pause page"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
