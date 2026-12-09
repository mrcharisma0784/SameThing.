import { FileText, Hash, ThumbsDown, ThumbsUp, User, X } from "lucide-react";
import { useInterests, type InterestItem, type InterestKind } from "@/hooks/use-interests";

const TYPE_LABEL = { thing: "Thing", quote: "Quote", account: "Account", topic: "Topic" } as const;
const TYPE_ICON = { thing: FileText, quote: FileText, account: User, topic: Hash } as const;

function Group({
  kind,
  items,
  onSwitch,
  onRemove,
}: {
  kind: InterestKind;
  items: InterestItem[];
  onSwitch: (item: InterestItem) => void;
  onRemove: (item: InterestItem) => void;
}) {
  const positive = kind === "interested";
  return (
    <div className="mt-4 border-t border-border pt-3">
      <p className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
        {positive ? <ThumbsUp className="h-3.5 w-3.5" /> : <ThumbsDown className="h-3.5 w-3.5" />}
        {positive ? "Interested" : "Not interested"} · {items.length}
      </p>
      {items.length === 0 ? (
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          {positive
            ? "Nothing here yet. Use “Interested” in a feed post's menu."
            : "Nothing here yet. Use “Not interested” in a feed post's menu."}
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          {items.map((item) => {
            const Icon = TYPE_ICON[item.target_type];
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-background px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="truncate text-sm text-foreground">
                      {item.target_type === "thing" || item.target_type === "quote"
                        ? `“${item.label || "Post no longer available"}”`
                        : item.label || "Unavailable"}
                    </p>
                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                      {TYPE_LABEL[item.target_type]}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSwitch(item)}
                    className="rounded-full border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-accent hover:text-foreground"
                  >
                    {positive ? "Not interested" : "Interested"}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${item.label || "preference"}`}
                    onClick={() => onRemove(item)}
                    className="rounded-full p-1.5 text-muted-foreground transition-colors hover:text-destructive"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Account settings: everything marked Interested / Not interested, each one adjustable. */
export function InterestsSection() {
  const { items, isLoading, remove, switchKind } = useInterests();
  const interested = items.filter((item) => item.kind === "interested");
  const notInterested = items.filter((item) => item.kind === "not_interested");
  return (
    <section className="mt-4 rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-background text-muted-foreground">
          <ThumbsUp className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm text-foreground">Feed interests</p>
          <p className="text-xs leading-5 text-muted-foreground">
            What you told us you do or don't want in your feed. Switch or remove any of them.
          </p>
        </div>
      </div>
      {isLoading ? (
        <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">Loading…</p>
      ) : (
        <>
          <Group
            kind="interested"
            items={interested}
            onSwitch={(item) => void switchKind(item)}
            onRemove={(item) => void remove(item)}
          />
          <Group
            kind="not_interested"
            items={notInterested}
            onSwitch={(item) => void switchKind(item)}
            onRemove={(item) => void remove(item)}
          />
        </>
      )}
    </section>
  );
}
