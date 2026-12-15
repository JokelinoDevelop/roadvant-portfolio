import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

import {
  deliveryFieldsSchema,
  emptyDeliveryFields,
  rateInput,
} from "../shared/delivery-fields-schema";
import {
  createStopDefaultValues,
  createStopValuesSchema,
} from "../stops/editor/stop-form.options";
import type { StopFormValues } from "../stops/editor/stop-form.options";

/** Who moves the load: one of the organization's own drivers, or a hired carrier. */
export const assigneeModes = ["own", "carrier"] as const;

export type AssigneeMode = (typeof assigneeModes)[number];

const plannedStopFieldsSchema = createStopValuesSchema(
  createStopDefaultValues,
  { hasAppointment: false, requireAddress: false }
);

/**
 * A stop as the new load form plans it: the stop editor's fields, the day its
 * appointment is on (kept apart so a day can be picked before a window), and
 * where the place is when the pick told us, for the drive time and the
 * drivers ranking. The API locates the stop again once it is saved.
 */
const plannedStopSchema = z.intersection(
  plannedStopFieldsSchema,
  z.object({
    /** `YYYY-MM-DD` in the stop's zone; "" until a day is picked. */
    appointmentDay: z.string(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
  })
);

export type PlannedStop = StopFormValues & {
  appointmentDay: string;
  latitude: number | null;
  longitude: number | null;
};

/**
 * Bounds on what the form accepts. Whether the load has everything it needs
 * to be created is a separate question (`create-delivery-readiness.ts`).
 */
export const createDeliveryFormSchema = z.object({
  ...deliveryFieldsSchema.shape,
  /** What our own driver is paid; the shared fields hold the carrier's. */
  driverPay: rateInput,
  stops: z.array(plannedStopSchema),
  assignee: z.enum(assigneeModes),
});

export type CreateDeliveryValues = z.infer<typeof createDeliveryFormSchema> & {
  stops: PlannedStop[];
};

/** A new stop row, observed in the organization's zone until a place is picked. */
export function createPlannedStop(
  type: StopFormValues["type"],
  timeZone: string
): PlannedStop {
  return {
    ...createStopDefaultValues,
    type,
    timeZone,
    appointmentDay: "",
    latitude: null,
    longitude: null,
  };
}

/** A fresh load: a pickup and a drop-off to fill in, moved by an own driver. */
export function createDeliveryDefaultValues(
  timeZone: string,
  loadNumber = ""
): CreateDeliveryValues {
  return {
    ...emptyDeliveryFields,
    loadNumber,
    driverPay: "",
    stops: [
      createPlannedStop("pickup", timeZone),
      createPlannedStop("dropoff", timeZone),
    ],
    assignee: "own",
  };
}

export function createDeliveryFormOptions(timeZone: string) {
  return formOptions({
    defaultValues: createDeliveryDefaultValues(timeZone),
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: {
      onDynamic: createDeliveryFormSchema,
    },
  });
}
