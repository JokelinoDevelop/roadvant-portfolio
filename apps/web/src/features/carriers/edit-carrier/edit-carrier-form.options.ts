import { formOptions } from "@tanstack/react-form";

import { centsToMoneyInput } from "@/lib/money";
import { minutesToInput } from "@/lib/schemas/detention-inputs";

import type { Carrier } from "../carriers.types";

export function editCarrierFormOptions(carrier: Carrier) {
  return formOptions({
    defaultValues: {
      name: carrier.name,
      mcNumber: carrier.mcNumber ?? "",
      dotNumber: carrier.dotNumber ?? "",
      contactName: carrier.contactName ?? "",
      contactEmail: carrier.contactEmail ?? "",
      contactPhone: carrier.contactPhone ?? "",
      dispatchEmail: carrier.dispatchEmail ?? "",
      notes: carrier.notes ?? "",
      detentionFreeMinutes: minutesToInput(carrier.detentionFreeMinutes),
      detentionRate: centsToMoneyInput(carrier.detentionRateCents),
    },
  });
}
