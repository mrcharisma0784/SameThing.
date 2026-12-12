import { createFileRoute, Link } from "@tanstack/react-router";
import { SettingsBackLink } from "@/components/SettingsBackLink";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, GripVertical, Lock, Monitor, Moon, Plus, Sun, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { OnboardingGate } from "@/components/OnboardingGate";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
import { addCustomTag, updateMyProfile } from "@/lib/api/me.functions";
import { DEFAULT_THEME, THEMES, isLightTheme } from "@/lib/themes";
import { useAppearance } from "@/hooks/use-appearance";
import { writeColorMode, writeContrastPref, type ColorMode } from "@/lib/appearance";
import { TAGS } from "@/lib/thing-helpers";
import { effectivePlan } from "@/lib/premium";
import { toast } from "sonner";
import { areHapticsEnabled, setHapticsEnabled } from "@/lib/haptics";
import { useFeedDensity } from "@/hooks/use-feed-density";
import type { FeedDensity } from "@/lib/feed-density";

export const Route = createFileRoute("/_authenticated/appearance")({
  head: () => ({
    meta: [
      { title: "Appearance · SameThing." },
      { name: "description", content: "Choose your SameThing. theme and feed filters." },
    ],
  }),
  component: AppearancePage,
});

function AppearancePage() {
  const { profile, refreshProfile } = useAuth();
  const updateFn = useServerFn(updateMyProfile);
  const addTagFn = useServerFn(addCustomTag);
  const [hapticsEnabled, setHapticsEnabledState] = useState(true);
  const isPremium = effectivePlan(profile) === "premium";
  const theme = profile?.theme ?? DEFAULT_THEME;
  const appearance = useAppearance();
  // Never chosen yet: the palette decides, so show the matching button as selected.
  const shownMode: ColorMode = appearance.mode ?? (isLightTheme(theme) ? "light" : "dark");
  const allTags = useMemo(() => [...TAGS, ...(profile?.custom_tags ?? [])], [profile?.custom_tags]);
  const savedTags = useMemo(
    () => (profile?.feed_tags?.length ? profile.feed_tags : allTags),
    [allTags, profile?.feed_tags],
  );
  const [draftTags, setDraftTags] = useState<string[]>(savedTags);
  const [savingTags, setSavingTags] = useState(false);
  const [tagSearch, setTagSearch] = useState("");
  useEffect(() => setHapticsEnabledState(areHapticsEnabled()), []);
  useEffect(() => setDraftTags(savedTags), [savedTags]);
  const inactiveTags = allTags.filter((tag) => !draftTags.includes(tag));
  const matchingTags = inactiveTags.filter((tag) =>
    tag.toLowerCase().includes(tagSearch.trim().toLowerCase()),
  );

  const saveTags = async (next: string[]) => {
    const previousTags = draftTags;
    setDraftTags(next);
    setSavingTags(true);
    try {
      const result = await updateFn({ data: { feed_tags: next } });
      if (result.error) {
        setDraftTags(previousTags);
        toast.error(result.error);
        return;
      }
      await refreshProfile();
    } catch {
      setDraftTags(previousTags);
      toast.error("Couldn't save feed filter pills. Please try again.");
    } finally {
      setSavingTags(false);
    }
  };

  // Drag-to-reorder for feed filter pills (pointer events: mouse + touch).
  const listRef = useRef<HTMLDivElement>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [dragTarget, setDragTarget] = useState(0);
  const [dragShift, setDragShift] = useState(0);
  const dragRef = useRef<{ from: number; to: number; startY: number; rects: DOMRect[] } | null>(
    null,
  );
  const startDrag = (event: React.PointerEvent<HTMLButtonElement>, index: number) => {
    if (savingTags) return;
    const rows = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>("[data-pill-row]") ?? [],
    );
    dragRef.current = {
      from: index,
      to: index,
      startY: event.clientY,
      rects: rows.map((row) => row.getBoundingClientRect()),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragIndex(index);
    setDragTarget(index);
    setDragShift((rows[index]?.getBoundingClientRect().height ?? 0) + 6);
    setDragOffset(0);
  };
  const moveDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const delta = event.clientY - drag.startY;
    setDragOffset(delta);
    const origin = drag.rects[drag.from];
    const centerY = origin.top + origin.height / 2 + delta;
    let target = drag.from;
    drag.rects.forEach((rect, i) => {
      if (centerY > rect.top && centerY < rect.bottom) target = i;
    });
    if (centerY < drag.rects[0].top) target = 0;
    if (centerY > drag.rects[drag.rects.length - 1].bottom) target = drag.rects.length - 1;
    drag.to = target;
    setDragTarget(target);
  };
  // While dragging, the rows between the old and new slot slide out of the way.
  const rowShift = (i: number) => {
    if (dragIndex === null) return 0;
    if (dragIndex < dragTarget && i > dragIndex && i <= dragTarget) return -dragShift;
    if (dragIndex > dragTarget && i >= dragTarget && i < dragIndex) return dragShift;
    return 0;
  };
  const endDrag = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragIndex(null);
    setDragOffset(0);
    if (!drag || drag.from === drag.to) return;
    const next = [...draftTags];
    const [moved] = next.splice(drag.from, 1);
    next.splice(drag.to, 0, moved);
    void saveTags(next);
  };
  const cancelDrag = () => {
    dragRef.current = null;
    setDragIndex(null);
    setDragOffset(0);
  };

  const addMatchingTag = async () => {
    if (draftTags.length >= 20) {
      toast.error("You can add up to 20 feed filter tags.");
      return;
    }
    const typedTag = tagSearch.trim().toLowerCase();
    if (!typedTag) {
      const tag = matchingTags[0];
      if (tag) {
        setTagSearch("");
        void saveTags([...draftTags, tag]);
        return;
      }
      toast.error("Type a tag to add it.");
      return;
    }
    if (typedTag.length > 24 || !/^[a-z0-9 _-]+$/.test(typedTag)) {
      toast.error("Use up to 24 letters, numbers, spaces, dashes, or underscores.");
      return;
    }
    const existingTag = allTags.find((tag) => tag.toLowerCase() === typedTag);
    if (draftTags.some((tag) => tag.toLowerCase() === typedTag)) {
      toast.error("That feed filter is already added.");
      return;
    }
    if (existingTag) {
      setTagSearch("");
      await saveTags([...draftTags, existingTag]);
      return;
    }
    setSavingTags(true);
    try {
      const result = await addTagFn({ data: { tag: typedTag } });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      if (result.cost) toast.success(`Custom tag created · −${result.cost} credits.`);
      setTagSearch("");
      await saveTags([...draftTags, typedTag]);
    } catch {
      toast.error("Couldn't add that tag. Please try again.");
    } finally {
      setSavingTags(false);
    }
  };

  const chooseTheme = async (key: string, premium: boolean) => {
    if (premium && !isPremium) {
      toast.error("That theme is PremiumThing. only.");
      return;
    }
    const result = await updateFn({ data: { theme: key } });
    if (result.error) {
      toast.error(result.error);
      return;
    }
    await refreshProfile();
    const paletteIsLight = isLightTheme(key);
    if (appearance.mode === "light" || appearance.mode === "dark") {
      if ((appearance.mode === "light") !== paletteIsLight) {
        // An explicit Light/Dark choice would hide this palette, so follow the palette.
        writeColorMode(paletteIsLight ? "light" : "dark");
        toast.success(`Theme applied. Mode switched to ${paletteIsLight ? "Light" : "Dark"}.`);
        return;
      }
    } else if (appearance.mode === "system" && paletteIsLight === appearance.systemDark) {
      toast.success(
        `Theme saved. It shows when your device is in ${paletteIsLight ? "light" : "dark"} mode.`,
      );
      return;
    }
    toast.success("Theme applied.");
  };

  return (
    <OnboardingGate>
      <AppShell>
        <SettingsBackLink />
        <h1 className="brand-mark text-3xl text-foreground">
          Appearance<span className="dot">.</span>
        </h1>
        <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
          how SameThing. looks & what your feed shows
        </p>

        <section className="mt-5 rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label
                htmlFor="haptics-toggle"
                className="text-xs uppercase tracking-widest text-muted-foreground"
              >
                Haptic feedback
              </Label>
              <p className="mt-1 text-xs text-muted-foreground">
                Gentle taps for typing animations, selections, and controls.
              </p>
            </div>
            <Switch
              id="haptics-toggle"
              checked={hapticsEnabled}
              onCheckedChange={(enabled) => {
                setHapticsEnabledState(enabled);
                setHapticsEnabled(enabled);
              }}
              aria-label="Haptic feedback"
            />
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Saved in this browser. Vibration depends on browser and device support.
          </p>
        </section>

        <section className="mt-5 rounded-2xl border border-border bg-card p-5">
          <Label className="text-xs uppercase tracking-widest text-muted-foreground">Mode</Label>
          <p className="mt-1 text-xs text-muted-foreground">
            Light, dark, or match your device. Saved on this device.
          </p>
          <div role="radiogroup" aria-label="Color mode" className="mt-3 grid grid-cols-3 gap-2">
            {(
              [
                { key: "light", label: "Light", Icon: Sun },
                { key: "dark", label: "Dark", Icon: Moon },
                { key: "system", label: "System", Icon: Monitor },
              ] as const
            ).map(({ key, label, Icon }) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={shownMode === key}
                onClick={() => writeColorMode(key)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border px-3 py-3 text-xs transition-colors ${shownMode === key ? "border-accent bg-accent/10 text-foreground" : "border-border text-muted-foreground hover:bg-secondary/40"}`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
          {shownMode === "system" && (
            <p className="mt-2 text-[11px] text-muted-foreground">
              Your device is currently in {appearance.systemDark ? "dark" : "light"} mode.
            </p>
          )}
        </section>

        <section className="mt-5 rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label
                htmlFor="contrast-toggle"
                className="text-xs uppercase tracking-widest text-muted-foreground"
              >
                High contrast
              </Label>
              <p className="mt-1 text-xs text-muted-foreground">
                Stronger text, borders and focus outlines. Works with light and dark.
              </p>
            </div>
            <Switch
              id="contrast-toggle"
              checked={appearance.resolved.highContrast}
              onCheckedChange={(enabled) => writeContrastPref(enabled ? "on" : "off")}
              aria-label="High contrast"
            />
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {appearance.contrast === "system" ? (
              "Following your device's contrast setting until you change it."
            ) : (
              <>
                Saved on this device.{" "}
                <button
                  type="button"
                  onClick={() => writeContrastPref("system")}
                  className="text-accent underline-offset-2 hover:underline"
                >
                  Use device setting
                </button>
              </>
            )}
          </p>
        </section>

        <FeedDensitySection />

        <section className="mt-5 rounded-2xl border border-border bg-card p-5">
          <Label className="text-xs uppercase tracking-widest text-muted-foreground">Theme</Label>
          <p className="mt-1 text-xs text-muted-foreground">
            Your palette, on every device. It shows when it matches Mode above; otherwise Ember. or
            Daylight. is used.
          </p>
          <div className="mt-3 space-y-2">
            {THEMES.map((item) => {
              const locked = item.premium && !isPremium;
              const selected = theme === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => chooseTheme(item.key, item.premium)}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${selected ? "border-accent bg-accent/10" : "border-border hover:bg-secondary/40"}`}
                >
                  <span className="flex shrink-0 gap-1">
                    {item.swatch.map((color) => (
                      <span
                        key={color}
                        className="h-6 w-3 rounded-sm border border-border"
                        style={{ background: color }}
                      />
                    ))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="brand-mark text-base text-foreground">{item.name}</span>
                      <span className="rounded-full border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">
                        {isLightTheme(item.key) ? "Light" : "Dark"}
                      </span>
                      {item.premium && !isPremium && (
                        <span className="rounded-full bg-[color:var(--rare)]/15 px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-[color:var(--rare)]">
                          ✦ Premium
                        </span>
                      )}
                    </span>
                    <span className="block text-xs text-muted-foreground">{item.hint}</span>
                  </span>
                  {locked && <Lock className="h-3.5 w-3.5 shrink-0 text-[color:var(--rare)]" />}
                </button>
              );
            })}
          </div>
          {!isPremium && (
            <Link
              to="/premium"
              className="mt-3 block text-center text-xs text-accent underline-offset-2 hover:underline"
            >
              Unlock themes with PremiumThing.
            </Link>
          )}
        </section>

        <section className="mt-5 rounded-2xl border border-border bg-card p-5">
          <Label className="text-xs uppercase tracking-widest text-muted-foreground">
            Feed filter pills
          </Label>
          <p className="mt-1 text-xs text-muted-foreground">What shows next to New & Trending.</p>
          <div ref={listRef} className="mt-3 space-y-1.5">
            {draftTags.map((tag, index) => (
              <div
                key={tag}
                data-pill-row
                className={`flex items-center gap-2 rounded-xl border bg-background px-3 py-2 transition-shadow ${dragIndex === index ? "relative z-10 border-accent shadow-lg" : "border-border"}`}
                style={
                  dragIndex === index
                    ? { transform: `translateY(${dragOffset}px)`, transition: "box-shadow 150ms" }
                    : {
                        transform: `translateY(${rowShift(index)}px)`,
                        transition: dragIndex === null ? undefined : "transform 150ms ease",
                      }
                }
              >
                <button
                  type="button"
                  aria-label={`Drag to reorder ${tag}`}
                  disabled={savingTags}
                  onPointerDown={(event) => startDrag(event, index)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={cancelDrag}
                  className="-ml-1 cursor-grab touch-none text-muted-foreground hover:text-foreground active:cursor-grabbing disabled:opacity-30"
                >
                  <GripVertical className="h-4 w-4" />
                </button>
                <span className="flex-1 truncate text-sm text-foreground">{tag}</span>
                <button
                  aria-label={`Remove ${tag}`}
                  onClick={() => void saveTags(draftTags.filter((value) => value !== tag))}
                  disabled={savingTags}
                  className="text-muted-foreground hover:text-destructive disabled:opacity-30"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {draftTags.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No tag pills — only New and Trending will show.
              </p>
            )}
          </div>
          <div className="mt-1 flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
            <input
              aria-label="Search available feed filter tags"
              value={tagSearch}
              onChange={(event) => setTagSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addMatchingTag();
                }
              }}
              placeholder="Type to add a tag…"
              disabled={savingTags || draftTags.length >= 20}
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
            />
            <button
              type="button"
              aria-label="Add a feed filter tag"
              aria-disabled={savingTags || draftTags.length >= 20}
              title={draftTags.length >= 20 ? "You can add up to 20 feed filter tags" : "Add a tag"}
              onClick={addMatchingTag}
              disabled={savingTags}
              className={`text-muted-foreground transition-colors hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 ${draftTags.length >= 20 ? "cursor-not-allowed opacity-40" : ""}`}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          {tagSearch.trim() && matchingTags.length > 0 && draftTags.length < 20 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {matchingTags.map((tag) => (
                <button
                  key={tag}
                  onClick={() => {
                    void saveTags([...draftTags, tag]);
                    setTagSearch("");
                  }}
                  disabled={savingTags}
                  className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-30"
                >
                  <Plus className="h-3 w-3" /> {tag}
                </button>
              ))}
            </div>
          )}
        </section>
      </AppShell>
    </OnboardingGate>
  );
}

