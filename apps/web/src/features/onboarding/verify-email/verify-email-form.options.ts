import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

export const verifyEmailSchema = z.object({
  code: z.string().regex(/^\d{6}$/u, "Enter the 6-digit code from the email."),
});

export type VerifyEmailValues = z.infer<typeof verifyEmailSchema>;

const defaultValues: VerifyEmailValues = { code: "" };

export const verifyEmailFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: { onDynamic: verifyEmailSchema },
});
