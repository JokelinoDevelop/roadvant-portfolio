import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

export const organizationSettingsSchema = z.object({
  name: z.string().trim().min(1, "Enter the organization name."),
  timeZone: z.string().min(1, "Choose a time zone."),
  autoStopProgressEnabled: z.boolean(),
  approachEmailsEnabled: z.boolean(),
  delayEmailsEnabled: z.boolean(),
  /** Shown to customers on a load's tracking page; blank shows none. */
  contactPhone: z
    .string()
    .trim()
    .max(40, "Keep the phone number under 40 characters.")
    .refine((value) => value === "" || /\d/u.test(value), {
      error: "Enter a phone number customers can call.",
    }),
  contactEmail: z.union([
    z.literal(""),
    z.email("Enter an email address customers can write to."),
  ]),
});

export type OrganizationSettingsValues = z.infer<
  typeof organizationSettingsSchema
>;

export const organizationSettingsFormOptions = (
  values: OrganizationSettingsValues
) =>
  formOptions({
    defaultValues: values,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: organizationSettingsSchema },
  });
