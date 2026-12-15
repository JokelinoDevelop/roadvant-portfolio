import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

const deleteAccountSchema = z.object({
  accountDeletionCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/u, "Enter the 6-digit code from the email"),
});

export type DeleteAccountValues = z.infer<typeof deleteAccountSchema>;

export const deleteAccountFormOptions = formOptions({
  defaultValues: { accountDeletionCode: "" } satisfies DeleteAccountValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: { onDynamic: deleteAccountSchema },
});
