import { useEffect, useRef, useState } from "react";
import { CalendarDays, Clock } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** value / onChange use the "YYYY-MM-DDTHH:mm" local format (same as datetime-local). */
function parse(value: string): Date | undefined {
  const d = new Date(value);
  return value && !Number.isNaN(d.getTime()) ? d : undefined;
}
const pad = (n: number) => String(n).padStart(2, "0");
function format(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function SchedulePicker({
  value,
  onChange,
  keepTime = false,
  label = "Publish date and time",
  clearable = false,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Editing a saved schedule: opening the menu must not overwrite its time. */
  keepTime?: boolean;
  label?: string;
  clearable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const date = parse(value);
  const now = new Date();

  const update = (base: Date, h: number, m: number) => {
    const next = new Date(base);
    next.setHours(h, m, 0, 0);
    onChange(format(next));
  };
  const hour = date?.getHours() ?? now.getHours();
  const minute = date?.getMinutes() ?? now.getMinutes();
  const isPast = Boolean(date) && date!.getTime() < new Date().setSeconds(0, 0);

  // Re-render while shown, so the warning appears once the chosen minute has gone by.
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 5_000);
    return () => window.clearInterval(timer);
  }, []);

  // Each opening starts from the current time, on the day already chosen (today if none).
  const changeOpen = (next: boolean) => {
    if (next && !(keepTime && date)) {
      const current = new Date();
      update(date && date > current ? date : current, current.getHours(), current.getMinutes());
    }
    setOpen(next);
  };

  // Free typing: the boxes keep what the person types and only commit valid times.
  const [hh, setHh] = useState(pad(hour));
  const [mm, setMm] = useState(pad(minute));
  const editing = useRef(false);
  useEffect(() => {
    // Never rewrite the boxes while the person is typing in them ("1" must not become "01").
    if (editing.current) return;
    setHh(pad(hour));
    setMm(pad(minute));
  }, [hour, minute]);

  const typeTime = (kind: "h" | "m", raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 2);
    const max = kind === "h" ? 23 : 59;
    if (digits !== "" && Number(digits) > max) return;
    if (kind === "h") setHh(digits);
    else setMm(digits);
    if (digits === "") return;
    const nextH = kind === "h" ? Number(digits) : Number(hh || 0);
    const nextM = kind === "m" ? Number(digits) : Number(mm || 0);
    update(date ?? now, nextH, nextM);
  };
  const timeInput = (kind: "h" | "m", value: string) => (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={2}
      aria-label={kind === "h" ? "Hour (0-23)" : "Minute (0-59)"}
      value={value}
      onChange={(event) => typeTime(kind, event.target.value)}
      onFocus={(event) => {
        editing.current = true;
        event.currentTarget.select();
      }}
      onBlur={() => {
        editing.current = false;
        setHh(pad(hour));
        setMm(pad(minute));
      }}
      className="w-14 rounded-xl border border-border bg-background py-2 text-center text-lg tabular-nums text-foreground outline-none focus:border-accent"
    />
  );

  return (
    <>
      <Popover open={open} onOpenChange={changeOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={label}
            className="flex w-full items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5 text-left text-sm outline-none focus:border-accent"
          >
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            <span className={cn("flex-1", !date && "text-muted-foreground")}>
              {date
                ? date.toLocaleString(undefined, {
                    hourCycle: "h23",
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "Pick date & time"}
            </span>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="center"
          collisionPadding={16}
          className="flex w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] flex-col items-center overflow-hidden rounded-3xl p-2"
        >
          <Calendar
            mode="single"
            className="rounded-2xl bg-transparent [&_button]:rounded-full [&_td]:rounded-full"
            selected={date}
            defaultMonth={date}
            disabled={{ before: new Date(now.getFullYear(), now.getMonth(), now.getDate()) }}
            onSelect={(day) => day && update(day, hour, minute)}
          />
          <div className="mt-1 flex w-full items-center justify-center gap-2 border-t border-border px-1 pt-3">
            <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            {timeInput("h", hh)}
            <span className="text-lg text-muted-foreground">:</span>
            {timeInput("m", mm)}
          </div>
          {clearable && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="mt-2 text-xs text-muted-foreground"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => changeOpen(false)}
            className="mt-3 w-full rounded-full bg-accent px-3 py-2 text-sm font-medium text-accent-foreground"
          >
            Done
          </button>
        </PopoverContent>
      </Popover>
      {isPast && <p className="text-xs text-destructive">Pick a time in the future.</p>}
    </>
  );
}
