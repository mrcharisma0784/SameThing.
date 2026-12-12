import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SettingsBackLink } from "@/components/SettingsBackLink";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { OnboardingGate } from "@/components/OnboardingGate";
import { SessionSecurity } from "@/components/SessionSecurity";
import { InterestsSection } from "@/components/InterestsSection";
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
import {
  AtSign,
  KeyRound,
  LogOut,
  ChevronLeft,
  Download,
  Database,
  Clock3,
  EyeOff,
  Pause,
  UserRoundX,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import {
  getMyDataRequests,
  getMyHiddenContent,
  requestAccountData,
  cancelAccountDeletion,
  pauseMyProfile,
  withdrawReport,
} from "@/lib/api/me.functions";
import { listMyBlockedUsers, unblockUser } from "@/lib/api/social.functions";
import { Link } from "@tanstack/react-router";
import { authErrorMessage, serverErrorMessage } from "@/lib/user-errors";
import { DataCategoryPicker } from "@/components/DataCategoryPicker";
import { ALL_DATA_EXPORT_CATEGORIES, type DataExportCategory } from "@/lib/data-export-categories";

const DELETION_REAUTH_KEY = "samething:deletion-reauth";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => ({ meta: [{ title: "Account & privacy · SameThing." }] }),
  component: AccountPage,
});

