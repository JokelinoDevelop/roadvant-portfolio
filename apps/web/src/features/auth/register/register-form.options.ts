import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

import { passwordSchema } from "@/lib/schemas/password-schema";

export const registerSchema = z.object({
  email: z.email("Enter a valid email address"),
  name: z.string().trim().min(2, "Enter your full name").max(80),
  password: passwordSchema,
});

export type RegisterFormValue = z.infer<typeof registerSchema>;

const defaultValues: RegisterFormValue = {
  email: "",
  name: "",
  password: "",
};

export const registerFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: {
    onDynamic: registerSchema,
  },
});
