import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Site-styled replacement for the native <select>. Option values must not be empty. */
export function AppSelect<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: readonly (T | { value: T; label: string })[];
  label: string;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as T)}>
      <SelectTrigger
        aria-label={label}
        className={cn(
          "h-10 gap-2 rounded-xl border-border bg-background text-foreground",
          className,
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="z-[100] max-h-64 rounded-2xl border-border bg-card p-1 shadow-xl">
        {options.map((option) => {
          const item = typeof option === "string" ? { value: option, label: option } : option;
          return (
            <SelectItem key={item.value} value={item.value} className="rounded-xl py-2.5 pl-3">
              {item.label}
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
