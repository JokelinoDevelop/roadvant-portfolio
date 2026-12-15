import { formOptions, revalidateLogic } from "@tanstack/react-form";

import { organizationFormSchema } from "../shared/organization-form-schema";
import type { OrganizationFormValues } from "../shared/organization-form-schema";

const defaultValues: OrganizationFormValues = {
  logo: "",
  name: "",
  slug: "",
  userId: "",
};

export const createOrganizationFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: {
    onDynamic: organizationFormSchema,
  },
});
