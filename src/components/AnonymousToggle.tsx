import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

/** Closed eye = anonymous, open eye = your name is visible. */
export function AnonymousToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  const Icon = checked ? EyeOff : Eye;
  return (
    <button
      type="button"
      aria-label="Anonymous"
      aria-pressed={checked}
      title={checked ? "Anonymous" : "Your name is visible"}
      onClick={() => onChange(!checked)}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors",
        checked
          ? "border-accent bg-accent/15 text-accent"
          : "border-border text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="h-4 w-4" />
      anonymous
    </button>
  );
}
