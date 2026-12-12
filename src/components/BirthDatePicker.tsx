import { useEffect, useRef, type KeyboardEvent } from "react";
import { pulseHaptic } from "@/lib/haptics";

type Option = { value: string; label: string };

function Column({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const selected = options.findIndex((o) => o.value === value);

  // Keep the chosen row centred without scrolling the dialog itself.
  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (list && item)
      list.scrollTop = item.offsetTop - list.clientHeight / 2 + item.clientHeight / 2;
  }, [value]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const next = Math.min(
      options.length - 1,
      Math.max(0, selected + (e.key === "ArrowDown" ? 1 : -1)),
    );
    onChange(options[next].value);
    listRef.current?.querySelectorAll("button")[next]?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="relative h-40 overflow-y-auto overscroll-contain py-1 [scrollbar-width:none]"
    >
      {options.map((o, i) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="option"
            aria-selected={active}
            tabIndex={active || (selected < 0 && i === 0) ? 0 : -1}
            onClick={() => {
              pulseHaptic();
              onChange(o.value);
            }}
            className={`block w-full rounded-full py-1.5 text-center transition-colors ${
              active
                ? "bg-accent font-serif text-lg italic text-accent-foreground"
                : "text-sm text-muted-foreground hover:text-foreground"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function BirthDatePicker({
  day,
  month,
  year,
  daysInMonth,
  years,
  months,
  onDay,
  onMonth,
  onYear,
}: {
  day: string;
  month: string;
  year: string;
  daysInMonth: number;
  years: number[];
  months: string[];
  onDay: (v: string) => void;
  onMonth: (v: string) => void;
  onYear: (v: string) => void;
}) {
  return (
    <div className="mt-2 rounded-2xl border border-border bg-background/50 p-2">
      <p aria-live="polite" className="pb-2 text-center font-serif text-xl italic text-foreground">
        {day || "Day"} {month ? months[Number(month) - 1] : "month"} {year || "year"}
      </p>
      <div className="grid grid-cols-[1fr_1.5fr_1.2fr] gap-2">
        <Column
          label="Day of birth"
          value={day}
          onChange={onDay}
          options={Array.from({ length: daysInMonth }, (_, i) => ({
            value: String(i + 1),
            label: String(i + 1),
          }))}
        />
        <Column
          label="Month of birth"
          value={month}
          onChange={onMonth}
          options={months.map((m, i) => ({ value: String(i + 1), label: m }))}
        />
        <Column
          label="Year of birth"
          value={year}
          onChange={onYear}
          options={years.map((y) => ({ value: String(y), label: String(y) }))}
        />
      </div>
    </div>
  );
}
