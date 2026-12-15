import type { UpdateDeliveryDto } from "@roadvant/api-client";

import type { DeliveryDetail } from "../deliveries.types";
import type { DeliveryFieldsValues } from "../shared/delivery-fields-schema";
import { centsToRateInput, rateInputToCents } from "../shared/delivery-rate";
import {
  valueToWholeNumberInput,
  wholeNumberInputToValue,
} from "../shared/load-details";
import { editDetailsSectionSchemas } from "./edit-details-sections";
import type { EditDetailsSection } from "./edit-details-sections";

type PatchOptions = {
  canUpdateRates: boolean;
  /** The dialog the values come from; only its fields are normalised. */
  section: EditDetailsSection;
};

/**
 * The changed fields only. Rates are left out for a role that may not change
 * them: the API refuses a body that carries them.
 */
export function buildChangedDeliveryDetailsPatch(
  values: DeliveryFieldsValues,
  baseline: DeliveryFieldsValues,
  { canUpdateRates, section }: PatchOptions
): UpdateDeliveryDto | null {
  // `values` has already passed this schema in the form, so parsing here only
  // normalises (trims) it. `baseline` is deliberately not parsed: it came from
  // the server and may legitimately exceed the bounds this form enforces.
  const submitted = editDetailsSectionSchemas[section].parse(values);
  const payload: UpdateDeliveryDto = {};

  if (submitted.customerId !== baseline.customerId) {
    payload.customerId = submitted.customerId;
  }

  if (submitted.loadNumber !== baseline.loadNumber) {
    payload.loadNumber = submitted.loadNumber;
  }

  for (const name of [
    "customerReference",
    "carrierReference",
    "notes",
  ] as const) {
    if (submitted[name] !== baseline[name]) {
      payload[name] = submitted[name] || null;
    }
  }

  if (canUpdateRates && submitted.rate !== baseline.rate) {
    payload.rateCents = rateInputToCents(submitted.rate);
  }

  Object.assign(payload, assignmentPatch(submitted, baseline));

  // The API clears the carrier rate on a carrier change unless it is sent, so
  // the shown rate goes with such a change, like truck and trailer.
  if (
    canUpdateRates &&
    (payload.carrierId !== undefined ||
      submitted.carrierRate !== baseline.carrierRate)
  ) {
    payload.carrierRateCents = rateInputToCents(submitted.carrierRate);
  }

  if (submitted.equipmentType !== baseline.equipmentType) {
    payload.equipmentType = submitted.equipmentType || null;
  }

  for (const name of ["trailerLengthFt", "weightLb", "palletCount"] as const) {
    if (submitted[name] !== baseline[name]) {
      payload[name] = wholeNumberInputToValue(submitted[name]);
    }
  }

  return Object.keys(payload).length === 0 ? null : payload;
}

/**
 * Who runs the load and its equipment. The API resets truck and trailer when
 * the carrier or roster driver changes, so the form's numbers are always
 * sent with such a change to keep both in agreement.
 */
function assignmentPatch(
  submitted: DeliveryFieldsValues,
  baseline: DeliveryFieldsValues
): UpdateDeliveryDto {
  const patch: UpdateDeliveryDto = {};

  if (submitted.carrierId !== baseline.carrierId) {
    patch.carrierId = submitted.carrierId || null;
  }

  if (submitted.rosterDriverId !== baseline.rosterDriverId) {
    patch.rosterDriverId = submitted.rosterDriverId || null;
  }

  const assigneeChanged =
    patch.carrierId !== undefined || patch.rosterDriverId !== undefined;

  for (const name of ["truckNumber", "trailerNumber"] as const) {
    if (assigneeChanged || submitted[name] !== baseline[name]) {
      patch[name] = submitted[name] || null;
    }
  }

  return patch;
}

export function deliveryDetailsToFormValues(
  delivery: DeliveryDetail
): DeliveryFieldsValues {
  return {
    customerId: delivery.customer.id,
    carrierReference: delivery.carrierReference?.trim() ?? "",
    customerReference: delivery.customerReference?.trim() ?? "",
    loadNumber: delivery.loadNumber.trim(),
    notes: delivery.notes?.trim() ?? "",
    rate: centsToRateInput(delivery.rateCents),
    carrierId: delivery.carrier?.id ?? "",
    rosterDriverId: delivery.rosterDriver?.id ?? "",
    carrierRate: centsToRateInput(delivery.carrierRateCents),
    truckNumber: delivery.truckNumber?.trim() ?? "",
    trailerNumber: delivery.trailerNumber?.trim() ?? "",
    equipmentType: delivery.equipmentType ?? "",
    palletCount: valueToWholeNumberInput(delivery.palletCount),
    trailerLengthFt: valueToWholeNumberInput(delivery.trailerLengthFt),
    weightLb: valueToWholeNumberInput(delivery.weightLb),
  };
}
