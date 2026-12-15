import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getMyInteractions, removeMyVote, type ActivityKind } from "@/lib/api/activity.functions";
import { deleteComment, unlikeThing } from "@/lib/api/things.functions";
import { unsaveThing } from "@/lib/api/saved.functions";
import { relativeTime } from "@/lib/thing-helpers";

const TABS: Array<{ kind: ActivityKind; label: string; undo: string }> = [
  { kind: "like", label: "Likes", undo: "Unlike" },
  { kind: "vote", label: "Votes", undo: "Remove vote" },
  { kind: "comment", label: "Comments", undo: "Delete" },
  { kind: "save", label: "Saved", undo: "Unsave" },
];

type ActivityItem = {
  id: string;
  thingId: string;
  createdAt: string;
  title: string | null;
  detail: string | null;
};

export function ActivityHistory() {
  const qc = useQueryClient();
  const fetchItems = useServerFn(getMyInteractions);
  const unlike = useServerFn(unlikeThing);
  const unvote = useServerFn(removeMyVote);
  const uncomment = useServerFn(deleteComment);
  const unsave = useServerFn(unsaveThing);
  const [kind, setKind] = useState<ActivityKind>("like");
  const [busyId, setBusyId] = useState<string | null>(null);
  // Deleting a comment can't be reversed, so it takes a second tap.
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const tab = TABS.find((t) => t.kind === kind)!;

  const { data, isLoading, isError } = useQuery({
    queryKey: ["my-interactions", kind],
    queryFn: () => fetchItems({ data: { kind } }),
  });
  const items: ActivityItem[] = data?.items ?? [];

  const undo = async (id: string, thingId: string) => {
    if (kind === "comment" && confirmId !== id) {
      setConfirmId(id);
      return;
    }
    setBusyId(id);
    try {
      const res =
        kind === "like"
          ? await unlike({ data: { id: thingId } })
          : kind === "vote"
            ? await unvote({ data: { thing_id: thingId } })
            : kind === "comment"
              ? await uncomment({ data: { id } })
              : await unsave({ data: { thing_id: thingId } });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success("Done.");
      for (const key of ["my-interactions", "feed", "thing", "saved-ids", "saved-things"]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusyId(null);
      setConfirmId(null);
    }
  };

  return (
    <section className="mt-5 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-base text-foreground">Your interactions</h2>
      <div className="mt-3 grid grid-cols-4 gap-1 rounded-full bg-background p-1">
        {TABS.map((t) => (
          <button
            key={t.kind}
            type="button"
            aria-pressed={kind === t.kind}
            onClick={() => {
              setKind(t.kind);
              setConfirmId(null);
            }}
            className={`rounded-full py-1.5 text-xs ${kind === t.kind ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {isLoading ? (
        <p className="mt-4 text-sm text-muted-foreground">Loading…</p>
      ) : isError ? (
        <p className="mt-4 text-sm text-destructive">Could not load your activity.</p>
      ) : items.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Nothing here yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                {item.title ? (
                  <Link
                    to="/thing/$id"
                    params={{ id: item.thingId }}
                    className="line-clamp-2 text-sm text-foreground"
                  >
                    {item.title}
                  </Link>
                ) : (
                  <p className="text-sm text-muted-foreground">Thing no longer available</p>
                )}
                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                  {item.detail ? `${item.detail} · ` : ""}
                  {relativeTime(item.createdAt)}
                </p>
              </div>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void undo(item.id, item.thingId)}
                className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs text-foreground hover:border-accent/50 disabled:opacity-50"
              >
                {confirmId === item.id ? "Confirm" : tab.undo}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
