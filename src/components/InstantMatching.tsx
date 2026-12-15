import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ProfileGlyph } from "@/components/ProfileGlyph";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { useShaking } from "@/hooks/use-instant-matching";
import { pingInstantMatch } from "@/lib/api/instant-match.functions";
import { pulseHaptic } from "@/lib/haptics";
import { useInstantMatchPrefs } from "@/lib/instant-match-prefs";

type Match = { username: string; emoji: string; avatar_url: string | null; bio: string | null };
type MotionPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

/** Listens for shakes anywhere on the site while signed in and switched on. */
export function InstantMatching() {
  const { user } = useAuth();
  const { enabled, gender, minAge, maxAge } = useInstantMatchPrefs(user?.id);
  const ping = useServerFn(pingInstantMatch);
  const [match, setMatch] = useState<Match | null>(null);
  const active = Boolean(user) && enabled;
  const shaking = useShaking(active && !match);

  useEffect(() => {
    if (!active) setMatch(null);
  }, [active, user?.id]);

  // iOS hands out motion data only after a tap, so ask again on the first tap after a reload.
  useEffect(() => {
    if (!active) return;
    const motion = window.DeviceMotionEvent as unknown as MotionPermission | undefined;
    if (!motion?.requestPermission) return;
    const ask = () => void motion.requestPermission?.().catch(() => {});
    window.addEventListener("click", ask, { once: true, capture: true });
    return () => window.removeEventListener("click", ask, { capture: true });
  }, [active]);

  useEffect(() => {
    if (!shaking) return;
    let stopped = false;
    let busy = false;
    let limited = false;
    let timer = 0;
    let fresh = true;
    pulseHaptic(80);
    toast.loading("Looking for a match…", { id: "instant-match" });
    const search = async () => {
      if (busy) return;
      busy = true;
      try {
        const result = await ping({ data: { fresh, gender, minAge, maxAge } });
        fresh = false;
        if (stopped) return;
        if (result.error) toast.error(result.error, { id: "instant-match" });
        if ("limit" in result && result.limit) {
          stopped = true;
          limited = true;
          window.clearInterval(timer);
        }
        if (result.match) {
          stopped = true;
          toast.dismiss("instant-match");
          pulseHaptic(200);
          setMatch(result.match as Match);
        }
      } catch {
        // Offline or a dropped request: the next tick tries again.
      } finally {
        busy = false;
      }
    };
    void search();
    timer = window.setInterval(() => void search(), 1000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      if (!limited) toast.dismiss("instant-match");
    };
  }, [shaking, ping, gender, minAge, maxAge]);

  return (
    <Dialog open={Boolean(match)} onOpenChange={(open) => !open && setMatch(null)}>
      <DialogContent className="max-w-sm rounded-2xl text-center">
        <DialogTitle>It’s a match</DialogTitle>
        {match && (
          <>
            <ProfileGlyph
              value={match.emoji}
              photoUrl={match.avatar_url}
              className="mx-auto text-5xl"
              photoClassName="mx-auto h-24 w-24"
            />
            <p className="text-lg text-foreground">@{match.username}</p>
            <DialogDescription>{match.bio || "No bio yet."}</DialogDescription>
            <Button asChild className="rounded-full">
              <Link
                to="/u/$username"
                params={{ username: match.username }}
                onClick={() => setMatch(null)}
              >
                Go to profile
              </Link>
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
