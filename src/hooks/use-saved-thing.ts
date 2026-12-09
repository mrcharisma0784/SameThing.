import { useCallback, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { getMySavedIds, saveThing, unsaveThing } from "@/lib/api/saved.functions";

/** Bookmark state for one Thing, backed by a single cached list of saved ids. */
export function useSavedThing(thingId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fetchIds = useServerFn(getMySavedIds);
  const save = useServerFn(saveThing);
  const unsave = useServerFn(unsaveThing);
  const [busy, setBusy] = useState(false);
  const key = ["saved-ids", user?.id] as const;

  const { data } = useQuery({
    queryKey: key,
    queryFn: async () => (await fetchIds()).ids,
    enabled: Boolean(user),
    staleTime: 60_000,
  });
  const saved = Boolean(data?.includes(thingId));

  const toggle = useCallback(async () => {
    if (!user || busy) return;
    const next = !saved;
    const previous = queryClient.getQueryData<string[]>(key) ?? [];
    setBusy(true);
    queryClient.setQueryData<string[]>(
      key,
      next
        ? [thingId, ...previous.filter((id) => id !== thingId)]
        : previous.filter((id) => id !== thingId),
    );
    try {
      const result = next
        ? await save({ data: { thing_id: thingId } })
        : await unsave({ data: { thing_id: thingId } });
      if (result.error) {
        queryClient.setQueryData(key, previous);
        toast.error(result.error);
        return;
      }
      toast.success(next ? "Added to MyFavorites." : "Removed from MyFavorites.");
      void queryClient.invalidateQueries({ queryKey: ["saved-things"] });
    } catch {
      queryClient.setQueryData(key, previous);
      toast.error("Could not update MyFavorites.");
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is derived from user id
  }, [user, busy, saved, thingId, queryClient, save, unsave]);

  return { saved, busy, toggle };
}
