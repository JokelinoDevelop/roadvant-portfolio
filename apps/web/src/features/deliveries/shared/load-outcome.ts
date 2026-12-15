import { formatCompactDuration } from "../detail/load-format";

type FinalStop = { appointmentEnd: string | null; arrivedAt: string | null };

/** How a delivered load ended against its last appointment. */
export type DeliveredOutcome = { late: boolean; label: string };

/**
 * "Delivered on time", "Delivered 2h late", or plain "Delivered" when the
 * last stop had no window to be judged against.
 */
export function deliveredOutcome(last: FinalStop | null): DeliveredOutcome {
  const end = last?.appointmentEnd ? Date.parse(last.appointmentEnd) : null;
  const arrived = last?.arrivedAt ? Date.parse(last.arrivedAt) : null;

  if (end !== null && arrived !== null && arrived > end) {
    return {
      label: `Delivered ${formatCompactDuration(arrived - end)} late`,
      late: true,
    };
  }

  return {
    label: end === null ? "Delivered" : "Delivered on time",
    late: false,
  };
}
