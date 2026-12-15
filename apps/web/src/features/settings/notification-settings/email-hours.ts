import { MINUTES_PER_DAY } from "@roadvant/shared/notifications";
import type { EmailHours } from "@roadvant/shared/notifications";

const STEP_MINUTES = 30;

/** Email hours as the form holds them: times as select values. */
export type EmailHoursValues = {
  enabled: boolean;
  start: string;
  end: string;
  days: number[];
};

/** "8:00 AM" for 480; 1440 reads as midnight. */
export function formatMinuteOfDay(minute: number) {
  const date = new Date(Date.UTC(2000, 0, 1, 0, minute % MINUTES_PER_DAY));

  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

function timeItems(from: number, to: number) {
  const items: { label: string; value: string }[] = [];

  for (let minute = from; minute <= to; minute += STEP_MINUTES) {
    items.push({ label: formatMinuteOfDay(minute), value: String(minute) });
  }

  return items;
}

export const START_TIME_ITEMS = timeItems(0, MINUTES_PER_DAY - STEP_MINUTES);

export const END_TIME_ITEMS = timeItems(STEP_MINUTES, MINUTES_PER_DAY);

export const WEEKDAY_ITEMS = [
  { value: 1, label: "Mon", name: "Monday" },
  { value: 2, label: "Tue", name: "Tuesday" },
  { value: 3, label: "Wed", name: "Wednesday" },
  { value: 4, label: "Thu", name: "Thursday" },
  { value: 5, label: "Fri", name: "Friday" },
  { value: 6, label: "Sat", name: "Saturday" },
  { value: 7, label: "Sun", name: "Sunday" },
] as const;

export function toEmailHoursValues(hours: EmailHours): EmailHoursValues {
  return {
    enabled: hours.enabled,
    start: String(hours.startMinute),
    end: String(hours.endMinute),
    days: hours.days,
  };
}

export function fromEmailHoursValues(values: EmailHoursValues): EmailHours {
  return {
    enabled: values.enabled,
    startMinute: Number(values.start),
    endMinute: Number(values.end),
    days: values.days.toSorted((a, b) => a - b),
  };
}

/** Why the hours cannot be saved, or undefined when they can. */
export function emailHoursError(values: EmailHoursValues) {
  if (!values.enabled) {
    return;
  }

  if (Number(values.end) <= Number(values.start)) {
    return "Working hours must end after they start.";
  }

  return values.days.length === 0 ? "Choose at least one day." : undefined;
}
