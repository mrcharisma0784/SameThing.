import { Check, ChevronLeft, FileText, Hash, User } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useInterests, type InterestKind, type InterestTargetInput } from "@/hooks/use-interests";

type PostInfo = {
  type: "thing" | "quote";
  id: string;
  /** Raw author id; only used when the post is not anonymous. */
  userId?: string | null;
  isAnonymous?: boolean;
  username?: string | null;
  tags?: string[];
};

/** What the person can be (un)interested in, for one post. */
export function interestTargetsFor(post: PostInfo): Array<InterestTargetInput & { title: string }> {
  const via = { type: post.type, id: post.id } as const;
  const targets: Array<InterestTargetInput & { title: string }> = [
    {
      type: post.type,
      id: post.id,
      label: post.type === "thing" ? "This Thing" : "This Quote",
      title: post.type === "thing" ? "This Thing" : "This Quote",
    },
  ];
  // Anonymous posts never offer the account, so choosing it can't reveal who wrote them.
  if (!post.isAnonymous && post.userId && post.username) {
    targets.push({
      type: "account",
      id: post.userId,
      label: `@${post.username}`,
      title: `@${post.username}`,
      via,
    });
  }
  if (post.type === "thing") {
    for (const tag of post.tags ?? []) {
      targets.push({ type: "topic", id: tag, label: `#${tag}`, title: `#${tag}`, via });
    }
  }
  return targets;
}

const ICONS = { thing: FileText, quote: FileText, account: User, topic: Hash } as const;
const SUBTITLES = {
  thing: "Just this post",
  quote: "Just this post",
  account: "Everything from this account",
  topic: "Everything about this topic",
} as const;

/**
 * Second step of the card menu: asks what the preference is about (the post, the account or
 * a topic). Rows that already carry this choice show a check and remove it when tapped.
 */
export function InterestPicker({
  kind,
  post,
  onBack,
  onDone,
}: {
  kind: InterestKind;
  post: PostInfo;
  onBack: () => void;
  onDone: () => void;
}) {
  const { find, set, remove } = useInterests();
  const targets = interestTargetsFor(post);
  const negative = kind === "not_interested";

  const choose = async (target: InterestTargetInput) => {
    const existing = find(target.type, target.id);
    onDone();
    if (existing && existing.kind === kind) {
      await remove(existing);
      return;
    }
    await set(kind, target);
  };

  return (
    <div data-interest-picker>
      <button
        type="button"
        onClick={onBack}
        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[10px] uppercase tracking-widest text-muted-foreground hover:bg-secondary"
      >
        <ChevronLeft className="h-3.5 w-3.5" />
        {negative ? "Not interested in…" : "Interested in…"}
      </button>
      {targets.map((target) => {
        const Icon = ICONS[target.type];
        const existing = find(target.type, target.id);
        const active = existing?.kind === kind;
        const opposite = Boolean(existing && existing.kind !== kind);
        return (
          <button
            key={`${target.type}:${target.id}`}
            type="button"
            onClick={() => void choose(target).catch(() => toast.error("Something went wrong."))}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-foreground hover:bg-secondary"
          >
            <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{target.title}</span>
              <span
                className={cn(
                  "block text-[11px] leading-4",
                  opposite ? "text-accent" : "text-muted-foreground",
                )}
              >
                {active
                  ? "Selected · tap to undo"
                  : opposite
                    ? `Currently ${negative ? "interested" : "not interested"} · tap to switch`
                    : SUBTITLES[target.type]}
              </span>
            </span>
            {active && <Check className="h-4 w-4 shrink-0 text-accent" />}
          </button>
        );
      })}
    </div>
  );
}