const DENSITY_OPTIONS: Array<{ key: FeedDensity; label: string; hint: string }> = [
  { key: "standard", label: "Standard", hint: "The usual SameThing. feed." },
  { key: "comfortable", label: "Comfortable", hint: "Reading view: one Thing in focus." },
  { key: "compact", label: "Compact", hint: "List view: quick to scan." },
];

function DensityPreview({ density }: { density: FeedDensity }) {
  const line = "h-1 rounded-full bg-muted-foreground/40";
  return (
    <div
      className="flex h-14 w-16 shrink-0 flex-col justify-center gap-1 rounded-lg bg-background p-1.5"
      aria-hidden="true"
    >
      {density === "comfortable" ? (
        <div className="flex h-full flex-col items-center justify-center gap-1 rounded-md border border-border">
          <div className={`${line} w-8`} />
          <div className={`${line} w-6`} />
          <div className="mt-0.5 h-2 w-9 rounded-full bg-accent/50" />
        </div>
      ) : density === "compact" ? (
        [0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-1 border-b border-border pb-0.5">
            <div className="h-1.5 w-1.5 rounded-full bg-accent/60" />
            <div className={`${line} flex-1`} />
          </div>
        ))
      ) : (
        [0, 1].map((i) => (
          <div key={i} className="space-y-1 rounded-md border border-border p-1">
            <div className={`${line} w-full`} />
            <div className={`${line} w-2/3`} />
          </div>
        ))
      )}
    </div>
  );
}

