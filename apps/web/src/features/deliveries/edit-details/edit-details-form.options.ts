import { formOptions, revalidateLogic } from "@tanstack/react-form";

import type { DeliveryFieldsValues } from "../shared/delivery-fields-schema";
import { editDetailsSectionSchemas } from "./edit-details-sections";
import type { EditDetailsSection } from "./edit-details-sections";

export function createEditDeliveryDetailsFormOptions(
  defaultValues: DeliveryFieldsValues,
  section: EditDetailsSection
) {
  return formOptions({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: {
      onDynamic: editDetailsSectionSchemas[section],
    },
  });
}
