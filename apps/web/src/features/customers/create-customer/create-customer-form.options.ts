import { formOptions } from "@tanstack/react-form";

import { emptyCustomerFields } from "../shared/customer-fields-schema";

export function createCustomerFormOptions(defaultCurrency: string) {
  return formOptions({ defaultValues: emptyCustomerFields(defaultCurrency) });
}
