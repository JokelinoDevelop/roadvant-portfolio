import type { StopPlanItem } from "./dto/stop-plan.dto";
import {
  DuplicateStopIdException,
  UnknownStopTimeZoneException,
  InvalidStopAppointmentRangeException,
} from "./stops.exceptions";

/** Rejects duplicate stop IDs, unknown time zones, and reversed appointments. */
export function validateStopPlanInput(plan: StopPlanItem[]) {
  const ids = plan.flatMap((stop) => (stop.id ? [stop.id] : []));

  if (new Set(ids).size !== ids.length) {
    throw new DuplicateStopIdException();
  }

  for (const stop of plan) {
    if (stop.timeZone) {
      try {
        const formatter = new Intl.DateTimeFormat("en", {
          timeZone: stop.timeZone,
        });

        formatter.format(0);
      } catch {
        throw new UnknownStopTimeZoneException();
      }
    }

    if (
      stop.appointmentStart &&
      stop.appointmentEnd &&
      new Date(stop.appointmentEnd) <= new Date(stop.appointmentStart)
    ) {
      throw new InvalidStopAppointmentRangeException();
    }
  }
}
