import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

import { passwordSchema } from "@/lib/schemas/password-schema";

const resetPasswordSchema = z.object({
  password: passwordSchema,
});

const defaultValues = {
  password: "",
};

export const resetPasswordFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: {
    onDynamic: resetPasswordSchema,
  },
});
