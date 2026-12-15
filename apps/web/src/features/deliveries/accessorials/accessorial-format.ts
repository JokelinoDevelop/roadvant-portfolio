import type { BadgeVariant } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";

import type { Accessorial, DeliveryAccessorials } from "./accessorials.queries";

/** Exact whole minutes as "3 h 45 m", "45 m" or "2 h": billing needs every minute. */
export function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (hours === 0) {
    return `${remainder} m`;
  }

  return remainder === 0 ? `${hours} h` : `${hours} h ${remainder} m`;
}

export const ACCESSORIAL_STATUS_BADGES: Record<
  Accessorial["status"],
  { label: string; variant: BadgeVariant }
> = {
  pending: { label: "To review", variant: "warning" },
  approved: { label: "Approved", variant: "info" },
  waived: { label: "Waived", variant: "outline-muted" },
  billed: { label: "Billed", variant: "success" },
  paid: { label: "Paid", variant: "success" },
};

export const ACCESSORIAL_KIND_LABELS: Record<Accessorial["kind"], string> = {
  detention: "Detention",
  lumper: "Lumper",
};

/** "$90 + CA$40": one amount per currency, never converted. */
export function formatTotals(
  totals: DeliveryAccessorials["totals"]["receivable"]
) {
  return totals
    .map((total) => formatMoney(total.amountCents, total.currency))
    .join(" + ");
}
