import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import {
  getMyInterests,
  removeInterest,
  setInterest,
  switchInterest,
} from "@/lib/api/interests.functions";

export type InterestKind = "interested" | "not_interested";
export type InterestTargetType = "thing" | "quote" | "account" | "topic";

export type InterestItem = {
  id: string;
  kind: InterestKind;
  target_type: InterestTargetType;
  target_id: string;
  label: string;
  emoji?: string | null;
  created_at: string;
};

export type InterestTargetInput = {
  type: InterestTargetType;
  id: string;
  label: string;
  /** The post the choice is made from (needed for accounts and topics). */
  via?: { type: "thing" | "quote"; id: string };
};

type HideCandidate = {
  id: string;
  user_id?: string | null;
  is_anonymous?: boolean;
  tags?: string[];
};

const normalizeTopic = (tag: string) => tag.trim().toLowerCase();

/**
 * The viewer's "Interested" / "Not interested" choices, backed by one cached list.
 * Changes apply optimistically so feed cards disappear the moment they are chosen.
 */
export function useInterests() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fetchFn = useServerFn(getMyInterests);
  const setFn = useServerFn(setInterest);
  const removeFn = useServerFn(removeInterest);
  const switchFn = useServerFn(switchInterest);
  const key = useMemo(() => ["interests", user?.id] as const, [user?.id]);

  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => (await fetchFn()).items as InterestItem[],
    enabled: Boolean(user),
    staleTime: 60_000,
  });
  const items = useMemo(() => data ?? [], [data]);

  const hidden = useMemo(() => {
    const things = new Set<string>();
    const quotes = new Set<string>();
    const accounts = new Set<string>();
    const topics = new Set<string>();
    for (const item of items) {
      if (item.kind !== "not_interested") continue;
      if (item.target_type === "thing") things.add(item.target_id);
      else if (item.target_type === "quote") quotes.add(item.target_id);
      else if (item.target_type === "account") accounts.add(item.target_id);
      else topics.add(normalizeTopic(item.target_id));
    }
    return { things, quotes, accounts, topics };
  }, [items]);

  const find = useCallback(
    (type: InterestTargetType, id: string) => {
      const target = type === "topic" ? normalizeTopic(id) : id;
      return items.find(
        (item) =>
          item.target_type === type &&
          (type === "topic" ? normalizeTopic(item.target_id) : item.target_id) === target,
      );
    },
    [items],
  );

  // Feed lists refetch the next time they are shown; they are not reloaded under the reader.
  const markFeedsStale = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["feed"], refetchType: "none" });
    void queryClient.invalidateQueries({ queryKey: ["quotes", "today"], refetchType: "none" });
  }, [queryClient]);

  const remove = useCallback(
    async (item: InterestItem, options: { silent?: boolean } = {}) => {
      const previous = queryClient.getQueryData<InterestItem[]>(key) ?? [];
      queryClient.setQueryData<InterestItem[]>(
        key,
        previous.filter((entry) => entry.id !== item.id),
      );
      try {
        const result = await removeFn({ data: { id: item.id } });
        if (result.error) {
          queryClient.setQueryData(key, previous);
          toast.error(result.error);
          return false;
        }
        if (!options.silent) toast.success("Preference removed.");
        markFeedsStale();
        return true;
      } catch {
        queryClient.setQueryData(key, previous);
        toast.error("Could not remove this preference.");
        return false;
      }
    },
    [key, markFeedsStale, queryClient, removeFn],
  );

  const set = useCallback(
    async (kind: InterestKind, target: InterestTargetInput) => {
      if (!user) return false;
      const previous = queryClient.getQueryData<InterestItem[]>(key) ?? [];
      const optimistic: InterestItem = {
        id: `pending:${target.type}:${target.id}`,
        kind,
        target_type: target.type,
        target_id: target.type === "topic" ? normalizeTopic(target.id) : target.id,
        label: target.label,
        created_at: new Date().toISOString(),
      };
      queryClient.setQueryData<InterestItem[]>(key, [
        optimistic,
        ...previous.filter(
          (entry) =>
            !(
              entry.target_type === optimistic.target_type &&
              entry.target_id === optimistic.target_id
            ),
        ),
      ]);
      try {
        const result = await setFn({
          data: { kind, target_type: target.type, target_id: target.id, via: target.via },
        });
        if (result.error || !result.item) {
          queryClient.setQueryData(key, previous);
          toast.error(result.error ?? "Could not save your preference.");
          return false;
        }
        const saved = result.item as InterestItem;
        queryClient.setQueryData<InterestItem[]>(key, (current) =>
          (current ?? []).map((entry) =>
            entry.id === optimistic.id ? { ...optimistic, ...saved } : entry,
          ),
        );
        markFeedsStale();
        toast.success(confirmation(kind, target), {
          duration: 7000,
          action: {
            label: "Undo",
            onClick: () => {
              const latest = queryClient
                .getQueryData<InterestItem[]>(key)
                ?.find((entry) => entry.id === saved.id);
              if (latest) void remove(latest, { silent: true });
            },
          },
        });
        return true;
      } catch {
        queryClient.setQueryData(key, previous);
        toast.error("Could not save your preference.");
        return false;
      }
    },
    [key, markFeedsStale, queryClient, remove, setFn, user],
  );

  const switchKind = useCallback(
    async (item: InterestItem) => {
      const previous = queryClient.getQueryData<InterestItem[]>(key) ?? [];
      const nextKind: InterestKind = item.kind === "interested" ? "not_interested" : "interested";
      queryClient.setQueryData<InterestItem[]>(
        key,
        previous.map((entry) => (entry.id === item.id ? { ...entry, kind: nextKind } : entry)),
      );
      try {
        const result = await switchFn({ data: { id: item.id } });
        if (result.error) {
          queryClient.setQueryData(key, previous);
          toast.error(result.error);
          return false;
        }
        markFeedsStale();
        return true;
      } catch {
        queryClient.setQueryData(key, previous);
        toast.error("Could not update this preference.");
        return false;
      }
    },
    [key, markFeedsStale, queryClient, switchFn],
  );

  /** True when a feed post, its public author or one of its topics is marked "Not interested". */
  const isThingHidden = useCallback(
    (thing: HideCandidate, options: { postOnly?: boolean } = {}) => {
      if (hidden.things.has(thing.id)) return true;
      if (options.postOnly) return false;
      if (!thing.is_anonymous && thing.user_id && hidden.accounts.has(thing.user_id)) return true;
      return (thing.tags ?? []).some((tag) => hidden.topics.has(normalizeTopic(tag)));
    },
    [hidden],
  );

  const isQuoteHidden = useCallback(
    (quote: HideCandidate) => {
      if (hidden.quotes.has(quote.id)) return true;
      return Boolean(!quote.is_anonymous && quote.user_id && hidden.accounts.has(quote.user_id));
    },
    [hidden],
  );

  return { items, isLoading, find, set, remove, switchKind, isThingHidden, isQuoteHidden };
}

function confirmation(kind: InterestKind, target: InterestTargetInput) {
  const what =
    target.type === "account"
      ? target.label
      : target.type === "topic"
        ? `${target.label} Things`
        : target.type === "quote"
          ? "this Quote"
          : "this Thing";
  return kind === "not_interested"
    ? target.type === "thing" || target.type === "quote"
      ? "Got it. You won't see this again."
      : `Got it. You'll see less of ${what}.`
    : target.type === "thing" || target.type === "quote"
      ? "Noted. You'll see more like this."
      : `Noted. You'll see more of ${what}.`;
}
