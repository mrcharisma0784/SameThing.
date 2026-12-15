import { AppSelect } from "@/components/ui/app-select";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { SettingsBackLink } from "@/components/SettingsBackLink";
import { useEffect, useState } from "react";
import { BellOff, ChevronLeft, Moon } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { AppShell } from "@/components/AppShell";
import { OnboardingGate } from "@/components/OnboardingGate";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  DEFAULT_QUIET_HOURS,
  QUIET_HOURS_PRESETS,
  deviceTimeZone,
  formatClock,
  isQuietNow,
  normalizeQuietHours,
  parseMinutes,
  quietDuration,
  type QuietHours,
} from "@/lib/quiet-hours";
import {
  getWebNotificationPermission,
  requestWebNotificationPermission,
  sendTestNotification,
  type AlertStyle,
} from "@/components/WebInboxNotifications";

export const Route = createFileRoute("/_authenticated/notif-prefs")({
  head: () => ({ meta: [{ title: "Notifications · SameThing." }] }),
  component: NotifPrefsPage,
});

type PrefKey =
  | "same"
  | "nah"
  | "comment"
  | "like"
  | "quote_activity"
  | "mention"
  | "only_one"
  | "follow"
  | "system"
  | "silent";
type Prefs = {
  same: boolean;
  nah: boolean;
  comment: boolean;
  like: boolean;
  quote_activity: boolean;
  mention: boolean;
  only_one: boolean;
  follow: boolean;
  system: boolean;
  silent: boolean;
  silent_off_at?: string | null;
  /** Daily window with no browser/app alerts; follows the device's time zone. */
  quiet_hours?: QuietHours | null;
  /** Wording of device notifications. */
  alert_style?: AlertStyle;
  /** Category choices saved when Silent mode was switched on, restored when it is switched off. */
  silent_restore?: Partial<Record<PrefKey, boolean>> | null;
};

const DEFAULTS: Prefs = {
  same: true,
  nah: true,
  comment: true,
  like: true,
  quote_activity: true,
  mention: true,
  only_one: true,
  follow: true,
  system: true,
  silent: false,
};

const ITEMS: Array<{ key: PrefKey; label: string; hint: string }> = [
  {
    key: "same",
    label: "Same votes",
    hint: "When someone relates to one of your Things.",
  },
  {
    key: "nah",
    label: "Nah votes",
    hint: "When someone votes Nah on one of your Things.",
  },
  {
    key: "like",
    label: "Likes",
    hint: "Likes on your Things.",
  },
  {
    key: "comment",
    label: "New comments & replies",
    hint: "Comments on your things and replies to yours.",
  },
  {
    key: "quote_activity",
    label: "Quote activity",
    hint: "New comments and likes on your Quotes.",
  },
  {
    key: "mention",
    label: "Mentions (@username)",
    hint: "When someone tags you in a thing or comment.",
  },
  { key: "only_one", label: "“You're the only one”", hint: "When your thing becomes rare." },
  {
    key: "follow",
    label: "People you watch",
    hint: "When someone you keep an eye on drops something new.",
  },
  {
    key: "system",
    label: "System messages",
    hint: "Warnings, replies from support, announcements. Always on.",
  },
];

const CATEGORY_KEYS: PrefKey[] = [
  "same",
  "nah",
  "comment",
  "like",
  "quote_activity",
  "mention",
  "only_one",
  "follow",
];

const RETENTION_OPTIONS = [
  { hours: 24, label: "24h" },
  { hours: 168, label: "7d" },
  { hours: 360, label: "15d" },
  { hours: 720, label: "30d" },
] as const;

