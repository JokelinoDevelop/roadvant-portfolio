import {
  billableDetentionMinutes,
  detentionAmountCents,
} from "@roadvant/shared/accessorials";
import type { CSSProperties } from "react";

import { formatMinutes } from "@/lib/metric-format";
import { formatMoney } from "@/lib/money";

/** The example truck stays this long past the free time. */
const EXAMPLE_OVER_MINUTES = 40;

type DetentionExampleProps = {
  freeMinutes: number;
  /** Null when no rate is set, so nothing is charged. */
  rateCents: number | null;
  roundingMinutes: number;
  currency: string;
};

/**
 * A worked example of the rules above: a truck that stays 40 minutes past
 * the free time, what is billed after rounding, and the charge. It uses the
 * same calculation the API bills with.
 */
export function DetentionExample({
  freeMinutes,
  rateCents,
  roundingMinutes,
  currency,
}: DetentionExampleProps) {
  const waitMinutes = freeMinutes + EXAMPLE_OVER_MINUTES;

  const billableMinutes = billableDetentionMinutes(waitMinutes, {
    freeMinutes,
    roundingMinutes,
  });

  const freeShare = waitMinutes === 0 ? 0 : (freeMinutes / waitMinutes) * 100;

  return (
    <section
      aria-labelledby="detention-example-title"
      className="bg-wash grid gap-3 rounded-lg p-4"
    >
      <h3 className="text-base font-semibold" id="detention-example-title">
        Example charge
      </h3>
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <span>
          Truck on site for{" "}
          <span className="font-mono font-medium">
            {formatMinutes(waitMinutes)}
          </span>
        </span>
        <span className="text-muted-foreground text-meta">
          {EXAMPLE_OVER_MINUTES}m over · bills {formatMinutes(billableMinutes)}{" "}
          after rounding
        </span>
      </p>
      <div aria-hidden="true" className="grid gap-1.5">
        <div className="bg-track flex h-2.5 overflow-hidden rounded-full">
          <div
            className="bg-success w-(--free-share)"
            // SAFETY: React types style keys as CSS properties; a custom property is valid CSS.
            style={{ "--free-share": `${freeShare}%` } as CSSProperties}
          />
          <div className="bg-warning flex-1" />
        </div>
        <div className="text-muted-foreground text-meta flex justify-between gap-2">
          <span>Arrived</span>
          <span>Free time ends at {formatMinutes(freeMinutes)}</span>
          <span>Left</span>
        </div>
      </div>
      <p className="flex items-baseline justify-between gap-2 border-t pt-3">
        <span className="font-medium">Detention charge</span>
        {rateCents === null ? (
          <span className="text-muted-foreground">
            No hourly rate, so nothing is charged
          </span>
        ) : (
          <span className="font-money text-lg font-semibold">
            {formatMoney(
              detentionAmountCents(billableMinutes, rateCents),
              currency
            )}
          </span>
        )}
      </p>
    </section>
  );
}
