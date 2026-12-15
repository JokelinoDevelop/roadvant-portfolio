import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

import { passwordSchema } from "../shared/password-schema";

const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name"),
  email: z.email(),
  password: passwordSchema,
});

const defaultValues = {
  name: "",
  email: "",
  password: "",
};

export const signUpFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: {
    onDynamic: signUpSchema,
  },
});
