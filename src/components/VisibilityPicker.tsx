import { Globe, Lock, Users } from "lucide-react";
import { cn } from "@/lib/utils";

export type ThingVisibility = "public" | "followers" | "private";

export const VISIBILITY_OPTIONS: Array<{
  value: ThingVisibility;
  label: string;
  hint: string;
  Icon: typeof Globe;
}> = [
  { value: "public", label: "Everyone", hint: "Anyone can see it.", Icon: Globe },
  { value: "followers", label: "Followers", hint: "Only people who follow you.", Icon: Users },
  { value: "private", label: "Only me", hint: "Just you.", Icon: Lock },
];

export function visibilityOption(value: string | null | undefined) {
  return VISIBILITY_OPTIONS.find((o) => o.value === value) ?? VISIBILITY_OPTIONS[0];
}

export function VisibilityPicker({
  value,
  onChange,
  disabled,
}: {
  value: ThingVisibility;
  onChange: (next: ThingVisibility) => void;
  disabled?: boolean;
}) {
  const current = visibilityOption(value);
  return (
    <div>
      <div role="radiogroup" aria-label="Who can see this" className="grid grid-cols-3 gap-1.5">
        {VISIBILITY_OPTIONS.map(({ value: v, label, Icon }) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            disabled={disabled}
            onClick={() => onChange(v)}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-full border px-2 py-2 text-xs transition-colors disabled:opacity-50",
              value === v
                ? "border-foreground bg-foreground text-background"
                : "border-border text-muted-foreground hover:bg-secondary",
            )}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">{current.hint}</p>
    </div>
  );
}

export type CommentAudience = "everyone" | "followers" | "author";

export const COMMENT_OPTIONS = [
  { value: "everyone", label: "Everyone", hint: "Anyone who can see it can comment.", Icon: Globe },
  { value: "followers", label: "Followers", hint: "Only your followers can comment.", Icon: Users },
  { value: "author", label: "Only me", hint: "Only you can comment.", Icon: Lock },
] as const;

export function CommentAudiencePicker({
  value,
  onChange,
}: {
  value: CommentAudience;
  onChange: (next: CommentAudience) => void;
}) {
  return (
    <div>
      <div role="radiogroup" aria-label="Who can comment" className="grid grid-cols-3 gap-1.5">
        {COMMENT_OPTIONS.map(({ value: v, label, Icon }) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-full border px-2 py-2 text-xs transition-colors",
              value === v
                ? "border-foreground bg-foreground text-background"
                : "border-border text-muted-foreground hover:bg-secondary",
            )}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {COMMENT_OPTIONS.find((o) => o.value === value)?.hint}
      </p>
    </div>
  );
}
