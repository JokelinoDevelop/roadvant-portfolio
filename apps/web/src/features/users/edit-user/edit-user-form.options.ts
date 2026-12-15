import { formOptions, revalidateLogic } from "@tanstack/react-form";

import { userFieldsSchema } from "../shared/user-fields-schema";
import type { User } from "../users.types";

type EditUserValues = Pick<User, "email" | "name" | "role">;

export const editUserFormOptions = (user: EditUserValues) => {
  const defaultValues = {
    email: user.email,
    name: user.name,
    role: user.role ?? "user",
  };

  return formOptions({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: {
      onDynamic: userFieldsSchema,
    },
  });
};
