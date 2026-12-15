import { format } from "date-fns";
import { CalendarDays } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function StopDatePicker({
  date,
  disabled,
  id,
  invalid = false,
  label,
  onChange,
}: {
  date: string;
  disabled: boolean;
  id: string;
  invalid?: boolean;
  label?: string;
  onChange: (date: string) => void;
}) {
  const [open, setOpen] = useState(false);

  // The calendar chooses a wall-clock day; noon avoids a browser-zone shift.
  const selected = date ? new Date(`${date}T12:00:00`) : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={label ? `Choose ${label} date` : undefined}
        aria-invalid={invalid}
        className="w-full min-w-0 flex-1 justify-start"
        disabled={disabled}
        id={id}
        render={<Button type="button" variant="outline" />}
      >
        <CalendarDays className="size-4 shrink-0" />
        {selected ? format(selected, "MMM d, yyyy") : "Choose date"}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto"
        initialFocus={(openType) => openType === "keyboard"}
      >
        <Calendar
          captionLayout="dropdown"
          defaultMonth={selected}
          disabled={disabled}
          endMonth={new Date(2100, 11)}
          mode="single"
          onSelect={(day) => {
            if (day) {
              onChange(format(day, "yyyy-MM-dd"));
              setOpen(false);
            }
          }}
          selected={selected}
          startMonth={new Date(2000, 0)}
        />
      </PopoverContent>
    </Popover>
  );
}
