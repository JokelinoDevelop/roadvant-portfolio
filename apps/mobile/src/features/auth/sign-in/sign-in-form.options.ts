import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

// Only "not empty": the strength rules belong to choosing a password, and an
// account made under older rules must still be able to sign in.
const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(1, "Enter your password"),
  rememberMe: z.boolean(),
});

const defaultValues = {
  email: "",
  password: "",
  rememberMe: false,
};

export const signInFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: {
    onDynamic: signInSchema,
  },
});

export type SignInFormValues = typeof defaultValues;
