import { formOptions, revalidateLogic } from "@tanstack/react-form";
import type { z } from "zod";

import { userFieldsSchema } from "../shared/user-fields-schema";

const createUserSchema = userFieldsSchema;

type CreateUserValues = z.infer<typeof createUserSchema>;

const defaultValues: CreateUserValues = {
  email: "",
  name: "",
  role: "user",
};

export const createUserFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: {
    onDynamic: createUserSchema,
  },
});
