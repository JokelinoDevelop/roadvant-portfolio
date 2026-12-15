import type { DriverRequestDetailResponseDtoOutput } from "@roadvant/api-client";

export type DriverAppointmentInput = Pick<
  DriverRequestDetailResponseDtoOutput["stops"][number],
  "appointmentStart" | "appointmentEnd" | "timeZone"
>;

/** e.g. date "Mon, Oct 19", time "8:00–10:00 AM", zone "CDT". */
type AppointmentRow = { date: string; time: string; zone: string };
type AppointmentDisplay =
  | { status: "scheduled"; rows: AppointmentRow[] }
  | { status: "unscheduled" | "unavailable" };

export function formatDriverAppointment({
  appointmentStart,
  appointmentEnd,
  timeZone,
}: DriverAppointmentInput): AppointmentDisplay {
  if (!appointmentStart && !appointmentEnd) {
    return { status: "unscheduled" };
  }

  try {
    const dateFormatter = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone,
    });

    const timeFormatter = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    });

    const zoneFormatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "short",
    });

    const offsetFormatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    });

    const zonePart = (formatter: Intl.DateTimeFormat, value: Date) =>
      formatter
        .formatToParts(value)
        .find((part) => part.type === "timeZoneName")?.value ?? timeZone;

    const formatRow = (value: Date, prefix: string): AppointmentRow => ({
      date: dateFormatter.format(value),
      time: `${prefix}${timeFormatter.format(value)}`,
      zone: zonePart(zoneFormatter, value),
    });

    if (appointmentStart && appointmentEnd) {
      const start = new Date(appointmentStart);
      const end = new Date(appointmentEnd);
      const startRow = formatRow(start, "From ");
      const endRow = formatRow(end, "Until ");
      const startOffset = zonePart(offsetFormatter, start);
      const endOffset = zonePart(offsetFormatter, end);

      if (startOffset !== endOffset) {
        startRow.zone =
          startRow.zone === startOffset
            ? startOffset
            : `${startRow.zone} (${startOffset})`;

        endRow.zone =
          endRow.zone === endOffset
            ? endOffset
            : `${endRow.zone} (${endOffset})`;
      }

      // Overnight windows and offset changes need explicit date/time pairs.
      if (startRow.date !== endRow.date || startOffset !== endOffset) {
        return { status: "scheduled", rows: [startRow, endRow] };
      }

      return {
        status: "scheduled",
        rows: [
          {
            date: startRow.date,
            time: formatTimeRange(timeFormatter, start, end),
            zone: startRow.zone,
          },
        ],
      };
    }

    const bound = new Date(appointmentStart ?? appointmentEnd ?? "");

    return {
      status: "scheduled",
      rows: [formatRow(bound, appointmentStart ? "From " : "By ")],
    };
  } catch {
    // Never reinterpret invalid timestamps or zones in the device's local time.
    return { status: "unavailable" };
  }
}

/** "5:48–7:48 AM", or "11:30 AM–1:00 PM" when the window crosses noon. */
function formatTimeRange(
  formatter: Intl.DateTimeFormat,
  start: Date,
  end: Date
) {
  const period = (value: Date) =>
    formatter.formatToParts(value).find((part) => part.type === "dayPeriod")
      ?.value;

  const startText = formatter.format(start);
  const endText = formatter.format(end);
  const startPeriod = period(start);

  if (startPeriod && startPeriod === period(end)) {
    // Hermes separates the period with a narrow no-break space, Node with a space.
    return `${startText.replace(new RegExp(`\\s*${startPeriod}$`, "u"), "")}–${endText}`;
  }

  return `${startText}–${endText}`;
}
