import { formOptions } from "@tanstack/react-form";

import { emptyCarrierFields } from "../shared/carrier-fields-schema";

export const createCarrierFormOptions = formOptions({
  defaultValues: emptyCarrierFields,
});
