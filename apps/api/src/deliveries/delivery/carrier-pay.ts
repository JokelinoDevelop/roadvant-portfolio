import { MAX_EQUIPMENT_NUMBER_LENGTH } from "@roadvant/shared/carriers";
import { z } from "zod";

/**
 * The broker's margin on a load in US cents: the customer's rate minus what
 * the carrier is paid. Derived on read, never stored, so it cannot drift from
 * the two rates. Negative for a load moved at a loss; null unless both are set.
 */
export function marginCents(
  rateCents: number | null,
  carrierRateCents: number | null
): number | null {
  if (rateCents === null || carrierRateCents === null) {
    return null;
  }

  return rateCents - carrierRateCents;
}

/**
 * What moving the load costs the broker: the carrier's pay when it has a
 * carrier, otherwise its own driver's pay. Null when that is not set.
 */
export function loadCostCents(delivery: {
  carrierId: string | null;
  carrierRateCents: number | null;
  driverPayCents: number | null;
}): number | null {
  return delivery.carrierId === null
    ? delivery.driverPayCents
    : delivery.carrierRateCents;
}

/**
 * The pay a driver sees for a load: what the carrier is paid when the load
 * has a carrier (null until the broker sets it), otherwise the load's own
 * driver pay, falling back to the load's rate for loads without one. A
 * carrier's driver must never see the customer's rate.
 */
export function driverPayCents(delivery: {
  carrierId: string | null;
  carrierRateCents: number | null;
  driverPayCents: number | null;
  rateCents: number | null;
}): number | null {
  return delivery.carrierId === null
    ? (delivery.driverPayCents ?? delivery.rateCents)
    : delivery.carrierRateCents;
}

/** A truck or trailer unit number; null clears it, undefined leaves it unchanged. */
export const equipmentNumberSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_EQUIPMENT_NUMBER_LENGTH)
  .nullable()
  .optional();

type CarrierPay = {
  carrierRateCents: number | null;
  driverPayCents: number | null;
  marginCents: number | null;
};

/** Clears carrier and driver pay for actors who cannot read rates: they reveal the margin. */
export function visibleCarrierPay<Row extends CarrierPay>(
  row: Row,
  canReadRates: boolean
): Row {
  return canReadRates
    ? row
    : {
        ...row,
        carrierRateCents: null,
        driverPayCents: null,
        marginCents: null,
      };
}
