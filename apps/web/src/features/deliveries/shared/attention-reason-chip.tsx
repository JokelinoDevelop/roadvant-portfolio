import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

import type { DeliveryListItem } from "../deliveries.types";
import type { AttentionReason } from "./attention-reasons";
import {
  attentionContextOf,
  describeAttentionReason,
} from "./attention-reasons";

type AttentionReasonChipProps = {
  reason: AttentionReason;
  /** The load the reason is about, for what explains it (stopped, the driver's answer). */
  delivery: Pick<DeliveryListItem, "tracking" | "latestCheckIn">;
};

export function AttentionReasonChip({
  reason,
  delivery,
}: AttentionReasonChipProps) {
  const now = useNow(60_000);

  const { label, tone } = describeAttentionReason(
    reason,
    attentionContextOf(delivery, now)
  );

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center rounded-md px-2 text-xs leading-4.5 font-medium wrap-anywhere whitespace-normal",
        tone === "red"
          ? "bg-destructive-soft text-destructive-text"
          : "bg-warning-soft text-warning-text"
      )}
    >
      {label}
    </span>
  );
}
