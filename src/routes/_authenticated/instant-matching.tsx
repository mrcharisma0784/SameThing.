import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Vibrate } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { OnboardingGate } from "@/components/OnboardingGate";
import { SettingsBackLink } from "@/components/SettingsBackLink";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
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

const AGES = Array.from({ length: 87 }, (_, i) => i + 13);
const SELECT = "mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm";

function InstantMatchingPage() {
  const { user } = useAuth();
  const prefs = useInstantMatchPrefs(user?.id);
  const [error, setError] = useState<string | null>(null);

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

  // Picking a bound that crosses the other one moves the other with it.
  const setMin = (value: number | null) =>
    save({
      minAge: value,
      maxAge: value && prefs.maxAge && prefs.maxAge < value ? value : prefs.maxAge,
    });
  const setMax = (value: number | null) =>
    save({
      maxAge: value,
      minAge: value && prefs.minAge && prefs.minAge > value ? value : prefs.minAge,
    });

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
            <label className="block text-sm text-foreground">
              Gender
              <select
                className={SELECT}
                value={prefs.gender ?? ""}
                onChange={(e) =>
                  save({ gender: (e.target.value || null) as InstantMatchPrefs["gender"] })
                }
              >
                <option value="">Anyone</option>
                <option value="woman">Woman</option>
                <option value="man">Man</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ["Minimum age", prefs.minAge, setMin],
                  ["Maximum age", prefs.maxAge, setMax],
                ] as const
              ).map(([label, value, onPick]) => (
                <label key={label} className="block text-sm text-foreground">
                  {label}
                  <select
                    className={SELECT}
                    value={value ?? ""}
                    onChange={(e) => onPick(e.target.value ? Number(e.target.value) : null)}
                  >
                    <option value="">Any</option>
                    {AGES.map((age) => (
                      <option key={age} value={age}>
                        {age}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Filters apply both ways. Under-18s are only matched with under-18s.
            </p>
          </section>
        </div>
      </AppShell>
    </OnboardingGate>
  );
}
