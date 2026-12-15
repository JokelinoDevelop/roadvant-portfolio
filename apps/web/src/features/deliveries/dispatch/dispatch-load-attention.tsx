import { CopyButton } from "@/components/app/copy-button";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

import type { DeliveryListItem } from "../deliveries.types";
import {
  attentionContextOf,
  describeAttentionReason,
} from "../shared/attention-reasons";

type DispatchLoadAttentionProps = {
  row: DeliveryListItem;
  /** The driver's number from the load's details, once loaded. */
  driverPhone: string | null;
};

/** Why the selected load needs attention, and the driver's number to call. */
export function DispatchLoadAttention({
  row,
  driverPhone,
}: DispatchLoadAttentionProps) {
  const now = useNow(60_000);

  if (row.attentionReasons.length === 0) {
    return null;
  }

  const context = attentionContextOf(row, now);

  const reasons = row.attentionReasons.map((reason) => ({
    kind: reason.kind,
    ...describeAttentionReason(reason, context),
  }));

  const anyRed = reasons.some(({ tone }) => tone === "red");

  return (
    <section
      aria-label="Needs attention"
      className={cn(
        "text-control grid gap-1.5 rounded-lg px-3 py-2.5",
        anyRed
          ? "bg-destructive-soft text-destructive-text"
          : "bg-warning-soft text-warning-text"
      )}
    >
      {reasons.map(({ kind, label, explanation }) => (
        <p key={kind}>
          <b className="font-semibold">{label}.</b> {explanation}
        </p>
      ))}
      {driverPhone ? (
        <div className="flex items-center gap-1.5">
          <a
            className="font-medium underline-offset-4 hover:underline"
            href={`tel:${driverPhone}`}
          >
            Call {driverPhone}
          </a>
          <CopyButton label="phone number" value={driverPhone} />
        </div>
      ) : null}
    </section>
  );
}
