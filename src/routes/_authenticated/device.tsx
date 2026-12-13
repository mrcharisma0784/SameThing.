import { createFileRoute } from "@tanstack/react-router";
import { useSyncExternalStore } from "react";
import { EyeOff, ImageOff, Vibrate, type LucideIcon } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SettingsBackLink } from "@/components/SettingsBackLink";
import { Switch } from "@/components/ui/switch";
import { setDevicePref, useDevicePref } from "@/lib/device-prefs";
import {
  areHapticsEnabled,
  pulseHaptic,
  setHapticsEnabled,
  subscribeToHapticsPreference,
} from "@/lib/haptics";

export const Route = createFileRoute("/_authenticated/device")({
  head: () => ({ meta: [{ title: "Device controls · SameThing." }] }),
  component: DevicePage,
});

function DevicePage() {
  const shield = useDevicePref("screen-shield");
  const dataSaver = useDevicePref("data-saver");
  const haptics = useSyncExternalStore(subscribeToHapticsPreference, areHapticsEnabled, () => true);

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        <SettingsBackLink />
        <h1 className="mt-3 font-serif text-4xl italic">
          Device controls<span className="dot">.</span>
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">Saved on this device.</p>

        <div className="mt-6 space-y-3">
          <ControlCard
            id="screen-shield"
            Icon={EyeOff}
            title="Screen shield"
            description="Frosts the screen after 5 minutes of inactivity on the site. Double tap to reveal."
            checked={shield}
            onChange={(on) => setDevicePref("screen-shield", on)}
          />
          <ControlCard
            id="data-saver"
            Icon={ImageOff}
            title="Data saver"
            description="On phones, profile photos load only when you tap them."
            checked={dataSaver}
            onChange={(on) => setDevicePref("data-saver", on)}
          />
          <ControlCard
            id="haptics"
            Icon={Vibrate}
            title="Haptic feedback"
            description="Gentle vibrations for selections and controls, where your device supports it."
            checked={haptics}
            onChange={(on) => {
              setHapticsEnabled(on);
              if (on) pulseHaptic(20);
            }}
          />
        </div>
      </div>
    </AppShell>
  );
}

function ControlCard({
  id,
  Icon,
  title,
  description,
  checked,
  onChange,
}: {
  id: string;
  Icon: LucideIcon;
  title: string;
  description: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center gap-4 rounded-2xl border border-border bg-card p-4 transition-colors has-[[data-state=checked]]:border-accent/50"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border bg-background text-accent">
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-foreground">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
          {description}
        </span>
      </span>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
