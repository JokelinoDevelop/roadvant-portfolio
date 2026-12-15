import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

export function scheduleDeletionFormOptions(organizationName: string) {
  return formOptions({
    defaultValues: { confirmationName: "", organizationDeletionCode: "" },
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: {
      onDynamic: z.object({
        confirmationName: z
          .string()
          .trim()
          .refine((value) => value === organizationName.trim(), {
            message: "Type the organization’s name exactly",
          }),
        organizationDeletionCode: z
          .string()
          .trim()
          .regex(/^\d{6}$/u, "Enter the 6-digit code from the email"),
      }),
    },
  });
}
