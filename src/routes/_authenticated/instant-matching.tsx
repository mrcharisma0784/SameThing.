import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Vibrate } from "lucide-react";
import { AgeRangeSlider } from "@/components/AgeRangeSlider";
import { AppShell } from "@/components/AppShell";
import { OnboardingGate } from "@/components/OnboardingGate";
import { SettingsBackLink } from "@/components/SettingsBackLink";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
import { getInstantMatchGroup } from "@/lib/api/instant-match.functions";
import {
  setInstantMatchPrefs,
  useInstantMatchPrefs,
  type InstantMatchPrefs,
} from "@/lib/instant-match-prefs";

export const Route = createFileRoute("/_authenticated/instant-matching")({
  head: () => ({ meta: [{ title: "Instant matching · SameThing." }] }),
  component: InstantMatchingPage,
});

type MotionPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

const GENDER_OPTIONS = [
  ["Anyone", null],
  ["Man", "man"],
  ["Woman", "woman"],
] as const;

function InstantMatchingPage() {
  const { user } = useAuth();
  const prefs = useInstantMatchPrefs(user?.id);
  const [error, setError] = useState<string | null>(null);
  const fetchGroup = useServerFn(getInstantMatchGroup);
  const { data: group } = useQuery({
    queryKey: ["instant-match-group", user?.id],
    queryFn: () => fetchGroup(),
    enabled: Boolean(user),
  });

  // Drop limits saved outside this account's age group, so they cannot block every match.
  useEffect(() => {
    if (!user || typeof group?.adult !== "boolean") return;
    const inRange = (age: number | null) => age === null || (group.adult ? age >= 18 : age <= 17);
    if (inRange(prefs.minAge) && inRange(prefs.maxAge)) return;
    setInstantMatchPrefs(user.id, { ...prefs, minAge: null, maxAge: null });
  }, [user, group, prefs]);

  const save = (patch: Partial<InstantMatchPrefs>) => {
    if (user) setInstantMatchPrefs(user.id, { ...prefs, ...patch });
  };

  const toggle = async (on: boolean) => {
    setError(null);
    const motion = window.DeviceMotionEvent as unknown as MotionPermission | undefined;
    if (on && !motion) return setError("This device cannot detect shaking.");
    if (on && motion?.requestPermission) {
      const answer = await motion.requestPermission().catch(() => "denied" as const);
      if (answer !== "granted") return setError("Motion access was not allowed.");
    }
    save({ enabled: on });
  };

  return (
    <OnboardingGate>
      <AppShell>
        <div className="mx-auto max-w-2xl">
          <SettingsBackLink />
          <h1 className="mt-3 font-serif text-4xl italic">
            Instant matching<span className="dot">.</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Shake your phone anywhere on SameThing. to meet someone shaking at the same moment.
          </p>

          <label className="mt-6 flex cursor-pointer items-center gap-4 rounded-2xl border border-border bg-card p-4">
            <Vibrate className="h-5 w-5 shrink-0 text-accent" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-foreground">Instant matching</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Your match will see your username, photo and bio.
              </span>
            </span>
            <Switch checked={prefs.enabled} onCheckedChange={(on) => void toggle(on)} />
          </label>
          {error && <p className="mt-2 text-sm text-destructive">{error}</p>}

          <section className="mt-3 space-y-3 rounded-2xl border border-border bg-card p-4">
            <div>
              <span className="text-sm text-foreground">Gender</span>
              <div role="radiogroup" aria-label="Gender" className="mt-2 grid grid-cols-3 gap-2">
                {GENDER_OPTIONS.map(([label, value]) => (
                  <button
                    key={label}
                    type="button"
                    role="radio"
                    aria-checked={prefs.gender === value}
                    onClick={() => save({ gender: value })}
                    className={`h-10 rounded-full border text-sm transition-colors ${
                      prefs.gender === value
                        ? "border-accent bg-accent/15 text-accent"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {typeof group?.adult === "boolean" && (
              <AgeRangeSlider
                adult={group.adult}
                minAge={prefs.minAge}
                maxAge={prefs.maxAge}
                onChange={(minAge, maxAge) => save({ minAge, maxAge })}
              />
            )}
            <p className="text-xs text-muted-foreground">
              Filters apply both ways. Under-18s are only matched with under-18s.
            </p>
          </section>
        </div>
      </AppShell>
    </OnboardingGate>
  );
}
