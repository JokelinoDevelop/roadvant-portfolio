import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

import type { DeliveryStop, StopMilestoneKind } from "../../deliveries.types";
import {
  stopProgressLocalDateTimeToUtcTimestamp,
  utcTimestampToStopLocalDateTime,
  validateStopMilestoneTimestamp,
} from "../stop-time";
import type { OriginalStopTime } from "../stop-time";

const stopProgressFieldsSchema = z.object({
  entryMode: z.enum(["now", "manual"]),
  value: z.string(),
});

type StopProgressFormValues = z.infer<typeof stopProgressFieldsSchema>;

type ProgressFormState = {
  defaultValues: StopProgressFormValues;
  originalTime: OriginalStopTime | null;
};

/**
 * Creates editable values while retaining the exact saved timestamp for DST overlaps.
 * The editor captures these defaults once so refetches cannot overwrite input.
 * Retaining the original instant preserves seconds and subsecond precision and
 * distinguishes the two instants that can share a local time during a DST fold.
 * Missing or unreadable saved times fall back to current-time entry; availability
 * checks still decide whether saving is allowed.
 * @example
 * // Before: arrivedAt = "2026-09-24T07:00:00Z", timeZone = "Europe/Skopje"
 * // After: defaultValues = { entryMode: "manual", value: "2026-09-24T09:00:00" }
 * // originalTime retains the saved UTC timestamp and its matching local value.
 */
export function createStopProgressFormState(
  stop: DeliveryStop | undefined,
  type: StopMilestoneKind,
  now: number
): ProgressFormState {
  const instant = stop?.[type === "arrival" ? "arrivedAt" : "departedAt"];

  if (!stop || !instant) {
    return {
      originalTime: null,
      defaultValues: stop
        ? unrecordedDefaults(stop, type, now)
        : { entryMode: "now", value: "" },
    };
  }

  try {
    const localValue = utcTimestampToStopLocalDateTime(instant, stop.timeZone);

    return {
      originalTime: { instant, localValue, timeZone: stop.timeZone },
      defaultValues: { entryMode: "manual", value: localValue },
    };
  } catch {
    return {
      originalTime: null,
      defaultValues: { entryMode: "now", value: "" },
    };
  }
}

/** Past this long after the window closed, "now" is a guess, not the arrival. */
const BACKFILL_AFTER_MS = 60 * 60_000;

/**
 * An arrival recorded well after its window closed is usually being filled in
 * afterwards, so it opens on today's date with the time left to type, instead
 * of one click saving the wrong hour.
 */
function unrecordedDefaults(
  stop: DeliveryStop,
  type: StopMilestoneKind,
  now: number
): StopProgressFormValues {
  const windowEnd = stop.appointmentEnd
    ? Date.parse(stop.appointmentEnd)
    : null;

  if (
    type !== "arrival" ||
    windowEnd === null ||
    now - windowEnd < BACKFILL_AFTER_MS
  ) {
    return { entryMode: "now", value: "" };
  }

  try {
    const today = utcTimestampToStopLocalDateTime(
      new Date(now).toISOString(),
      stop.timeZone
    ).slice(0, 10);

    return { entryMode: "manual", value: `${today}T` };
  } catch {
    return { entryMode: "now", value: "" };
  }
}

/** A manual value with its date and its time: "2026-09-24T" has no time yet. */
export function hasLocalTime(localValue: string) {
  return localValue !== "" && !localValue.endsWith("T");
}

/**
 * Resolves manual input once per evaluation for validation, preview, and submission
 * so all three use the same DST rules, original-time preservation, and milestone
 * ordering. Returns a field error and no instant when the input cannot be saved,
 * rather than letting conversion errors escape into rendering or form handlers.
 * Callers handle editing availability separately from input validity.
 */
export function resolveStopProgressLocalTime(
  localValue: string,
  stop: DeliveryStop,
  type: StopMilestoneKind,
  originalTime: OriginalStopTime | null
) {
  let instant: string;

  try {
    instant = stopProgressLocalDateTimeToUtcTimestamp(
      localValue,
      stop.timeZone,
      originalTime
    );
  } catch {
    return {
      instant: null,
      error: "Enter a valid, unambiguous local time in the stop’s time zone.",
    };
  }

  const error = validateStopMilestoneTimestamp(stop, type, instant);

  return { instant: error ? null : instant, error };
}

/**
 * Builds the form's conditional validation: manual entry needs a local time,
 * while current-time entry is validated against the actual clock on submission.
 * The supplied validator reads current stop facts without replacing opening
 * defaults. After the first submit, changes revalidate to help correct errors.
 */
export function createStopProgressFormOptions(
  defaultValues: StopProgressFormValues,
  validateValue: (localValue: string) => string | null
) {
  const schema = stopProgressFieldsSchema.superRefine(
    ({ entryMode, value }, context) => {
      if (entryMode === "now") {
        return;
      }

      if (!hasLocalTime(value)) {
        context.addIssue({
          code: "custom",
          path: ["value"],
          message: "Choose an arrival or departure time.",
        });

        return;
      }

      const error = validateValue(value);

      if (error) {
        context.addIssue({ code: "custom", path: ["value"], message: error });
      }
    }
  );

  return formOptions({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: schema },
  });
}
