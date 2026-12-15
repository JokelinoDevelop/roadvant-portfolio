import { formOptions, revalidateLogic } from "@tanstack/react-form";

import type { Organization } from "../organizations.types";
import { organizationFormSchema } from "../shared/organization-form-schema";
import type { OrganizationFormValues } from "../shared/organization-form-schema";

export const editOrganizationFormOptions = (organization: Organization) => {
  const defaultValues: OrganizationFormValues = {
    logo: organization.logo ?? "",
    name: organization.name,
    slug: organization.slug,
    userId: organization.owner?.id ?? "",
  };

  return formOptions({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: {
      onDynamic: organizationFormSchema,
    },
  });
};
