import {
  MAX_ACCESSORIAL_AMOUNT_CENTS,
  MAX_LUMPER_PAYMENT_NOTE_LENGTH,
} from "@roadvant/shared/accessorials";
import { z } from "zod";

/**
 * What the driver paid a lumper, as queued with the receipt photo and sent
 * when the receipt is finalized. Stored as JSON in device SQLite, so it is
 * parsed again before it is sent.
 */
export const lumperChargeSchema = z.object({
  amountCents: z.number().int().positive().max(MAX_ACCESSORIAL_AMOUNT_CENTS),
  paymentNote: z.string().max(MAX_LUMPER_PAYMENT_NOTE_LENGTH).nullable(),
});

export type LumperCharge = z.infer<typeof lumperChargeSchema>;

/** Whole units with up to two decimals; a comma also works as the decimal mark. */
const AMOUNT_PATTERN = /^(?<units>\d{1,7})(?:[.,](?<fraction>\d{1,2}))?$/u;

/**
 * The typed amount in cents ("185", "185.5", "185,50"), or null when it is not
 * a positive amount within the limit. Thousands separators are rejected:
 * "1,250" would otherwise read as 1.25 in one locale and 1250 in another.
 */
export function parseAmountToCents(input: string): number | null {
  const match = AMOUNT_PATTERN.exec(input.trim());

  if (!match) {
    return null;
  }

  const { units = "0", fraction = "" } = match.groups ?? {};
  const cents = Number(units) * 100 + Number(fraction.padEnd(2, "0"));

  return cents > 0 && cents <= MAX_ACCESSORIAL_AMOUNT_CENTS ? cents : null;
}

/** The queued charge of a lumper receipt, or null when it is missing or unreadable. */
export function parseStoredLumperCharge(
  stored: string | null
): LumperCharge | null {
  if (!stored) {
    return null;
  }

  try {
    const parsed = lumperChargeSchema.safeParse(JSON.parse(stored));

    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
