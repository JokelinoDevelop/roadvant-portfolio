import { formOptions } from "@tanstack/react-form";

import { centsToMoneyInput } from "@/lib/money";
import { minutesToInput } from "@/lib/schemas/detention-inputs";

import type { Customer } from "../customers.types";

/** The saved customer; a limit not set yet starts in `defaultCurrency`. */
export function editCustomerFormOptions(
  customer: Customer,
  defaultCurrency: string
) {
  return formOptions({
    defaultValues: {
      name: customer.name,
      email: customer.email ?? "",
      phone: customer.phone ?? "",
      notes: customer.notes ?? "",
      detentionFreeMinutes: minutesToInput(customer.detentionFreeMinutes),
      detentionRate: centsToMoneyInput(customer.detentionRateCents),
      billingAddress: customer.billingAddress ?? "",
      paymentTermsDays:
        customer.paymentTermsDays === null
          ? ""
          : String(customer.paymentTermsDays),
      creditLimit: centsToMoneyInput(customer.creditLimitCents),
      creditLimitCurrency: customer.creditLimitCurrency ?? defaultCurrency,
    },
  });
}
