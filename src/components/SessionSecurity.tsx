import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Laptop, ShieldAlert, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type SessionRow = {
  id: string;
  created_at: string;
  last_active_at: string;
  user_agent: string | null;
  ip: string | null;
  is_current: boolean;
};

// list_my_sessions / revoke_my_session are SQL functions (see the session_security migration).
// They are not in the generated types yet, so the calls go through this narrow cast.
type RpcResult<T> = Promise<{ data: T | null; error: { message: string } | null }>;
const rpc = supabase.rpc.bind(supabase) as unknown as <T>(
  fn: "list_my_sessions" | "revoke_my_session",
  args?: Record<string, unknown>,
) => RpcResult<T>;

function describeAgent(ua: string | null): { label: string; mobile: boolean } {
  if (!ua) return { label: "Unknown device", mobile: false };
  const mobile = /android|iphone|ipad|mobile/i.test(ua);
  const os = /android/i.test(ua)
    ? "Android"
    : /iphone|ipad|ios/i.test(ua)
      ? "iOS"
      : /windows/i.test(ua)
        ? "Windows"
        : /mac os|macintosh/i.test(ua)
          ? "macOS"
          : /linux/i.test(ua)
            ? "Linux"
            : null;
  const browser = /edg\//i.test(ua)
    ? "Edge"
    : /opr\/|opera/i.test(ua)
      ? "Opera"
      : /firefox|fxios/i.test(ua)
        ? "Firefox"
        : /chrome|crios/i.test(ua)
          ? "Chrome"
          : /safari/i.test(ua)
            ? "Safari"
            : null;
  const label = [browser, os].filter(Boolean).join(" on ") || "Unknown device";
  return { label, mobile };
}

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diffMs / 60000);
  if (!Number.isFinite(minutes) || minutes < 2) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export function SessionSecurity({ isEmailAuth }: { isEmailAuth: boolean }) {
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [signingOutOthers, setSigningOutOthers] = useState(false);
  const [confirmOthers, setConfirmOthers] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["my-sessions"],
    queryFn: async () => {
      const { data, error } = await rpc<SessionRow[]>("list_my_sessions");
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    staleTime: 10_000,
  });

  const sessions = data ?? [];
  const others = sessions.filter((session) => !session.is_current);

  const revokeOne = async (id: string) => {
    setBusyId(id);
    const { data: removed, error } = await rpc<boolean>("revoke_my_session", {
      _session_id: id,
    });
    setBusyId(null);
    if (error) {
      toast.error("Couldn't sign out that session. Try again.");
      return;
    }
    toast.success(removed ? "Session signed out." : "That session was already gone.");
    await qc.invalidateQueries({ queryKey: ["my-sessions"] });
  };

  const signOutOthers = async () => {
    setSigningOutOthers(true);
    const { error } = await supabase.auth.signOut({ scope: "others" });
    setSigningOutOthers(false);
    setConfirmOthers(false);
    if (error) {
      toast.error("Couldn't sign out other devices. Try again.");
      return;
    }
    toast.success("Signed out of all other devices.");
    await qc.invalidateQueries({ queryKey: ["my-sessions"] });
  };

  return (
    <section
      id="sessions"
      className="mt-6 scroll-mt-20 rounded-2xl border border-border bg-card p-4"
    >
      <div className="flex items-start gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-background text-muted-foreground">
          <ShieldAlert className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm text-foreground">Session security</p>
          <p className="text-xs leading-5 text-muted-foreground">
            Places where your account is signed in right now.
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-2 border-t border-border pt-3">
        {isLoading ? (
          <div className="h-14 animate-pulse rounded-xl bg-background" />
        ) : isError ? (
          <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span>Couldn't load your sessions.</span>
            <button
              type="button"
              onClick={() => void refetch()}
              className="rounded-full border border-border px-3 py-1.5 text-foreground hover:border-accent"
            >
              Retry
            </button>
          </div>
        ) : sessions.length === 0 ? (
          <p className="text-xs leading-5 text-muted-foreground">No active sessions found.</p>
        ) : (
          sessions.map((session) => {
            const agent = describeAgent(session.user_agent);
            const Icon = agent.mobile ? Smartphone : Laptop;
            return (
              <div
                key={session.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-background px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="truncate text-sm text-foreground">
                      {agent.label}
                      {session.is_current ? (
                        <span className="ml-2 rounded-full border border-accent/50 px-2 py-0.5 text-[11px] uppercase tracking-widest text-accent">
                          This device
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {session.is_current
                        ? "Active now"
                        : `Active ${timeAgo(session.last_active_at)}`}
                      {session.ip ? ` · ${session.ip}` : ""}
                    </p>
                  </div>
                </div>
                {session.is_current ? null : (
                  <button
                    type="button"
                    onClick={() => void revokeOne(session.id)}
                    disabled={busyId === session.id || signingOutOthers}
                    className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-destructive/50 hover:text-destructive disabled:opacity-50"
                  >
                    {busyId === session.id ? "Signing out…" : "Sign out"}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setConfirmOthers(true)}
          disabled={signingOutOthers || others.length === 0}
          className="rounded-full border border-border bg-background px-4 py-2 text-xs text-foreground transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          Sign out other devices{others.length ? ` (${others.length})` : ""}
        </button>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="rounded-full px-3 py-2 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {isFetching ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <button
        type="button"
        onClick={() => setHelpOpen((open) => !open)}
        aria-expanded={helpOpen}
        className="mt-3 text-xs text-accent underline-offset-2 hover:underline"
      >
        Don't recognize a session?
      </button>
      {helpOpen ? (
        <p className="mt-2 rounded-xl border border-border bg-background p-3 text-xs leading-5 text-muted-foreground">
          Sign out that session, or all other devices. Then{" "}
          {isEmailAuth
            ? "change your password below."
            : "secure the account you use to sign in, since your password is managed there."}{" "}
          A signed-out device can't renew its access, but it may keep working for up to an hour
          until its current access expires. Locations are approximate, and VPNs or mobile networks
          can make a familiar device look unfamiliar.
        </p>
      ) : null}

      <AlertDialog
        open={confirmOthers}
        onOpenChange={(open) => !signingOutOthers && setConfirmOthers(open)}
      >
        <AlertDialogContent className="max-w-md rounded-3xl border-border bg-card p-6 shadow-2xl">
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle className="font-serif text-2xl font-normal text-foreground">
              Sign out other devices?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed text-muted-foreground">
              Every session except this one will be signed out. You'll stay signed in here.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-3 pt-2">
            <AlertDialogCancel
              disabled={signingOutOthers}
              className="rounded-full border-border bg-background text-muted-foreground"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={signingOutOthers}
              onClick={(event) => {
                event.preventDefault();
                void signOutOthers();
              }}
              className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {signingOutOthers ? "Signing out…" : "Sign out others"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
