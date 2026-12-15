import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";

import { formatDateTimeInZone } from "@/lib/date-formatting";

import { isValidStopTimeZone } from "./stop-time";

/**
 * A recorded time as the stop's wall clock, "9:00 AM", with the date added
 * ("Sep 25, 1:10 AM") when it falls on another local day than the stop's
 * appointment, or when there is no appointment to read the day from.
 */
export function formatStopClock(
  value: string,
  stop: {
    timeZone: string;
    appointmentStart: string | null;
    appointmentEnd: string | null;
  }
) {
  // An unsupported zone would throw mid-render; the raw instant stays readable.
  if (!isValidStopTimeZone(stop.timeZone)) {
    return value;
  }

  const local = new TZDate(value, stop.timeZone);
  const appointment = stop.appointmentStart ?? stop.appointmentEnd;

  const sameDay =
    appointment !== null &&
    format(new TZDate(appointment, stop.timeZone), "yyyy-MM-dd") ===
      format(local, "yyyy-MM-dd");

  return format(local, sameDay ? "h:mm a" : "MMM d, h:mm a");
}

/**
 * "Nov 11, 2026, 4:41 AM CST": a recorded stop time in the stop's own zone,
 * labelled with it, for places that show it away from its stop.
 */
export function formatStopDateTime(value: string, timeZone: string) {
  return isValidStopTimeZone(timeZone)
    ? formatDateTimeInZone(value, timeZone)
    : value;
}