function FeedDensitySection() {
  const { density, choose } = useFeedDensity();
  return (
    <section className="mt-5 rounded-2xl border border-border bg-card p-5">
      <Label className="text-xs uppercase tracking-widest text-muted-foreground">Feed layout</Label>
      <p className="mt-1 text-xs text-muted-foreground">
        How Things are laid out in your feed. Saved on this device and your profile.
      </p>
      <div role="radiogroup" aria-label="Feed layout" className="mt-3 space-y-2">
        {DENSITY_OPTIONS.map(({ key, label, hint }) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={density === key}
            onClick={() => {
              if (key !== "standard") {
                toast.info("Comfortable and Compact layouts are still in development.");
                return;
              }
              choose(key);
            }}
            className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${key !== "standard" ? "border-border opacity-60" : density === key ? "border-accent bg-accent/10" : "border-border hover:bg-secondary/40"}`}
          >
            <DensityPreview density={key} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-foreground">
                {label}
                {key !== "standard" && (
                  <span className="ml-2 rounded-full border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">
                    Soon
                  </span>
                )}
              </span>
              <span className="block text-xs text-muted-foreground">{hint}</span>
            </span>
            <span
              className={`h-4 w-4 shrink-0 rounded-full border ${density === key ? "border-[5px] border-accent" : "border-border"}`}
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    </section>
  );
}