function NotifPrefsPage() {
  const queryClient = useQueryClient();
  const { profile, refreshProfile } = useAuth();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [retentionHours, setRetentionHours] = useState(720);
  const [saving, setSaving] = useState(false);
  const [webPermission, setWebPermission] = useState<NotificationPermission | "unsupported">(
    "unsupported",
  );

  useEffect(() => {
    const refreshPermission = () => setWebPermission(getWebNotificationPermission());
    refreshPermission();
    window.addEventListener("focus", refreshPermission);
    document.addEventListener("visibilitychange", refreshPermission);
    return () => {
      window.removeEventListener("focus", refreshPermission);
      document.removeEventListener("visibilitychange", refreshPermission);
    };
  }, []);

  useEffect(() => {
    const p = profile as {
      notification_prefs?: Partial<Prefs>;
      notification_retention_hours?: number;
    } | null;
    if (p) {
      setPrefs({ ...DEFAULTS, ...(p.notification_prefs ?? {}) });
      if ([24, 168, 360, 720].includes(Number(p.notification_retention_hours))) {
        setRetentionHours(Number(p.notification_retention_hours));
      }
    }
  }, [profile]);

  const save = async (nextPrefs: Prefs, nextRetentionHours: number) => {
    if (!profile) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        notification_prefs: nextPrefs,
        notification_retention_hours: nextRetentionHours,
      } as never)
      .eq("id", profile.id);
    setSaving(false);
    if (error) {
      toast.error("Couldn't save notification settings.");
      return false;
    }
    void queryClient.invalidateQueries({ queryKey: ["web-inbox-notifications"] });
    void queryClient.invalidateQueries({ queryKey: ["my-notifications"] });
    void queryClient.invalidateQueries({ queryKey: ["inbox-unread"] });
    void refreshProfile();
    return true;
  };

  const toggle = async (key: PrefKey) => {
    if (key === "system") return;
    if (key !== "silent" && prefs.silent) return; // categories are locked while Silent mode is on
    const next: Prefs = { ...prefs, [key]: !prefs[key] };
    if (key === "silent") {
      if (!prefs.silent) {
        // Turning Silent mode ON: remember choices, switch every category off (system stays on).
        const restore: Partial<Record<PrefKey, boolean>> = {};
        for (const k of CATEGORY_KEYS) {
          restore[k] = prefs[k];
          next[k] = false;
        }
        next.silent_restore = restore;
      } else {
        // Turning Silent mode OFF: bring the previous choices back.
        next.silent_off_at = new Date().toISOString();
        const restore = prefs.silent_restore;
        for (const k of CATEGORY_KEYS) next[k] = restore ? (restore[k] ?? true) : true;
        next.silent_restore = null;
      }
    }
    setPrefs(next);
    const ok = await save(next, retentionHours);
    if (!ok) setPrefs(prefs);
  };

  const quiet = normalizeQuietHours(prefs.quiet_hours) ?? DEFAULT_QUIET_HOURS;

  const updateQuiet = async (patch: Partial<QuietHours>) => {
    const previous = prefs;
    const next: Prefs = { ...prefs, quiet_hours: { ...quiet, ...patch } };
    setPrefs(next);
    const ok = await save(next, retentionHours);
    if (!ok) setPrefs(previous);
  };

  const alertStyle: AlertStyle = prefs.alert_style === "classic" ? "classic" : "playful";

  const selectStyle = async (style: AlertStyle) => {
    const previous = prefs;
    const next: Prefs = { ...prefs, alert_style: style };
    setPrefs(next);
    const ok = await save(next, retentionHours);
    if (!ok) setPrefs(previous);
  };

  const renderRows = (keys: PrefKey[]) =>
    ITEMS.filter((item) => keys.includes(item.key)).map((item) => {
      const checked = item.key === "system" ? true : prefs.silent ? false : prefs[item.key];
      return (
        <div
          key={item.key}
          className={`flex items-center justify-between gap-4 p-5 transition-opacity ${prefs.silent && item.key !== "system" ? "opacity-60" : ""}`}
        >
          <div className="min-w-0">
            <p className="text-sm text-foreground">{item.label}</p>
            <p className="text-xs text-muted-foreground">{item.hint}</p>
          </div>
          <Switch
            checked={Boolean(checked)}
            onCheckedChange={() => void toggle(item.key)}
            aria-label={item.label}
            disabled={saving || item.key === "system" || prefs.silent}
            className="h-5 w-9 shrink-0 border-transparent data-[state=checked]:bg-accent data-[state=unchecked]:bg-background [&[data-state=unchecked]>span]:bg-accent"
          />
        </div>
      );
    });

  const selectRetention = async (hours: number) => {
    const previous = retentionHours;
    setRetentionHours(hours);
    const ok = await save(prefs, hours);
    if (!ok) setRetentionHours(previous);
  };

  return (
    <OnboardingGate>
      <AppShell>
        <SettingsBackLink />
        <h1 className="brand-mark text-3xl text-foreground">
          Notifications<span className="dot">.</span>
        </h1>
        <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
          what reaches you
        </p>

        <h2 className="mb-2 mt-7 px-2 text-sm font-medium text-foreground">Device notifications</h2>
        {webPermission !== "granted" && (
          <section className="rounded-3xl border border-accent/25 bg-accent/5 p-5">
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-accent/30 bg-accent/10 text-accent">
                <BellOff className="h-4 w-4" strokeWidth={1.8} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-foreground">Web app notifications</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Show new Inbox items as browser or installed-app notifications. Your category
                  choices below still apply.
                </p>
                <p className="mt-2 text-[11px] uppercase tracking-[0.16em] text-accent">
                  {webPermission === "denied"
                    ? "blocked in browser settings"
                    : webPermission === "unsupported"
                      ? "not supported by this browser"
                      : "not enabled"}
                </p>
              </div>
            </div>
            {webPermission !== "unsupported" && (
              <button
                type="button"
                onClick={async () => {
                  const next = await requestWebNotificationPermission();
                  setWebPermission(next);
                  if (next === "granted") toast.success("Web app notifications enabled.");
                  else if (next === "denied")
                    toast.error("Allow notifications in browser settings.");
                }}
                className="mt-4 w-full rounded-full border border-accent/40 bg-background px-4 py-2.5 text-xs uppercase tracking-[0.12em] text-accent transition-colors hover:bg-accent/10"
              >
                Enable web notifications
              </button>
            )}
          </section>
        )}

        <section className="mt-3 rounded-3xl border border-border/80 bg-card p-5">
          <p className="text-sm text-foreground">Alert style</p>
          <p className="text-xs text-muted-foreground">How your device notifications sound.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(["playful", "classic"] as const).map((style) => (
              <button
                key={style}
                type="button"
                disabled={saving}
                aria-pressed={alertStyle === style}
                onClick={() => void selectStyle(style)}
                className={`rounded-2xl border p-3 text-left transition-colors ${alertStyle === style ? "border-accent bg-accent/10" : "border-border bg-background"}`}
              >
                <span className="block text-sm capitalize text-foreground">{style}</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {style === "playful" ? "🤝 Same here!" : "Someone said Same"}
                </span>
              </button>
            ))}
          </div>
          {webPermission === "granted" && (
            <button
              type="button"
              onClick={() => void sendTestNotification(alertStyle)}
              className="mt-3 w-full rounded-full border border-accent/40 bg-background px-4 py-2.5 text-sm text-accent"
            >
              Send a test notification
            </button>
          )}
        </section>

        <h2 className="mb-2 mt-7 px-2 text-sm font-medium text-foreground">Timing and history</h2>
        <section className="mt-3 rounded-3xl border border-border/80 bg-card p-5">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">
            Show Inbox notifications from
          </p>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {RETENTION_OPTIONS.map((option) => (
              <button
                key={option.hours}
                type="button"
                onClick={() => void selectRetention(option.hours)}
                disabled={saving}
                className={`h-9 rounded-full border text-sm transition-colors ${
                  retentionHours === option.hours
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        <section className="mt-3 rounded-3xl border border-border/80 bg-card p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm text-foreground">Silent mode</p>
              <p className="text-xs text-muted-foreground">
                Pauses Inbox badges and browser alerts. Security and legal notices still arrive,
                without alerts.
              </p>
            </div>
            <Switch
              checked={prefs.silent}
              onCheckedChange={() => void toggle("silent")}
              aria-label="Silent mode"
              disabled={saving}
              className="h-5 w-9 border-transparent data-[state=checked]:bg-accent data-[state=unchecked]:bg-background [&[data-state=unchecked]>span]:bg-accent"
            />
          </div>
        </section>

        <QuietHoursCard
          quiet={quiet}
          saving={saving}
          onChange={(patch) => void updateQuiet(patch)}
        />

        <h2 className="mb-2 mt-7 px-2 text-sm font-medium text-foreground">
          On your Things and Quotes
        </h2>
        <section className="divide-y divide-border/60 rounded-3xl border border-border/80 bg-card">
          {renderRows(["same", "nah", "like", "comment", "quote_activity", "only_one"])}
        </section>
        <h2 className="mb-2 mt-7 px-2 text-sm font-medium text-foreground">People</h2>
        <section className="divide-y divide-border/60 rounded-3xl border border-border/80 bg-card">
          {renderRows(["mention", "follow"])}
        </section>
        <h2 className="mb-2 mt-7 px-2 text-sm font-medium text-foreground">From SameThing.</h2>
        <section className="divide-y divide-border/60 rounded-3xl border border-border/80 bg-card">
          {renderRows(["system"])}
        </section>
      </AppShell>
    </OnboardingGate>
  );
}

function QuietHoursCard({
  quiet,
  saving,
  onChange,
}: {
  quiet: QuietHours;
  saving: boolean;
  onChange: (patch: Partial<QuietHours>) => void;
}) {
  const [zone, setZone] = useState("");
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    setZone(deviceTimeZone());
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const start = parseMinutes(quiet.start) ?? 0;
  const end = parseMinutes(quiet.end) ?? 0;
  const length = quietDuration(quiet);
  const quietNow = isQuietNow(quiet, now);
  const hours = Math.floor(length / 60);
  const minutes = length % 60;
  const lengthLabel = length === 0 ? "" : `${hours}h${minutes ? ` ${minutes}m` : ""} of quiet`;

  // Segments of the 24h bar, in percent. A window that crosses midnight becomes two pieces.
  const segments: Array<{ left: number; width: number }> = [];
  if (length > 0) {
    if (start < end)
      segments.push({ left: (start / 1440) * 100, width: ((end - start) / 1440) * 100 });
    else {
      segments.push({ left: (start / 1440) * 100, width: ((1440 - start) / 1440) * 100 });
      if (end > 0) segments.push({ left: 0, width: (end / 1440) * 100 });
    }
  }
  const nowPercent = ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100;

  return (
    <section className="mt-3 rounded-3xl border border-border/80 bg-card p-5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border bg-background text-accent">
            <Moon className="h-4 w-4" strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <p className="text-sm text-foreground">Quiet hours</p>
            <p className="text-xs text-muted-foreground">
              No browser or app alerts in this window. Your Inbox still collects everything.
            </p>
          </div>
        </div>
        <Switch
          checked={quiet.enabled}
          onCheckedChange={(checked) => onChange({ enabled: checked })}
          aria-label="Quiet hours"
          disabled={saving}
          className="h-5 w-9 shrink-0 border-transparent data-[state=checked]:bg-accent data-[state=unchecked]:bg-background [&[data-state=unchecked]>span]:bg-accent"
        />
      </div>

      {quiet.enabled && (
        <div className="mt-5">
          <div className="flex flex-wrap gap-1.5">
            {QUIET_HOURS_PRESETS.map((preset) => {
              const active = preset.start === quiet.start && preset.end === quiet.end;
              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={saving}
                  onClick={() => onChange({ start: preset.start, end: preset.end })}
                  className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                    active
                      ? "border-accent bg-accent text-accent-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <TimeField
              label="From"
              value={quiet.start}
              disabled={saving}
              onChange={(value) => onChange({ start: value })}
            />
            <TimeField
              label="Until"
              value={quiet.end}
              disabled={saving}
              onChange={(value) => onChange({ end: value })}
            />
          </div>

          <div className="mt-5">
            <div className="relative h-2.5 overflow-hidden rounded-full bg-background">
              {segments.map((segment, index) => (
                <span
                  key={index}
                  className="absolute inset-y-0 rounded-full bg-accent/60"
                  style={{ left: `${segment.left}%`, width: `${segment.width}%` }}
                />
              ))}
              <span
                aria-hidden="true"
                className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground/70"
                style={{ left: `${nowPercent}%` }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] uppercase tracking-widest text-muted-foreground">
              <span>12am</span>
              <span>6am</span>
              <span>12pm</span>
              <span>6pm</span>
              <span>12am</span>
            </div>
          </div>

          <p className="mt-3 text-xs text-muted-foreground">
            {length === 0 ? (
              "Pick two different times to set a window."
            ) : (
              <>
                <span className="text-foreground">
                  {formatClock(quiet.start)} – {formatClock(quiet.end)}
                </span>
                {" · "}
                {lengthLabel}
                {quietNow ? " · quiet right now" : ""}
              </>
            )}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Follows your device&apos;s time zone{zone ? ` (${zone.replace(/_/g, " ")})` : ""}, so it
            moves with you when you travel.
          </p>
        </div>
      )}
    </section>
  );
}

function TimeField({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="block">
      <span className="text-[11px] uppercase tracking-widest text-muted-foreground">{label}</span>
      <div className="mt-1.5 flex items-center gap-1">
        {[0, 1].map((part) => (
          <AppSelect
            key={part}
            label={`${label} ${part === 0 ? "hour" : "minute"}`}
            value={value.split(":")[part] ?? "00"}
            options={Array.from({ length: part === 0 ? 24 : 60 }, (_, n) =>
              String(n).padStart(2, "0"),
            )}
            onChange={(next) => {
              if (disabled) return;
              const time = value.split(":").slice(0, 2);
              time[part] = next;
              onChange(time.join(":"));
            }}
            className={`justify-center rounded-2xl font-serif text-xl ${disabled ? "pointer-events-none opacity-60" : ""}`}
          />
        ))}
      </div>
    </div>
  );
}
