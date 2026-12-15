import type { CreateDeliveryDto } from "@roadvant/api-client";

import { rateInputToCents } from "../shared/delivery-rate";
import { wholeNumberInputToValue } from "../shared/load-details";
import { stopFormValuesToCreateStopPayload } from "../stops/editor/stop-form-payload";
import type { StopFormValues } from "../stops/editor/stop-form.options";
import type {
  CreateDeliveryValues,
  PlannedStop,
} from "./create-delivery-form.options";

/** A planned stop nobody has started filling in. */
function isBlankPlannedStop(stop: PlannedStop) {
  return (
    !stop.locationName.trim() &&
    !stop.street.trim() &&
    !stop.city.trim() &&
    !stop.region.trim() &&
    !stop.postalCode.trim() &&
    !stop.country.trim() &&
    !stop.instructions.trim() &&
    !stop.appointmentStart &&
    !stop.appointmentEnd
  );
}

/** The stop editor's fields of a planned stop; the rest is the form's own. */
function stopFields({
  appointmentDay: _day,
  latitude: _latitude,
  longitude: _longitude,
  ...stop
}: PlannedStop): StopFormValues {
  return stop;
}

function textOrNull(value: string) {
  return value.trim() || null;
}

/**
 * The delivery's own fields as the API stores them: blank text is null, the
 * assignee's fields only (a load has a carrier or a roster driver), and the
 * rates only for a role that may write them.
 */
function deliveryFields(values: CreateDeliveryValues, canWriteRates: boolean) {
  const own = values.assignee === "own";

  const fields = {
    customerId: values.customerId,
    loadNumber: values.loadNumber.trim(),
    customerReference: textOrNull(values.customerReference),
    carrierReference: own ? null : textOrNull(values.carrierReference),
    notes: textOrNull(values.notes),
    carrierId: own ? null : values.carrierId || null,
    rosterDriverId: own ? values.rosterDriverId || null : null,
    truckNumber: textOrNull(values.truckNumber),
    trailerNumber: textOrNull(values.trailerNumber),
    equipmentType: values.equipmentType || null,
    trailerLengthFt: wholeNumberInputToValue(values.trailerLengthFt),
    weightLb: wholeNumberInputToValue(values.weightLb),
    palletCount: wholeNumberInputToValue(values.palletCount),
  };

  if (!canWriteRates) {
    return fields;
  }

  return {
    ...fields,
    rateCents: rateInputToCents(values.rate),
    carrierRateCents: own ? null : rateInputToCents(values.carrierRate),
    driverPayCents: own ? rateInputToCents(values.driverPay) : null,
  };
}

/** The new load as the API creates it, with every stop someone filled in. */
export function createDeliveryPayload(
  values: CreateDeliveryValues,
  canWriteRates: boolean
): CreateDeliveryDto {
  const stops = values.stops
    .filter((stop) => !isBlankPlannedStop(stop))
    .map((stop) => stopFormValuesToCreateStopPayload(stopFields(stop)));

  return { ...deliveryFields(values, canWriteRates), stops };
}
