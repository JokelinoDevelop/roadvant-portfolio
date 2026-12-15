import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

export const emailTrackingLinkFieldsSchema = z.object({
  email: z.email("Enter a valid email").trim(),
});

export type EmailTrackingLinkValues = z.infer<
  typeof emailTrackingLinkFieldsSchema
>;

const defaultValues: EmailTrackingLinkValues = { email: "" };

export const emailTrackingLinkFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: { onDynamic: emailTrackingLinkFieldsSchema },
});
