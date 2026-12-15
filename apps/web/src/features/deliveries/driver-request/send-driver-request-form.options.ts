import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

/** Offer lifetimes the broker can choose; "never" sends a request that does not expire. */
export const requestExpiryChoices = [
  { value: "2h", label: "In 2 hours", hours: 2 },
  { value: "4h", label: "In 4 hours", hours: 4 },
  { value: "12h", label: "In 12 hours", hours: 12 },
  { value: "24h", label: "In 24 hours", hours: 24 },
  { value: "48h", label: "In 48 hours", hours: 48 },
  { value: "never", label: "Never expires", hours: null },
] as const;

export type RequestExpiryChoice =
  (typeof requestExpiryChoices)[number]["value"];

const expiryChoice = z.enum(["never", "2h", "4h", "12h", "24h", "48h"]);

/** Who gets the load: a roster driver, or a typed email when none is picked. */
const recipientFields = {
  /** One of the organization's own drivers, assigned outright; "" asks the typed email. */
  rosterDriverId: z.union([z.literal(""), z.uuid()]),
  email: z.string().trim(),
};

function requireRecipient(
  values: { rosterDriverId: string; email: string },
  ctx: z.RefinementCtx
) {
  if (
    values.rosterDriverId === "" &&
    !z.email().safeParse(values.email).success
  ) {
    ctx.addIssue({
      code: "custom",
      message: "Enter the driver's email",
      path: ["email"],
    });
  }
}

/** What the API is sent: who gets the offer and how long it stays open. */
export const driverRequestSchema = z
  .object({ ...recipientFields, expiry: expiryChoice })
  .superRefine(requireRecipient);

export type DriverRequestValues = z.infer<typeof driverRequestSchema>;

/** The dialog's form: the request, plus saving a new email to the load's carrier. */
export const sendDriverRequestFieldsSchema = z
  .object({
    ...recipientFields,
    expiry: expiryChoice,
    /** Add a new email to the load's carrier's drivers once the request is sent. */
    saveToCarrier: z.boolean(),
    /** The name saved with the email; required only when saving. */
    driverName: z.string().trim().max(200),
  })
  .superRefine(requireRecipient)
  .refine((values) => !values.saveToCarrier || values.driverName !== "", {
    message: "Enter the driver's name to save them",
    path: ["driverName"],
  });

export type SendDriverRequestValues = z.infer<
  typeof sendDriverRequestFieldsSchema
>;

const defaultValues: SendDriverRequestValues = {
  rosterDriverId: "",
  email: "",
  // An offer nobody answers should come back to the office the same shift.
  expiry: "2h",
  saveToCarrier: false,
  driverName: "",
};

export const sendDriverRequestFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: { onDynamic: sendDriverRequestFieldsSchema },
});

/** The absolute expiry for a chosen lifetime, measured from the moment of sending. */
export function expiryFromChoice(choice: RequestExpiryChoice, now: Date) {
  const hours = requestExpiryChoices.find(
    (item) => item.value === choice
  )?.hours;

  return hours
    ? new Date(now.getTime() + hours * 3_600_000).toISOString()
    : null;
}
