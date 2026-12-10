import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  FEED_DENSITY_EVENT,
  applyFeedDensity,
  isFeedDensity,
  readFeedDensity,
  writeFeedDensity,
  type FeedDensity,
} from "@/lib/feed-density";

export function useFeedDensity() {
  const { user } = useAuth();
  const [density, setDensity] = useState<FeedDensity>("standard");

  useEffect(() => {
    const sync = () => setDensity(readFeedDensity());
    sync();
    window.addEventListener(FEED_DENSITY_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(FEED_DENSITY_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const choose = useCallback(
    (next: FeedDensity) => {
      writeFeedDensity(next);
      if (user) {
        void supabase
          .from("profiles")
          .update({ feed_density: next } as never)
          .eq("id", user.id)
          .then(({ error }) => {
            if (error) console.warn("feed density sync failed", error.message);
          });
      }
    },
    [user],
  );

  return { density, choose };
}

/** Mounted once: applies the device choice and adopts the profile's choice after sign-in. */
export function FeedDensitySync() {
  const { profile } = useAuth();
  const saved = (profile as { feed_density?: string | null } | null)?.feed_density;

  useEffect(() => {
    applyFeedDensity(readFeedDensity());
  }, []);

  useEffect(() => {
    if (isFeedDensity(saved) && saved !== readFeedDensity()) writeFeedDensity(saved);
  }, [saved]);

  return null;
}
