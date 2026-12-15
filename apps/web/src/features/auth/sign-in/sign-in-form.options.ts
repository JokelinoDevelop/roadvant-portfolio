import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

// Only "not empty": the strength rules belong to choosing a password, and an
// account made under older rules must still be able to sign in.
const signInSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

const defaultValues = {
  email: "",
  password: "",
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
