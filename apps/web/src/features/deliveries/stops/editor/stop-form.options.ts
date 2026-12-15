import { Temporal } from "@js-temporal/polyfill";
import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

import {
  arrivalAreaFormFields,
  checkArrivalArea,
  arrivalAreaFormValues,
} from "@/components/form/arrival-area/arrival-area-form";

import type { DeliveryStop } from "../../deliveries.types";
import {
  stopLocalDateTimeToUtcTimestamp,
  isValidStopTimeZone,
  utcTimestampToStopLocalDateTime,
} from "../stop-time";

const stopFieldsSchema = z.object({
  type: z.enum(["pickup", "dropoff"]),
  locationName: z.string().trim().max(200),
  street: z.string().trim().max(300),
  city: z.string().trim().max(100),
  region: z.string().trim().max(100),
  postalCode: z.string().trim().max(30),
  country: z.string().trim().max(100),
  timeZone: z.string().trim(),
  appointmentStart: z.string(),
  appointmentEnd: z.string(),
  instructions: z.string().trim().max(2000),
  /** The customer location the stop was picked from; empty for a typed address. */
  customerLocationId: z.string(),
  ...arrivalAreaFormFields,
});

export type StopFormValues = z.infer<typeof stopFieldsSchema>;

/** Address fields a driver request forces the user to fill in. */
export const REQUIRED_WHILE_REQUESTED = [
  "locationName",
  "street",
  "city",
  "country",
] as const;

const APPOINTMENT_FIELDS = ["appointmentStart", "appointmentEnd"] as const;

type AppointmentField = (typeof APPOINTMENT_FIELDS)[number];

type StopFormRules = {
  /** A live driver request makes the postal address mandatory. */
  requireAddress: boolean;
  /** A day is picked for the appointment, even before a time is typed. */
  hasAppointment: boolean;
  /**
   * The stop as saved. Its stored instants disambiguate a local time that
   * lands in a daylight-saving overlap, so an unchanged window is never
   * re-derived.
   */
  originalStop?: DeliveryStop;
};

function validateRequiredAddress(
  value: StopFormValues,
  ctx: z.RefinementCtx<StopFormValues>,
  requireAddress: boolean
) {
  if (requireAddress) {
    for (const key of REQUIRED_WHILE_REQUESTED) {
      if (!value[key]) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "Required while a driver request is active",
        });
      }
    }
  }
}

function resolveAppointmentInstant(
  key: AppointmentField,
  value: StopFormValues,
  initialValues: StopFormValues,
  originalStop?: DeliveryStop
): string {
  const savedInstant = originalStop?.[key];

  const unchanged =
    value[key] === initialValues[key] &&
    value.timeZone === initialValues.timeZone;

  // Keep the saved instant when its local time falls in a daylight-saving overlap.
  if (unchanged && savedInstant) {
    return savedInstant;
  }

  return stopLocalDateTimeToUtcTimestamp(value[key], value.timeZone);
}

function validateAppointment(
  value: StopFormValues,
  ctx: z.RefinementCtx<StopFormValues>,
  {
    hasAppointment,
    initialValues,
    originalStop,
  }: Pick<StopFormRules, "hasAppointment" | "originalStop"> & {
    initialValues: StopFormValues;
  }
) {
  // A day alone is no appointment: the stop needs a time on it, or no day.
  if (hasAppointment && !value.appointmentStart && !value.appointmentEnd) {
    ctx.addIssue({
      code: "custom",
      path: ["appointmentStart"],
      message: "Add a window or a time, or remove the appointment",
    });

    return;
  }

  if (!value.timeZone) {
    if (!hasAppointment && !value.appointmentStart && !value.appointmentEnd) {
      return;
    }

    ctx.addIssue({
      code: "custom",
      path: ["timeZone"],
      message: "Choose the stop’s time zone under More details",
    });

    return;
  }

  if (!isValidStopTimeZone(value.timeZone)) {
    ctx.addIssue({
      code: "custom",
      path: ["timeZone"],
      message: "Choose a time zone from the list",
    });

    return;
  }

  const instants: Partial<Record<AppointmentField, string>> = {};

  for (const key of APPOINTMENT_FIELDS) {
    if (!value[key]) {
      continue;
    }

    try {
      instants[key] = resolveAppointmentInstant(
        key,
        value,
        initialValues,
        originalStop
      );
    } catch {
      ctx.addIssue({
        code: "custom",
        path: [key],
        message:
          "Enter a valid, unambiguous appointment time in this time zone",
      });
    }
  }

  if (
    instants.appointmentStart &&
    instants.appointmentEnd &&
    Temporal.Instant.compare(
      instants.appointmentEnd,
      instants.appointmentStart
    ) <= 0
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["appointmentEnd"],
      message: "Appointment end must be after appointment start",
    });
  }
}

/**
 * A stop's validation: its field bounds, the address a driver request needs,
 * and an appointment window that resolves in the stop's zone. Shared by the
 * stop editor and the stops planned while creating a delivery.
 */
export function createStopValuesSchema(
  defaultValues: StopFormValues,
  rules: StopFormRules
) {
  return stopFieldsSchema.superRefine((value, ctx) => {
    validateRequiredAddress(value, ctx, rules.requireAddress);
    checkArrivalArea(value, ctx);

    validateAppointment(value, ctx, {
      hasAppointment: rules.hasAppointment,
      initialValues: defaultValues,
      originalStop: rules.originalStop,
    });
  });
}

export function createStopFormOptions(
  defaultValues: StopFormValues,
  rules: StopFormRules
) {
  const schema = createStopValuesSchema(defaultValues, rules);

  return formOptions({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: schema },
  });
}

export const createStopDefaultValues: StopFormValues = {
  type: "pickup",
  locationName: "",
  street: "",
  city: "",
  region: "",
  postalCode: "",
  country: "",
  timeZone: "",
  appointmentStart: "",
  appointmentEnd: "",
  instructions: "",
  customerLocationId: "",
  ...arrivalAreaFormValues(null),
};

export function buildEditStopDefaultValues(stop: DeliveryStop): StopFormValues {
  return {
    type: stop.type,
    locationName: stop.locationName ?? "",
    street: stop.street ?? "",
    city: stop.city ?? "",
    region: stop.region ?? "",
    postalCode: stop.postalCode ?? "",
    country: stop.country ?? "",
    timeZone: stop.timeZone,
    appointmentStart: utcTimestampToStopLocalDateTime(
      stop.appointmentStart,
      stop.timeZone
    ),
    appointmentEnd: utcTimestampToStopLocalDateTime(
      stop.appointmentEnd,
      stop.timeZone
    ),
    instructions: stop.instructions ?? "",
    customerLocationId: stop.customerLocationId ?? "",
    ...arrivalAreaFormValues(stop.arrivalArea),
  };
}
