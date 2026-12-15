import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

export const profileSettingsSchema = z.object({
  name: z.string().trim().min(1, "Enter your name."),
});

export type ProfileSettingsValues = z.infer<typeof profileSettingsSchema>;

export const profileSettingsFormOptions = (values: ProfileSettingsValues) =>
  formOptions({
    defaultValues: values,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: profileSettingsSchema },
  });
