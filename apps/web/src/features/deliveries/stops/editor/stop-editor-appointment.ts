import { Temporal } from "@js-temporal/polyfill";

import { longDayLabel } from "../appointment/stop-window";
import type { AppointmentFields } from "../appointment/stop-window";
import type { StopFormValues } from "./stop-form.options";

/** The stop form's appointment: stop-local `YYYY-MM-DDTHH:mm`, or "". */
type WindowValues = Pick<StopFormValues, "appointmentStart" | "appointmentEnd">;

function split(local: string) {
  const [date = "", time = ""] = local.split("T");

  return { date, time: time.slice(0, 5) };
}

function addDays(date: string, days: number) {
  return Temporal.PlainDate.from(date).add({ days }).toString();
}

/** The day a saved appointment is on: its start's, else its end's; "" without one. */
export function appointmentDayOf(values: WindowValues) {
  return split(values.appointmentStart || values.appointmentEnd).date;
}

/**
 * The window as the time field wrote it, both ends on one day, with an end
 * at or before its start moved to the next day: 11 PM to 1 AM runs overnight.
 */
export function datedWindow(fields: AppointmentFields): WindowValues {
  const start = split(fields.appointmentStart);
  const end = split(fields.appointmentEnd);

  if (!start.date || !end.date || end.time > start.time) {
    return {
      appointmentEnd: fields.appointmentEnd,
      appointmentStart: fields.appointmentStart,
    };
  }

  return {
    appointmentEnd: `${addDays(start.date, 1)}T${end.time}`,
    appointmentStart: fields.appointmentStart,
  };
}

/** The same appointment on another day, ending as many days later as before. */
export function moveWindowToDay(values: WindowValues, day: string) {
  const start = split(values.appointmentStart);
  const end = split(values.appointmentEnd);

  if (!start.date) {
    return values;
  }

  const daysLater = end.date
    ? Temporal.PlainDate.from(start.date).until(end.date).days
    : 0;

  return {
    appointmentEnd: end.date ? `${addDays(day, daysLater)}T${end.time}` : "",
    appointmentStart: `${day}T${start.time}`,
  };
}

/** "Ends the next day" or "Ends Wed, Dec 2" for a window that ends on a later day. */
export function windowEndNote(values: WindowValues) {
  const start = split(values.appointmentStart);
  const end = split(values.appointmentEnd);

  if (!start.date || !end.date || end.date === start.date) {
    return null;
  }

  return end.date === addDays(start.date, 1)
    ? "Ends the next day"
    : `Ends ${longDayLabel(end.date)}`;
}
