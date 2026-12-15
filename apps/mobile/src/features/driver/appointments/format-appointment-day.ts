import type { DriverAppointmentInput } from "./format-driver-appointment";

type AppointmentDay = { weekday: string; day: string };

/**
 * Weekday and day of month for a stop's appointment, in the stop's own time
 * zone, for compact date tiles. Returns null when unscheduled or unreadable.
 */
export function formatAppointmentDay({
  appointmentStart,
  appointmentEnd,
  timeZone,
}: DriverAppointmentInput): AppointmentDay | null {
  const bound = appointmentStart ?? appointmentEnd;

  if (!bound) {
    return null;
  }

  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      day: "numeric",
      timeZone,
    }).formatToParts(new Date(bound));

    const weekday = parts.find((part) => part.type === "weekday")?.value;
    const day = parts.find((part) => part.type === "day")?.value;

    return weekday && day ? { weekday, day } : null;
  } catch {
    // Never reinterpret invalid timestamps or zones in the device's local time.
    return null;
  }
}

/** "November 2026" for a stop's appointment in its own zone; null when unscheduled or unreadable. */
export function formatAppointmentMonth({
  appointmentStart,
  appointmentEnd,
  timeZone,
}: DriverAppointmentInput): string | null {
  const bound = appointmentStart ?? appointmentEnd;

  if (!bound) {
    return null;
  }

  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
      timeZone,
    }).format(new Date(bound));
  } catch {
    // Never reinterpret invalid timestamps or zones in the device's local time.
    return null;
  }
}
