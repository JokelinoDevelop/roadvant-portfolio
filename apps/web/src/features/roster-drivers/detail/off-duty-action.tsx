import { Temporal } from "@js-temporal/polyfill";
import { Moon, Sun } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import { useEditRosterDriver } from "../edit-roster-driver/edit-roster-driver.mutation";
import type { RosterDriver } from "../roster-drivers.types";

type OffDutyActionProps = {
  organizationId: string;
  driver: RosterDriver;
  disabled: boolean;
};

function startOfToday() {
  const today = new Date();

  return new Date(today.getFullYear(), today.getMonth(), today.getDate());
}

/** "Thu, Nov 26" */
function dayLabel(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

/**
 * Takes the driver off duty until the morning of a day they are back, so the
 * driver pickers stop suggesting them; or puts them back on duty now.
 */
export function OffDutyAction({
  organizationId,
  driver,
  disabled,
}: OffDutyActionProps) {
  const [open, setOpen] = useState(false);
  const mutation = useEditRosterDriver(organizationId);

  const now = Temporal.Now.instant().epochMilliseconds;
  const until = driver.offDutyUntil ? new Date(driver.offDutyUntil) : null;
  const offDuty = until !== null && until.getTime() > now;

  if (offDuty) {
    return (
      <Button
        disabled={disabled || mutation.isPending}
        onClick={() =>
          mutation.mutate({
            rosterDriverId: driver.id,
            body: { offDutyUntil: null },
          })
        }
        title={`Off duty until ${dayLabel(until)}`}
        variant="outline"
      >
        <Sun aria-hidden="true" />
        Back on duty
      </Button>
    );
  }

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        render={
          <Button disabled={disabled || mutation.isPending} variant="outline" />
        }
      >
        <Moon aria-hidden="true" />
        Off duty
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto">
        <p className="text-control px-1 pb-2 font-medium">Back on which day?</p>
        <Calendar
          autoFocus
          disabled={{ before: startOfToday() }}
          mode="single"
          onSelect={(date) => {
            if (!date) {
              return;
            }

            setOpen(false);

            mutation.mutate({
              rosterDriverId: driver.id,
              body: { offDutyUntil: date.toISOString() },
            });
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
