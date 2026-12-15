import type { DeliveryListItem } from "../deliveries.types";

/**
 * The appointment fields every stop shape — a detail stop and the list's
 * `nextStop` preview alike — has to offer.
 */
export type AppointmentWindow = Pick<
  NonNullable<DeliveryListItem["nextStop"]>,
  "appointmentEnd" | "appointmentStart" | "timeZone"
>;

const notScheduled = "Not scheduled";

/**
 * The full window, for a surface with room to spell both endpoints out.
 *
 * `referenceYear` elides the year when it matches; pass the current year, or
 * leave it undefined to always print the year.
 */
export function formatStopAppointmentWindow(
  stop: AppointmentWindow,
  referenceYear?: number
): string {
  const { appointmentEnd, appointmentStart, timeZone } = stop;

  if (appointmentStart && appointmentEnd) {
    return `${formatAppointmentEndpoint(appointmentStart, timeZone, referenceYear)} – ${formatAppointmentEndpoint(appointmentEnd, timeZone, referenceYear)}`;
  }

  if (appointmentStart) {
    return `Starts ${formatAppointmentEndpoint(appointmentStart, timeZone, referenceYear)}`;
  }

  if (appointmentEnd) {
    return `Ends ${formatAppointmentEndpoint(appointmentEnd, timeZone, referenceYear)}`;
  }

  return notScheduled;
}

/**
 * One line for a table cell or a stop row: a window inside one local day
 * collapses to `Sep 24, 2026 · 9:00–10:30 AM EDT`, anything else falls back to
 * the full form so a cross-midnight or cross-offset window stays unambiguous.
 */
export function formatCompactStopAppointmentWindow(
  stop: AppointmentWindow,
  referenceYear?: number
): string {
  const { appointmentEnd, appointmentStart, timeZone } = stop;

  if (!appointmentStart) {
    return formatStopAppointmentWindow(stop, referenceYear);
  }

  const start = getAppointmentEndpointDisplayParts(appointmentStart, timeZone);

  if (!appointmentEnd) {
    return `Starts ${start.formatFullDateTimeLabel(referenceYear)}`;
  }

  const end = getAppointmentEndpointDisplayParts(appointmentEnd, timeZone);

  const sameLocalDay =
    start.localDate === end.localDate &&
    start.zone === end.zone &&
    start.offset === end.offset;

  if (!sameLocalDay) {
    return `${start.formatFullDateTimeLabel(referenceYear)} – ${end.formatFullDateTimeLabel(referenceYear)}`;
  }

  const leadingPeriod = start.period === end.period ? "" : ` ${start.period}`;

  return `${start.formatDateLabel(referenceYear)} · ${start.clock}${leadingPeriod}–${end.clock} ${end.period} ${end.zone}`;
}

/**
 * Stop-local times without the date, for beside a relative label:
 * `8:00–10:45 AM EST`, `9:00 PM – 3:00 AM CST`, `from 2:41 PM PST`. Null when
 * the stop is unscheduled.
 */
export function formatAppointmentTimes(stop: AppointmentWindow): string | null {
  const { appointmentEnd, appointmentStart, timeZone } = stop;

  if (appointmentStart && appointmentEnd) {
    const start = getAppointmentEndpointDisplayParts(
      appointmentStart,
      timeZone
    );

    const end = getAppointmentEndpointDisplayParts(appointmentEnd, timeZone);
    const zone = start.zone === end.zone ? "" : ` ${start.zone}`;

    if (start.localDate === end.localDate && !zone) {
      const leadingPeriod =
        start.period === end.period ? "" : ` ${start.period}`;

      return `${start.clock}${leadingPeriod}–${end.clock} ${end.period} ${end.zone}`;
    }

    return `${start.clock} ${start.period}${zone} – ${end.clock} ${end.period} ${end.zone}`;
  }

  if (appointmentStart) {
    const start = getAppointmentEndpointDisplayParts(
      appointmentStart,
      timeZone
    );

    return `from ${start.clock} ${start.period} ${start.zone}`;
  }

  if (appointmentEnd) {
    const end = getAppointmentEndpointDisplayParts(appointmentEnd, timeZone);

    return `by ${end.clock} ${end.period} ${end.zone}`;
  }

  return null;
}

type AppointmentEndpointDisplayParts = {
  clock: string;
  formatDateLabel: (referenceYear?: number) => string;
  /** Appointment endpoint spelled out on its own, for the full-window display. */
  formatFullDateTimeLabel: (referenceYear?: number) => string;
  localDate: string;
  offset: string;
  period: string;
  zone: string;
};

function getAppointmentEndpointDisplayParts(
  value: string,
  timeZone: string
): AppointmentEndpointDisplayParts {
  const date = new Date(value);

  const dateParts = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    timeZone,
    year: "numeric",
  }).formatToParts(date);

  const getDatePart = (type: Intl.DateTimeFormatPartTypes) =>
    dateParts.find((item) => item.type === type)?.value ?? "";

  const year = Number(getDatePart("year"));

  const monthDay = `${getDatePart("month")} ${getDatePart("day")}`;

  const clockParts = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).formatToParts(date);

  const getClockPart = (type: Intl.DateTimeFormatPartTypes) =>
    clockParts.find((item) => item.type === type)?.value ?? "";

  const period = getClockPart("dayPeriod");
  const zone = getClockPart("timeZoneName");
  const clock = `${getClockPart("hour")}:${getClockPart("minute")}`;

  const offset =
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "longOffset",
    })
      .formatToParts(date)
      .find((item) => item.type === "timeZoneName")?.value ?? "";

  const formatDateLabel = (referenceYear?: number) =>
    referenceYear === year ? monthDay : `${monthDay}, ${year}`;

  const formatFullDateTimeLabel = (referenceYear?: number) =>
    `${formatDateLabel(referenceYear)} · ${clock} ${period} ${zone}`;

  return {
    clock,
    formatDateLabel,
    formatFullDateTimeLabel,
    localDate: `${year}-${getDatePart("month")}-${getDatePart("day")}`,
    offset,
    period,
    zone,
  };
}

function formatAppointmentEndpoint(
  value: string,
  timeZone: string,
  referenceYear?: number
): string {
  return getAppointmentEndpointDisplayParts(
    value,
    timeZone
  ).formatFullDateTimeLabel(referenceYear);
}
