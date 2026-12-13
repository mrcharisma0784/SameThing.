import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Archive, RotateCcw, Trash2, X } from "lucide-react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { ActivityHistory } from "@/components/ActivityHistory";
import { AppShell } from "@/components/AppShell";
import { OnboardingGate } from "@/components/OnboardingGate";
import { SettingsBackLink } from "@/components/SettingsBackLink";
import { ThingCard } from "@/components/ThingCard";
import { useAuth } from "@/hooks/use-auth";
import { deleteThing, getArchivedThings, restoreThing } from "@/lib/api/things.functions";
import { getSiteUrl } from "@/lib/site-url";
import { ListRowsSkeleton } from "@/components/ThingCardSkeleton";

export const Route = createFileRoute("/_authenticated/my-activity")({
  head: () => ({
    meta: [
      { title: "My activity · SameThing." },
      { name: "description", content: "Your archived Things on SameThing." },
    ],
    links: [{ rel: "canonical", href: getSiteUrl("/my-activity") }],
  }),
  component: MyActivityPage,
});

const DAY_MS = 24 * 60 * 60 * 1000;

function daysLeft(deletedAt: string, retentionDays: number) {
  const expires = new Date(deletedAt).getTime() + retentionDays * DAY_MS;
  return Math.max(0, Math.ceil((expires - Date.now()) / DAY_MS));
}

function MyActivityPage() {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const [previewId, setPreviewId] = useState<string | null>(null);
  const fetchArchive = useServerFn(getArchivedThings);
  const restore = useServerFn(restoreThing);
  const remove = useServerFn(deleteThing);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["archived-things"],
    queryFn: () => fetchArchive(),
  });
  const things = data?.things ?? [];
  const retentionDays = data?.retentionDays ?? 30;
  const preview = things.find((thing) => thing.id === previewId);

  useEffect(() => {
    if (!previewId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewId]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["archived-things"] });
    void qc.invalidateQueries({ queryKey: ["feed"] });
  };

  const onRestore = async (id: string) => {
    setBusyId(id);
    const res = await restore({ data: { id } });
    setBusyId(null);
    if (res.error) return toast.error(res.error);
    toast.success("Thing restored.");
    refresh();
  };

  const onDelete = async (id: string) => {
    setBusyId(id);
    const res = await remove({ data: { id, mode: "permanent" } });
    setBusyId(null);
    setConfirmId(null);
    if (res.error) return toast.error(res.error);
    toast.success("Thing deleted permanently.");
    refresh();
  };

  return (
    <OnboardingGate>
      <AppShell>
        <SettingsBackLink />
        <h1 className="brand-mark text-3xl text-foreground">
          My activity<span className="dot">.</span>
        </h1>
        <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
          history · archive · restore
        </p>

        <section className="mt-5 rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 text-foreground">
            <Archive className="h-4 w-4" />
            <h2 className="text-base">Archived Things</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Only you can see these. Each one can be restored for {retentionDays} days, then it’s
            deleted for good.
          </p>

          {isLoading ? (
            <div className="mt-5">
              <ListRowsSkeleton count={4} />
            </div>
          ) : things.length === 0 ? (
            <p className="mt-5 text-sm text-muted-foreground">Nothing archived.</p>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {things.map((thing) => {
                const left = daysLeft(thing.deleted_at, retentionDays);
                return (
                  <li key={thing.id} className="py-3">
                    <button
                      type="button"
                      onClick={() => setPreviewId(thing.id)}
                      className="block w-full rounded-xl text-left transition-colors hover:bg-secondary/40"
                    >
                      <span className="block text-sm text-foreground">
                        {thing.title || "Untitled"}
                      </span>
                      {thing.raw_text && (
                        <span className="thing-text mt-0.5 line-clamp-2 text-sm text-muted-foreground">
                          {thing.raw_text}
                        </span>
                      )}
                    </button>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        {left <= 1 ? "Last day to restore" : `${left} days left`}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === thing.id}
                          onClick={() => void onRestore(thing.id)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs text-foreground transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Restore
                        </button>
                        <button
                          type="button"
                          disabled={busyId === thing.id}
                          onClick={() => setConfirmId(thing.id)}
                          aria-label="Delete permanently"
                          className="inline-flex items-center rounded-full border border-border px-2.5 py-1.5 text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <ActivityHistory />

        {preview &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Archived Thing"
              className="fixed inset-0 z-[90] overflow-y-auto bg-background/90 p-4 backdrop-blur-sm"
              onClick={() => setPreviewId(null)}
            >
              <div
                className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-3"
                onClick={(event) => event.stopPropagation()}
              >
                <button
                  type="button"
                  autoFocus
                  onClick={() => setPreviewId(null)}
                  aria-label="Close"
                  className="self-end rounded-full border border-border bg-card p-2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
                {/* Read-only: an archived Thing can't be voted on, liked or edited. */}
                <div inert>
                  <ThingCard
                    thing={{
                      ...preview,
                      is_mine: true,
                      author:
                        preview.is_anonymous || !profile?.username
                          ? null
                          : {
                              username: profile.username,
                              emoji: profile.emoji ?? "",
                              avatar_url: profile.avatar_url,
                              plan: profile.plan ?? undefined,
                            },
                    }}
                  />
                </div>
              </div>
            </div>,
            document.body,
          )}

        {confirmId &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
              onClick={() => busyId === null && setConfirmId(null)}
            >
              <div
                role="alertdialog"
                aria-modal="true"
                onClick={(event) => event.stopPropagation()}
                className="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-foreground shadow-2xl"
              >
                <h2 className="font-serif text-2xl font-normal">Delete permanently?</h2>
                <p className="mt-3 text-sm leading-5 text-muted-foreground">
                  This Thing and its votes and comments will be gone for good.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    autoFocus
                    disabled={busyId !== null}
                    onClick={() => setConfirmId(null)}
                    className="rounded-full border border-border px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void onDelete(confirmId)}
                    className="inline-flex items-center gap-2 rounded-full bg-destructive px-4 py-2.5 text-sm text-destructive-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" /> {busyId ? "Deleting…" : "Delete"}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )}
      </AppShell>
    </OnboardingGate>
  );
}
