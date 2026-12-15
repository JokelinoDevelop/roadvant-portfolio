import { CalendarDays } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import type { AppointmentDayOption } from "./stop-window";
import { longDayLabel } from "./stop-window";

type StopDayFieldProps = {
  /** Today and tomorrow in the stop’s zone. */
  days: AppointmentDayOption[];
  /** `YYYY-MM-DD`, or "" before one is picked. */
  value: string;
  onChange: (date: string) => void;
  labelledBy: string;
  describedBy?: string;
  invalid: boolean;
  /** The calendar also offers days gone by, to correct a stop after the fact. */
  allowPast?: boolean;
};

/** "2026-11-30" as a local calendar date, for the date picker's cells. */
function toCalendarDate(date: string) {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);

  return new Date(year, month - 1, day);
}

function fromCalendarDate(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

/** The calendar and shortcuts use the stop’s local day. */
export function StopDayField({
  days,
  value,
  onChange,
  labelledBy,
  describedBy,
  invalid,
  allowPast = false,
}: StopDayFieldProps) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [today] = days;

  return (
    <fieldset
      aria-describedby={describedBy}
      aria-labelledby={labelledBy}
      className="flex min-w-0 flex-wrap items-center gap-1"
    >
      <Popover onOpenChange={setCalendarOpen} open={calendarOpen}>
        <PopoverTrigger
          render={
            <button
              aria-label={
                value
                  ? `Other day: ${longDayLabel(value)}. Change`
                  : "Pick another day"
              }
              className={cn(
                "border-input bg-background text-control hover:border-muted-foreground/50 focus-visible:ring-ring/40 flex h-10 min-w-32 flex-1 items-center gap-2 rounded-md border px-3 shadow-xs outline-none focus-visible:ring-3 max-md:h-11",
                invalid && "border-destructive-text",
                !value && "text-muted-foreground",
                calendarOpen && "border-ring ring-info-soft ring-3"
              )}
              type="button"
            />
          }
        >
          <CalendarDays
            aria-hidden="true"
            className="text-muted-foreground size-4 shrink-0"
          />
          <span className="whitespace-nowrap">
            {value ? longDayLabel(value) : "Select date"}
          </span>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto">
          <Calendar
            autoFocus
            // A day long gone is reached by month and year, not by paging.
            captionLayout={allowPast ? "dropdown" : "label"}
            defaultMonth={value ? toCalendarDate(value) : undefined}
            disabled={
              today && !allowPast
                ? { before: toCalendarDate(today.date) }
                : undefined
            }
            endMonth={allowPast ? new Date(2100, 11) : undefined}
            mode="single"
            onSelect={(date) => {
              if (date) {
                onChange(fromCalendarDate(date));
                setCalendarOpen(false);
              }
            }}
            selected={value ? toCalendarDate(value) : undefined}
          />
        </PopoverContent>
      </Popover>

      <div className="flex items-center">
        {days.map((day) => (
          <Button
            key={day.date}
            type="button"
            size="sm"
            variant={value === day.date ? "secondary" : "ghost"}
            aria-pressed={value === day.date}
            title={longDayLabel(day.date)}
            onClick={() => onChange(day.date)}
          >
            {day.relative}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