function AccountPage() {
  const navigate = useNavigate();
  const { user, profile, signOut, refreshProfile } = useAuth();
  const requestDataFn = useServerFn(requestAccountData);
  const cancelDeletionFn = useServerFn(cancelAccountDeletion);
  const pauseFn = useServerFn(pauseMyProfile);
  const getRequestsFn = useServerFn(getMyDataRequests);
  const listBlockedFn = useServerFn(listMyBlockedUsers);
  const unblockFn = useServerFn(unblockUser);
  const listHiddenFn = useServerFn(getMyHiddenContent);
  const withdrawReportFn = useServerFn(withdrawReport);
  const queryClient = useQueryClient();
  const provider = (user?.app_metadata?.provider ?? "email") as string;
  const isEmailAuth = provider === "email";
  const isGoogleAuth = provider === "google";

  const [newEmail, setNewEmail] = useState(user?.email ?? "");
  const [newPass, setNewPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [includeExport, setIncludeExport] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportCategories, setExportCategories] = useState<DataExportCategory[]>([
    ...ALL_DATA_EXPORT_CATEGORIES,
  ]);
  const [allowMentions, setAllowMentions] = useState<boolean>(
    (profile as { allow_mentions?: boolean } | null)?.allow_mentions ?? true,
  );
  const { data: requestData } = useQuery({
    queryKey: ["account-data-requests"],
    queryFn: () => getRequestsFn(),
    enabled: Boolean(profile),
    staleTime: 15_000,
  });
  const { data: blockedData } = useQuery({
    queryKey: ["blocked-users"],
    queryFn: () => listBlockedFn(),
    enabled: Boolean(profile),
    staleTime: 15_000,
  });
  const { data: hiddenData } = useQuery({
    queryKey: ["hidden-content"],
    queryFn: () => listHiddenFn(),
    enabled: Boolean(profile),
    staleTime: 15_000,
  });

  // Back from the Google account chooser: finish the deletion request once.
  const reauthHandled = useRef(false);
  useEffect(() => {
    if (!user || reauthHandled.current) return;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(DELETION_REAUTH_KEY);
    } catch {
      return;
    }
    if (!raw) return;
    reauthHandled.current = true;
    try {
      window.localStorage.removeItem(DELETION_REAUTH_KEY);
    } catch {
      // ignore
    }
    let pending: {
      userId?: string;
      includeExport?: boolean;
      categories?: unknown;
      at?: number;
    } = {};
    try {
      pending = JSON.parse(raw);
    } catch {
      return;
    }
    if (typeof pending.at !== "number" || Date.now() - pending.at > 10 * 60 * 1000) return;
    if (pending.userId !== user.id) {
      toast.error("That Google account doesn't match this account. No request was sent.");
      return;
    }
    const validIds = new Set<string>(ALL_DATA_EXPORT_CATEGORIES);
    const savedCategories = Array.isArray(pending.categories)
      ? (pending.categories.filter(
          (item): item is DataExportCategory => typeof item === "string" && validIds.has(item),
        ) as DataExportCategory[])
      : [];
    const categories = savedCategories.length ? savedCategories : [...ALL_DATA_EXPORT_CATEGORIES];
    setIncludeExport(Boolean(pending.includeExport));
    setExportCategories(categories);
    void confirmDeletionRequest({
      verified: true,
      withExport: Boolean(pending.includeExport),
      categories,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const saveEmail = async () => {
    if (!newEmail.trim() || newEmail === user?.email) return;
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ email: newEmail.trim() });
    setBusy(false);
    if (error) toast.error(authErrorMessage(error, "change email"));
    else toast.success("Check your inbox to confirm the new email.");
  };

  const savePassword = async () => {
    if (newPass.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: newPass });
    setBusy(false);
    if (error) toast.error(authErrorMessage(error, "change password"));
    else {
      setNewPass("");
      toast.success("Password updated.");
    }
  };

  const saveMentionPref = async (next: boolean) => {
    setAllowMentions(next);
    const { error } = await supabase
      .from("profiles")
      .update({ allow_mentions: next } as never)
      .eq("id", profile!.id);
    if (error) {
      toast.error("Couldn't save.");
      setAllowMentions(!next);
    } else {
      await refreshProfile();
    }
  };

  const unblock = async (userId: string) => {
    setBusy(true);
    const result = await unblockFn({ data: { user_id: userId } });
    setBusy(false);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success("Profile unblocked.");
    await queryClient.invalidateQueries({ queryKey: ["blocked-users"] });
  };

  const restoreHidden = async (target_type: "thing" | "quote", target_id: string) => {
    setBusy(true);
    const result = await withdrawReportFn({ data: { target_type, target_id } });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Report withdrawn. Personal hiding removed.");
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["hidden-content"] }),
      queryClient.invalidateQueries({ queryKey: ["feed"] }),
      queryClient.invalidateQueries({ queryKey: ["search"] }),
      queryClient.invalidateQueries({ queryKey: ["quotes", "today"] }),
      queryClient.invalidateQueries({ queryKey: ["quotes", "mine"] }),
    ]);
  };

  const requestPrivacyAction = (request_type: "export" | "deletion") => {
    if (request_type === "deletion") setDeleteDialogOpen(true);
    else setExportDialogOpen(true);
  };

  const submitExportRequest = async () => {
    if (exportCategories.length === 0) {
      toast.error("Choose at least one kind of data.");
      return;
    }
    setBusy(true);
    try {
      const result = await requestDataFn({
        data: { request_type: "export", categories: exportCategories },
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Data export requested.");
      setExportDialogOpen(false);
      setExportCategories([...ALL_DATA_EXPORT_CATEGORIES]);
      await queryClient.invalidateQueries({ queryKey: ["account-data-requests"] });
    } catch (error) {
      toast.error(serverErrorMessage(error, "Could not request your data export."));
    } finally {
      setBusy(false);
    }
  };

  /** Google accounts: pick a Google account again; we come back here and finish the request. */
  const startGoogleReauth = async () => {
    if (!user) return;
    setBusy(true);
    try {
      try {
        window.localStorage.setItem(
          DELETION_REAUTH_KEY,
          JSON.stringify({
            userId: user.id,
            includeExport,
            categories: exportCategories,
            at: Date.now(),
          }),
        );
      } catch {
        toast.error("Your browser blocked storage, so Google confirmation can't continue.");
        setBusy(false);
        return;
      }
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: new URL("/account", window.location.origin).toString(),
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) throw error;
      if (data.url) window.location.assign(data.url);
    } catch (error) {
      try {
        window.localStorage.removeItem(DELETION_REAUTH_KEY);
      } catch {
        // ignore
      }
      toast.error(authErrorMessage(error, "google sign in"));
      setBusy(false);
    }
  };

  const confirmDeletionRequest = async (options?: {
    verified?: boolean;
    withExport?: boolean;
    categories?: DataExportCategory[];
  }) => {
    const verified = options?.verified === true;
    const wantsExport = options?.withExport ?? includeExport;
    const categories = options?.categories ?? exportCategories;
    if (wantsExport && categories.length === 0) {
      toast.error("Choose at least one kind of data to export, or untick the export.");
      return;
    }
    if (!user?.email || (isEmailAuth && !deletePassword && !verified)) {
      toast.error("Enter your account password to continue.");
      return;
    }
    setBusy(true);
    try {
      if (isEmailAuth && !verified) {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: user.email,
          password: deletePassword,
        });
        if (authError) {
          toast.error("That password could not be verified. No request was sent.");
          return;
        }
      }
      const result = await requestDataFn({ data: { request_type: "deletion" } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (wantsExport) {
        const exportResult = await requestDataFn({
          data: { request_type: "export", categories },
        });
        if (!exportResult.ok) toast.error(exportResult.error);
      }
      toast.success("Deletion scheduled for 30 days without a new login.");
      setDeleteDialogOpen(false);
      setDeletePassword("");
      setIncludeExport(false);
      setExportCategories([...ALL_DATA_EXPORT_CATEGORIES]);
      await refreshProfile();
      await queryClient.invalidateQueries({ queryKey: ["account-data-requests"] });
    } catch (error) {
      toast.error(serverErrorMessage(error, "Could not send the deletion request."));
    } finally {
      setBusy(false);
    }
  };

  const pauseProfile = async () => {
    setBusy(true);
    try {
      const result = await pauseFn();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Profile paused. Sign in again to bring it back.");
      setPauseOpen(false);
      await supabase.auth.signOut({ scope: "global" });
      await navigate({ to: "/" });
    } catch (error) {
      toast.error(serverErrorMessage(error, "Could not pause your profile."));
    } finally {
      setBusy(false);
    }
  };

  const cancelScheduledDeletion = async () => {
    setBusy(true);
    const result = await cancelDeletionFn();
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Deletion cancelled. You can request it again after 30 days.");
    await refreshProfile();
    await queryClient.invalidateQueries({ queryKey: ["account-data-requests"] });
  };

  return (
    <OnboardingGate>
      <AppShell>
        <SettingsBackLink />
        <h1 className="brand-mark text-3xl text-foreground">
          Account<span className="dot">.</span>
        </h1>
        <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
          signed in via <span className="text-foreground">{provider}</span>
        </p>

        {!isEmailAuth && (
          <section className="mt-5 rounded-2xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
            You signed in with {provider}. Manage your email and password through your {provider}{" "}
            account.
          </section>
        )}

        {profile?.deletion_scheduled_for ? (
          <section className="mt-4 rounded-2xl border border-destructive/40 bg-destructive/5 p-4">
            <p className="text-sm font-medium text-foreground">This account is pending deletion.</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              If you do not sign in again, your account and personal data will be deleted in
              approximately{" "}
              {Math.max(
                0,
                Math.ceil(
                  (new Date(profile.deletion_scheduled_for).getTime() - Date.now()) /
                    (24 * 60 * 60 * 1000),
                ),
              )}{" "}
              days. Cancel now to keep the account; a new deletion request will be unavailable for
              30 days.
            </p>
            <button
              type="button"
              onClick={() => void cancelScheduledDeletion()}
              disabled={busy}
              className="mt-3 rounded-full border border-destructive/40 px-3 py-2 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-50"
            >
              {busy ? "Cancelling…" : "Cancel deletion"}
            </button>
          </section>
        ) : null}

        {/* Mentions toggle */}
        <section className="mt-5 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-background text-muted-foreground">
                <AtSign className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm text-foreground">Allow @mentions</p>
                <p className="text-xs text-muted-foreground">
                  Let others tag you in comments and notify you.
                </p>
              </div>
            </div>
            <button
              role="switch"
              aria-checked={allowMentions}
              onClick={() => saveMentionPref(!allowMentions)}
              className={`h-6 w-11 shrink-0 rounded-full border transition-colors ${allowMentions ? "border-accent bg-accent" : "border-border bg-background"}`}
            >
              <span
                className={`block h-4 w-4 rounded-full bg-card shadow transition-transform ${allowMentions ? "translate-x-6" : "translate-x-1"}`}
              />
            </button>
          </div>
        </section>

        <AlertDialog open={pauseOpen} onOpenChange={setPauseOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Pause your profile?</AlertDialogTitle>
              <AlertDialogDescription>
                Your profile, Things, Quotes and comments are hidden from everyone. Nothing is
                deleted. You will be signed out on all devices, and signing in again turns
                everything back on.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="rounded-full">Not now</AlertDialogCancel>
              <AlertDialogAction
                disabled={busy}
                onClick={(event) => {
                  event.preventDefault();
                  void pauseProfile();
                }}
                className="rounded-full"
              >
                {busy ? "Pausing…" : "Pause profile"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Blocked profiles */}
        <section className="mt-4 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-background text-muted-foreground">
              <UserRoundX className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm text-foreground">Blocked profiles</p>
              <p className="text-xs text-muted-foreground">
                Manage the people you have chosen not to see.
              </p>
            </div>
          </div>
          {blockedData?.items?.length ? (
            <div className="mt-4 space-y-2 border-t border-border pt-3">
              {blockedData.items.map((blocked) => (
                <div
                  key={blocked.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-background px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border text-sm">
                      {blocked.emoji}
                    </span>
                    <span className="truncate text-sm text-foreground">@{blocked.username}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (blocked.id) void unblock(blocked.id);
                    }}
                    disabled={busy}
                    className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-accent hover:text-foreground disabled:opacity-50"
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
              You are not blocking anyone.
            </p>
          )}
        </section>

        {/* Report-based personal hiding */}
        <section className="mt-4 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-start gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-background text-muted-foreground">
              <EyeOff className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm text-foreground">Hidden content</p>
              <p className="text-xs leading-5 text-muted-foreground">
                Things and Quotes you reported are hidden only for you. Restore view to withdraw
                that report.
              </p>
            </div>
          </div>
          {hiddenData?.items?.length ? (
            <div className="mt-4 space-y-3 border-t border-border pt-3">
              {(
                hiddenData.items as Array<{
                  target_type: "thing" | "quote";
                  target_id: string;
                  reason: string;
                  reported_at: string;
                  available: boolean;
                  deleted: boolean;
                  admin_hidden: boolean;
                  text: string | null;
                  author: { username: string; emoji: string; plan?: string } | null;
                }>
              ).map((item) => (
                <div
                  key={`${item.target_type}:${item.target_id}`}
                  className="rounded-xl bg-background p-3"
                >
                  <div className="flex items-center justify-between gap-3 text-[11px] uppercase tracking-widest text-muted-foreground">
                    <span>{item.target_type === "thing" ? "Thing" : "Quote"}</span>
                    <span>{item.reason}</span>
                  </div>
                  {item.available && item.text ? (
                    <p className="mt-2 whitespace-pre-wrap font-serif text-base leading-6 italic text-foreground">
                      “{item.text}”
                    </p>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">
                      This content is no longer available.
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-xs text-muted-foreground">
                      {item.author
                        ? `@${item.author.username}`
                        : item.available
                          ? "Anonymous"
                          : "Unavailable"}
                      {item.deleted ? " · removed" : item.admin_hidden ? " · moderated" : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => void restoreHidden(item.target_type, item.target_id)}
                      disabled={busy}
                      className="shrink-0 rounded-full border border-accent/50 px-3 py-1.5 text-xs text-accent transition-colors hover:bg-accent/10 disabled:opacity-50"
                    >
                      Restore view
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
              You have not hidden any Things or Quotes by reporting them.
            </p>
          )}
        </section>

        {/* Interested / Not interested preferences */}
        <InterestsSection />

        {/* Email + password only for email/password accounts */}
        {isEmailAuth ? (
          <>
            <section className="mt-4 rounded-2xl border border-border bg-card p-5">
              <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                Email
              </Label>
              <Input
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                type="email"
                className="mt-1 bg-background"
              />
              <Button
                onClick={saveEmail}
                disabled={busy}
                className="mt-3 w-full rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
              >
                Update email
              </Button>
            </section>

            <section className="mt-3 rounded-2xl border border-border bg-card p-5">
              <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                New password
              </Label>
              <Input
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                type="password"
                placeholder="min 8 characters"
                className="mt-1 bg-background"
              />
              <Button
                onClick={savePassword}
                disabled={busy || newPass.length < 8}
                className="mt-3 w-full rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
              >
                <KeyRound className="mr-2 h-4 w-4" />
                Update password
              </Button>
            </section>
          </>
        ) : null}

        <SessionSecurity isEmailAuth={isEmailAuth} />

        {/* Pause profile */}
        {!profile?.deletion_scheduled_for && (
          <section className="mt-4 rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-background text-muted-foreground">
                  <Pause className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm text-foreground">Pause profile</p>
                  <p className="text-xs leading-5 text-muted-foreground">
                    Hide everything for now. Sign in again to bring it back.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPauseOpen(true)}
                disabled={busy}
                className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-accent hover:text-foreground disabled:opacity-50"
              >
                Pause
              </button>
            </div>
          </section>
        )}

        <section className="mt-4 rounded-2xl border border-border bg-card p-4">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Your data</p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Request one structured copy of your account data every 30 days. Account deletion is
            automatic after 30 days without a new login, and no admin approval is required.
          </p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => requestPrivacyAction("export")}
              disabled={busy}
              className="flex items-center justify-center gap-2 rounded-full border border-border bg-background px-3 py-2.5 text-sm text-foreground hover:border-accent disabled:opacity-50"
            >
              <Download className="h-4 w-4" /> Email my data
            </button>
            <button
              type="button"
              onClick={() => requestPrivacyAction("deletion")}
              disabled={busy}
              className="flex items-center justify-center gap-2 rounded-full border border-destructive/50 px-3 py-2.5 text-sm text-destructive hover:bg-destructive/10 disabled:opacity-50"
            >
              <Database className="h-4 w-4" /> Request deletion
            </button>
          </div>
          {requestData?.items?.length ? (
            <div className="mt-4 space-y-2 border-t border-border pt-3">
              {requestData.items
                .slice(0, 4)
                .map((item: { id: string; request_type: string; status: string }) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 text-xs text-muted-foreground"
                  >
                    <span className="flex items-center gap-1.5">
                      <Clock3 className="h-3.5 w-3.5" />{" "}
                      {item.request_type === "export" ? "Data export" : "Deletion"}
                    </span>
                    <span className="capitalize">{item.status.replace("_", " ")}</span>
                  </div>
                ))}
            </div>
          ) : null}
        </section>
        <AlertDialog
          open={exportDialogOpen}
          onOpenChange={(open) => {
            if (!busy) setExportDialogOpen(open);
          }}
        >
          <AlertDialogContent className="max-h-[90dvh] max-w-md overflow-y-auto rounded-3xl border-border bg-card p-6 shadow-2xl">
            <AlertDialogHeader className="text-left">
              <AlertDialogTitle className="font-serif text-2xl font-normal text-foreground">
                Choose your data
              </AlertDialogTitle>
              <AlertDialogDescription className="text-sm leading-relaxed text-muted-foreground">
                Pick what to include. We email the export as a JSON file to your account address.
                You can request one export every 30 days.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <DataCategoryPicker
              value={exportCategories}
              onChange={setExportCategories}
              disabled={busy}
            />
            <div className="flex justify-end gap-3 pt-2">
              <AlertDialogCancel
                disabled={busy}
                className="rounded-full border-border bg-background text-muted-foreground"
              >
                Cancel
              </AlertDialogCancel>
              <button
                type="button"
                onClick={() => void submitExportRequest()}
                disabled={busy || exportCategories.length === 0}
                className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "Requesting…" : "Email my data"}
              </button>
            </div>
          </AlertDialogContent>
        </AlertDialog>
        <AlertDialog
          open={deleteDialogOpen}
          onOpenChange={(open) => {
            if (!busy) {
              setDeleteDialogOpen(open);
              if (!open) setDeletePassword("");
            }
          }}
        >
          <AlertDialogContent className="max-h-[90dvh] max-w-md overflow-y-auto rounded-3xl border-border bg-card p-6 shadow-2xl">
            <AlertDialogHeader className="text-left">
              <AlertDialogTitle className="font-serif text-2xl font-normal text-foreground">
                Request account deletion?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-sm leading-relaxed text-muted-foreground">
                Your account stays active for 30 days. If you do not sign in again during that time,
                your account and personal data will be deleted automatically.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {isEmailAuth ? (
              <div className="space-y-2">
                <Label
                  htmlFor="delete-account-password"
                  className="text-[11px] uppercase tracking-widest text-muted-foreground"
                >
                  Account password
                </Label>
                <Input
                  id="delete-account-password"
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(event) => setDeletePassword(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && deletePassword) void confirmDeletionRequest();
                  }}
                  className="bg-background"
                />
              </div>
            ) : (
              <p className="rounded-xl border border-border bg-background p-3 text-xs leading-relaxed text-muted-foreground">
                {isGoogleAuth
                  ? "This account uses Google sign-in. To confirm, you'll be asked to choose your Google account again. Use the same account you signed in with."
                  : `This account uses ${provider} sign-in. Your recent sign-in will be used to confirm this request.`}
              </p>
            )}
            <label className="flex items-start gap-2 rounded-xl border border-border bg-background p-3 text-xs leading-relaxed text-muted-foreground">
              <input
                type="checkbox"
                checked={includeExport}
                onChange={(event) => setIncludeExport(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[color:var(--accent)]"
              />
              <span>Also prepare my data export and email it to my account address.</span>
            </label>
            {includeExport && (
              <DataCategoryPicker
                value={exportCategories}
                onChange={setExportCategories}
                disabled={busy}
              />
            )}
            <div className="flex justify-end gap-3 pt-2">
              <AlertDialogCancel
                disabled={busy}
                onClick={() => setDeletePassword("")}
                className="rounded-full border-border bg-background text-muted-foreground"
              >
                Cancel
              </AlertDialogCancel>
              <button
                type="button"
                onClick={() =>
                  isGoogleAuth ? void startGoogleReauth() : void confirmDeletionRequest()
                }
                disabled={busy || (isEmailAuth && !deletePassword)}
                className="rounded-full bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy
                  ? isGoogleAuth
                    ? "Confirming…"
                    : "Scheduling…"
                  : isGoogleAuth
                    ? "Continue with Google"
                    : "Schedule deletion"}
              </button>
            </div>
          </AlertDialogContent>
        </AlertDialog>
        {/* Sign out */}
        <button
          onClick={async () => {
            await signOut();
            navigate({ to: "/" });
          }}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-full border border-border bg-card py-3 text-sm text-muted-foreground hover:text-foreground"
        >
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </AppShell>
    </OnboardingGate>
  );
}
