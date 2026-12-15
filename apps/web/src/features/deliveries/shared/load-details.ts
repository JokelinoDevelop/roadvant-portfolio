import { z } from "zod";

import type { DeliveryDetail } from "../deliveries.types";

export type EquipmentType = NonNullable<DeliveryDetail["equipmentType"]>;

export const equipmentTypeLabels: Record<EquipmentType, string> = {
  dry_van: "Dry van",
  flatbed: "Flatbed",
  other: "Other",
  power_only: "Power only",
  reefer: "Reefer",
  step_deck: "Step deck",
};

export const equipmentTypes = [
  "dry_van",
  "reefer",
  "flatbed",
  "step_deck",
  "power_only",
  "other",
] as const satisfies readonly EquipmentType[];

/** Form options for equipment; "" means not set. */
export const equipmentTypeItems = [
  { label: "Not set", value: "" },
  ...equipmentTypes.map((value) => ({
    label: equipmentTypeLabels[value],
    value,
  })),
] as const;

/**
 * A whole positive number typed into a text input, or empty for "not set".
 * `max` mirrors the API bound so the form fails before the request does.
 */
function wholeNumberInput(max: number, label: string) {
  return z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" ||
        (/^\d+$/u.test(value) && Number(value) >= 1 && Number(value) <= max),
      `Enter ${label} as a whole number from 1 to ${max.toLocaleString("en-US")}.`
    );
}

export const loadDetailFields = {
  equipmentType: z.enum(["", ...equipmentTypes]),
  palletCount: wholeNumberInput(100, "pallets"),
  trailerLengthFt: wholeNumberInput(100, "trailer length"),
  weightLb: wholeNumberInput(200_000, "weight"),
};

/** A validated whole-number input as a value, or null when empty. */
export function wholeNumberInputToValue(input: string) {
  const trimmed = input.trim();

  return trimmed === "" ? null : Number(trimmed);
}

export function valueToWholeNumberInput(value: number | null) {
  return value === null ? "" : String(value);
}
